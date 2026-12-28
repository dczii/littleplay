/** Public YouTube catalog discovery. No user identifiers, OAuth or playback data. */
export const CATALOG_LIMIT = 10;
export const MAX_CHANNELS = 8;
const CANDIDATE_LIMIT = 50;
const REQUEST_TIMEOUT_MS = 12_000;
const CHANNEL_ID = /^UC[A-Za-z0-9_-]{22}$/;
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const UPLOADS_ID = /^UU[A-Za-z0-9_-]{22}$/;

export type CatalogVideo = {
  id: string;
  title: string;
  channelId: string;
  channelTitle: string;
  thumbnailUrl: string | null;
  publishedAt: string;
  madeForKids: true;
  embeddable: true;
};
export type CatalogLists = { popular: CatalogVideo[]; new: CatalogVideo[] };
type JsonObject = Record<string, unknown>;
type Candidate = CatalogVideo & { views: bigint | null };

export class CatalogError extends Error {
  constructor(readonly code: string) { super(code); }
}

function object(value: unknown): JsonObject {
  return value && typeof value === "object" && !Array.isArray(value) ? value as JsonObject : {};
}
function str(value: unknown): string { return typeof value === "string" ? value : ""; }

/** Explicitly configured approved IDs only; malformed or empty config fails closed. */
export function approvedChannels(value: string): string[] {
  const ids = [...new Set(value.split(",").map(id => id.trim()))];
  if (!ids.length || ids.length > MAX_CHANNELS || ids.some(id => !CHANNEL_ID.test(id))) {
    throw new CatalogError("invalid_channel_allowlist");
  }
  return ids;
}

function thumbnail(snippet: JsonObject): string | null {
  const thumbnails = object(snippet.thumbnails);
  for (const size of ["high", "medium", "default", "standard", "maxres"]) {
    const raw = str(object(thumbnails[size]).url);
    try {
      const url = new URL(raw);
      if (url.protocol === "https:" && !url.username && !url.password && !url.port &&
          (url.hostname === "img.youtube.com" || /^i\d*\.ytimg\.com$/.test(url.hostname))) return raw;
    } catch { /* optional thumbnail */ }
  }
  return null;
}

function candidate(item: unknown, allowed: Set<string>, now: number): Candidate | null {
  const row = object(item), status = object(row.status), snippet = object(row.snippet);
  const details = object(row.contentDetails), region = object(details.regionRestriction);
  const id = str(row.id), channelId = str(snippet.channelId), title = str(snippet.title).trim();
  const channelTitle = str(snippet.channelTitle).trim(), publishedAt = str(snippet.publishedAt);
  const published = Date.parse(publishedAt);
  if (!VIDEO_ID.test(id) || !allowed.has(channelId) || !title || !channelTitle ||
      !Number.isFinite(published) || published > now || status.privacyStatus !== "public" ||
      status.embeddable !== true || status.madeForKids !== true || snippet.liveBroadcastContent !== "none" ||
      row.liveStreamingDetails != null || !row.contentDetails || typeof row.contentDetails !== "object" ||
      Array.isArray(row.contentDetails) ||
      object(details.contentRating).ytRating === "ytAgeRestricted" ||
      (Array.isArray(region.allowed) && region.allowed.length === 0)) return null;
  const rawViews = str(object(row.statistics).viewCount);
  return {id, title, channelId, channelTitle, thumbnailUrl: thumbnail(snippet),
    publishedAt: new Date(published).toISOString(), madeForKids: true, embeddable: true,
    views: /^\d{1,30}$/.test(rawViews) ? BigInt(rawViews) : null};
}

function newest(a: Candidate, b: Candidate): number {
  return Date.parse(b.publishedAt) - Date.parse(a.publishedAt) || a.id.localeCompare(b.id);
}
function popular(a: Candidate, b: Candidate): number {
  const av = a.views!, bv = b.views!;
  return av === bv ? newest(a, b) : av > bv ? -1 : 1;
}
function display({views: _views, ...video}: Candidate): CatalogVideo { return video; }

