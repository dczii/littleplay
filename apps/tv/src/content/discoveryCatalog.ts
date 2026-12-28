import type { AllowlistEntry } from "@littleplay/core";
import type { AllowlistRepository } from "../data/allowlistRepo";

export const DISCOVERY_FRESH_MS = 24 * 60 * 60 * 1000;
const MAX_AGE = 7 * DISCOVERY_FRESH_MS;
const CACHE_CHECK_MS = 60 * 60 * 1000;
const ID = /^[A-Za-z0-9_-]{11}$/;
const CHANNEL = /^UC[A-Za-z0-9_-]{22}$/;
const VERSION = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CLOCK_TOLERANCE_MS = 5 * 60 * 1000;

export type DiscoveryVideo = {
  id: string; title: string; channelId: string; channelTitle: string;
  thumbnailUrl: string | null; publishedAt: string; madeForKids: true; embeddable: true;
};
export type DiscoverySnapshot = { version: string; fetched_at: string; popular: DiscoveryVideo[]; new: DiscoveryVideo[] };
export type DiscoveryResult = { snapshot: DiscoverySnapshot | null; status: "ready" | "stale" | "empty" | "unavailable" };
export type DiscoveryConfig = { url: string; key: string; enabled?: boolean };

function obj(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function safeThumbnail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.port &&
      (url.hostname === "img.youtube.com" || /^i\d*\.ytimg\.com$/.test(url.hostname)) ? value : null;
  } catch { return null; }
}

function parseVideos(value: unknown, fetched: number): DiscoveryVideo[] | null {
  if (!Array.isArray(value) || value.length > 10) return null;
  const seen = new Set<string>(), videos: DiscoveryVideo[] = [];
  for (const raw of value) {
    const row = obj(raw);
    if (typeof row.id !== "string" || !ID.test(row.id) || seen.has(row.id) ||
        typeof row.channelId !== "string" || !CHANNEL.test(row.channelId) ||
        typeof row.title !== "string" || !row.title.trim() || typeof row.channelTitle !== "string" || !row.channelTitle.trim() ||
        row.madeForKids !== true || row.embeddable !== true || typeof row.publishedAt !== "string" ||
        !Number.isFinite(Date.parse(row.publishedAt)) || Date.parse(row.publishedAt) > fetched) return null;
    seen.add(row.id);
    videos.push({id: row.id, title: row.title, channelId: row.channelId, channelTitle: row.channelTitle,
      thumbnailUrl: safeThumbnail(row.thumbnailUrl), publishedAt: row.publishedAt, madeForKids: true, embeddable: true});
  }
  return videos;
}

/** Parse server or cache data atomically; never trust arbitrary card metadata. */
export function parseDiscoverySnapshot(value: unknown, now: number): DiscoverySnapshot | null {
  const row = obj(value), fetched = typeof row.fetched_at === "string" ? Date.parse(row.fetched_at) : NaN;
  if (typeof row.version !== "string" || !VERSION.test(row.version) || !Number.isFinite(fetched) ||
      fetched > now + CLOCK_TOLERANCE_MS || now - fetched >= MAX_AGE) return null;
  const popular = parseVideos(row.popular, fetched), latest = parseVideos(row.new, fetched);
  if (!popular || !latest) return null;
  return {version: row.version, fetched_at: row.fetched_at as string, popular, new: latest};
}

export function readCachedDiscovery(repo: AllowlistRepository, now = Date.now()): DiscoverySnapshot | null {
  const cache = repo.getCatalog("discovery");
  if (!cache) return null;
  let snapshot: DiscoverySnapshot | null = null;
  try { snapshot = parseDiscoverySnapshot(JSON.parse(cache.payloadJson), now); } catch { /* invalid cache */ }
  if (!snapshot) repo.deleteCatalog("discovery");
  return snapshot;
}

function result(snapshot: DiscoverySnapshot | null, now: number, empty = false, failed = false): DiscoveryResult {
  return {snapshot, status: snapshot ? failed || now - Date.parse(snapshot.fetched_at) >= DISCOVERY_FRESH_MS ? "stale" : "ready"
    : empty ? "empty" : "unavailable"};
}

/** Shared snapshot read, without a user token or YouTube key. Cache can only
 * survive a network failure; a successful empty response invalidates it. */
export async function loadDiscoveryCatalog(repo: AllowlistRepository, config: DiscoveryConfig,
  options: { now?: () => number; fetchImpl?: typeof fetch; force?: boolean } = {}): Promise<DiscoveryResult> {
  const now = options.now ?? Date.now;
  if (config.enabled === false) {
    // Rollout switch: drop the cache too, so no older snapshot can approve picks.
    repo.deleteCatalog("discovery");
    return result(null, now());
  }
  const cached = readCachedDiscovery(repo, now());
  const cache = repo.getCatalog("discovery");
  if (!config.url || !config.key) return result(cached, now(), false, true);
  if (!options.force && cached && cache && now() >= cache.fetchedAtWallMs &&
      now() - cache.fetchedAtWallMs < CACHE_CHECK_MS && now() - Date.parse(cached.fetched_at) < DISCOVERY_FRESH_MS) {
    return result(cached, now());
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const url = `${config.url.replace(/\/+$/, "")}/rest/v1/youtube_catalog?select=version,fetched_at,popular,new&only_row=eq.true`;
    const response = await (options.fetchImpl ?? fetch)(url, {headers: {apikey: config.key, Accept: "application/json"}, signal: controller.signal});
    if (!response.ok) throw new Error("Catalog unavailable");
    const rows: unknown = await response.json();
    if (!Array.isArray(rows) || rows.length > 1) throw new Error("Unexpected catalog response");
    if (!rows.length) {
      repo.deleteCatalog("discovery");
      return result(null, now(), true);
    }
    const snapshot = parseDiscoverySnapshot(rows[0], now());
    if (!snapshot) throw new Error("Invalid catalog snapshot");
    repo.setCatalog("discovery", JSON.stringify(snapshot), now());
    return result(snapshot, now());
  } catch {
    return result(readCachedDiscovery(repo, now()), now(), false, true);
  } finally { clearTimeout(timeout); }
}

export function discoveryEntry(snapshot: DiscoverySnapshot | null, id: string, now = Date.now()): AllowlistEntry | null {
  const valid = parseDiscoverySnapshot(snapshot, now);
  if (!valid) return null;
  const video = [...valid.popular, ...valid.new].find(item => item.id === id);
  if (!video) return null;
  return {id: video.id, kind: "Video", title: video.title, thumbnailUrl: video.thumbnailUrl,
    source: "Discovery", embeddable: true, addedAtWallMs: now, lastProbedWallMs: Date.parse(valid.fetched_at)};
}