/** Requests are bounded: one search and uploads page per approved channel, one
 * channels lookup, and at most 16 video-detail batches for eight channels.
 * Any upstream request failure aborts the entire refresh, not a partial publish.
 */
export async function discoverCatalog(options: {
  apiKey: string;
  channels: string[];
  fetchImpl?: typeof fetch;
  now?: number;
}): Promise<{lists: CatalogLists; requests: number}> {
  const channels = approvedChannels(options.channels.join(","));
  if (!options.apiKey.trim()) throw new CatalogError("missing_api_key");
  const allowed = new Set(channels), fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now ?? Date.now();
  let requests = 0;
  async function list(resource: string, params: Record<string, string>): Promise<unknown[]> {
    requests++;
    const url = new URL(`https://www.googleapis.com/youtube/v3/${resource}`);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    let response: Response;
    try {
      response = await fetchImpl(url, {headers: {"x-goog-api-key": options.apiKey, Accept: "application/json"},
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)});
    } catch { throw new CatalogError("youtube_network"); }
    // Never include request URLs, keys or upstream error bodies in logs/responses.
    if (!response.ok) throw new CatalogError(`youtube_http_${response.status}`);
    const data = object(await response.json().catch(() => null));
    if (!Array.isArray(data.items)) throw new CatalogError("youtube_invalid_response");
    return data.items;
  }
  const channelRows = await list("channels", {part: "contentDetails", id: channels.join(","), maxResults: "50"});
  const uploads = new Map<string, string>();
  for (const raw of channelRows) {
    const row = object(raw), id = str(row.id);
    const playlist = str(object(object(row.contentDetails).relatedPlaylists).uploads);
    if (allowed.has(id) && UPLOADS_ID.test(playlist)) uploads.set(id, playlist);
  }
  if (uploads.size !== channels.length) throw new CatalogError("channel_unavailable");

  const results = await Promise.all(channels.map(async channelId => {
    const [top, latest] = await Promise.all([
      list("search", {part: "snippet", type: "video", channelId, order: "viewCount", safeSearch: "strict",
        videoEmbeddable: "true", maxResults: String(CANDIDATE_LIMIT)}),
      list("playlistItems", {part: "contentDetails", playlistId: uploads.get(channelId)!, maxResults: String(CANDIDATE_LIMIT)}),
    ]);
    // Reject mismatched channels later using authoritative video metadata.
    return {top: top.slice(0, CANDIDATE_LIMIT).map(row => str(object(object(row).id).videoId)),
      latest: latest.slice(0, CANDIDATE_LIMIT).map(row => str(object(object(row).contentDetails).videoId))};
  }));
  const topIds = new Set(results.flatMap(row => row.top).filter(id => VIDEO_ID.test(id)));
  const latestIds = new Set(results.flatMap(row => row.latest).filter(id => VIDEO_ID.test(id)));
  const allIds = [...new Set([...topIds, ...latestIds])];
  const batches: string[][] = [];
  for (let i = 0; i < allIds.length; i += 50) batches.push(allIds.slice(i, i + 50));
  const rows = (await Promise.all(batches.map(ids => list("videos", {
    part: "snippet,status,contentDetails,statistics,liveStreamingDetails", id: ids.join(","),
  })))).flat();
  const candidates = new Map<string, Candidate>();
  for (const row of rows) {
    const item = candidate(row, allowed, now);
    if (item && (topIds.has(item.id) || latestIds.has(item.id))) candidates.set(item.id, item);
  }
  const videos = [...candidates.values()];
  return {requests, lists: {
    popular: videos.filter(v => topIds.has(v.id) && v.views !== null).sort(popular).slice(0, CATALOG_LIMIT).map(display),
    new: videos.filter(v => latestIds.has(v.id)).sort(newest).slice(0, CATALOG_LIMIT).map(display),
  }};
}
