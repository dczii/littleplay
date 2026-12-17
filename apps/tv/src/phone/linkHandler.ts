import {
  classifyYoutubeInput,
  parseYoutubeUrl,
  type AllowlistEntry,
  type AllowlistKind,
  type TimerPhase,
} from "@littleplay/core";
import type { AllowlistRepository } from "../data/allowlistRepo";
import { PRESET_PLAYLISTS } from "../content/presetPlaylists";
import { filterPresetEntries, presetEntry } from "../subscriptions/catalog";

export type LinkView = {
  id: string;
  kind: AllowlistKind;
  title: string;
  url: string;
};

export type LinkRequest = {
  method: string;
  route: string;
  body: string;
  entryId: string;
};

export type OEmbedHit = {
  title: string;
  thumbnailUrl: string | null;
};

export type ShowCard = {
  id: string;
  kind: AllowlistKind;
  title: string;
  thumbnailUrl: string | null;
  url: string;
  detail: string | null;
};

export type PhoneCatalog = {
  video: (id: string) => Promise<Omit<ShowCard, "id" | "kind" | "url"> | null>;
  playlist: (id: string) => Promise<Omit<ShowCard, "id" | "kind" | "url"> | null>;
  channelUploads: (target: {
    handle: string | null;
    channelId: string | null;
    username: string | null;
  }) => Promise<ShowCard | null>;
  search: (
    query: string,
    pageToken?: string | null,
  ) => Promise<ShowCard[] | { cards: ShowCard[]; nextPageToken: string | null }>;
  library: () => Promise<{ connected: boolean; cards: ShowCard[] }>;
};

export type PhoneSignIn = {
  signedIn: boolean;
  userCode?: string;
  pending: boolean;
  failed: boolean;
  start: () => void;
};

export type LinkHandlerDeps = {
  added?: (collection: "stories" | "field_trips" | "other") => void;
  signIn?: PhoneSignIn | null;
  phoneBackupEnabled?: boolean;
  now: number;
  catalogOnly?: () => boolean;
  catalogAvailable?: () => boolean;
  lookup?: (canonicalUrl: string) => Promise<OEmbedHit | null>;
  catalog?: PhoneCatalog;
};

export type PhoneSnapshot = {
  phase: TimerPhase;
  watchMin: number;
  restMin: number;
  remainingMs: number;
  currentId: string | null;
};

export type PhoneActions = {
  snapshot: () => PhoneSnapshot;
  tune: (entryId: string) => Promise<void>;
  saveCursor: (entryId: string) => void;
  changePolicy: (watchMin: number, restMin: number) => string | null;
};

/**
 * The channel the phone should show. While a show is on, the live dial wins.
 * Otherwise the saved cursor is what Continue will start, with the live id
 * only as a fallback.
 */
export function phoneChannelId(
  phase: TimerPhase,
  liveId: string | null,
  cursorId: string | null,
): string | null {
  if (phase === "Playing") return liveId;
  return cursorId ?? liveId;
}

export type LinkHandlerResult = {
  status: number;
  body: string;
  changed: boolean;
};

const BAD_URL = "That doesn't look like a YouTube link.";
const UNSUPPORTED = "Only YouTube video and playlist links can be added.";
const DUPLICATE = "That link is already in the list.";
const MISSING = "That link is not in the list.";
const restricted = () => json(403, { error: "Choose a show from the built-in catalog." });

function visibleEntries(repo: AllowlistRepository, deps: LinkHandlerDeps) {
  const entries = repo.list();
  return deps.catalogOnly?.() && deps.catalogAvailable?.() !== false
    ? filterPresetEntries(entries)
    : deps.catalogOnly?.() ? [] : entries;
}

export function canonicalYoutubeUrl(kind: AllowlistKind, id: string): string {
  if (kind === "Playlist") {
    return `https://www.youtube.com/playlist?list=${encodeURIComponent(id)}`;
  }
  return `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
}

function json(status: number, payload: unknown, changed = false): LinkHandlerResult {
  return { status, body: JSON.stringify(payload), changed };
}

function toView(entry: AllowlistEntry): LinkView {
  return {
    id: entry.id,
    kind: entry.kind,
    title: entry.title,
    url: canonicalYoutubeUrl(entry.kind, entry.id),
  };
}

export async function handleLinkRequest(
  repo: AllowlistRepository,
  request: LinkRequest,
  deps: LinkHandlerDeps,
): Promise<LinkHandlerResult> {
  if (request.route === "list" && request.method === "GET") {
    return json(200, { links: visibleEntries(repo, deps).map(toView) });
  }

  if (request.route === "presets") {
    if (!deps.catalogOnly?.() || deps.catalogAvailable?.() === false) {
      return json(404, { error: "Not found" });
    }
    if (request.method === "GET") {
      const cards = PRESET_PLAYLISTS.map(({ id, kind, title, thumbnailUrl, description }) =>
        ({ id, kind, title, thumbnailUrl, detail: description }));
      return json(200, { cards });
    }
    if (request.method === "PUT") {
      const id = readId(request.body);
      const preset = PRESET_PLAYLISTS.find((item) => item.id === id);
      if (!preset) return json(400, { error: "Choose a built-in show." });
      const existing = visibleEntries(repo, deps).find((entry) => entry.id === id);
      if (existing) return json(200, { link: toView(existing) });
      const entry = presetEntry(preset, deps.now);
      repo.upsert(entry);
      deps.added?.(preset.collection);
      return json(201, { link: toView(entry) }, true);
    }
    return json(405, { error: "Method not allowed" });
  }

  if (request.route === "remove" && request.method === "DELETE") {
    const id = request.entryId.trim();
    if (!id || !visibleEntries(repo, deps).some((entry) => entry.id === id)) {
      return json(404, { error: MISSING });
    }
    repo.remove(id);
    return json(200, { ok: true }, true);
  }

  if (request.route === "add" && request.method === "POST") {
    if (deps.catalogOnly?.()) return restricted();
    return addLink(repo, request.body, deps);
  }

  if (request.route === "find" && request.method === "POST") {
    if (deps.catalogOnly?.()) return restricted();
    const result = await findShows(request.body, deps);
    return deps.catalogOnly?.() ? restricted() : result;
  }

  if (request.route === "library" && request.method === "GET") {
    if (deps.catalogOnly?.()) return restricted();
    const result = await libraryShows(deps);
    return deps.catalogOnly?.() ? restricted() : result;
  }

  return json(404, { error: "Not found" });
}

export async function handlePhoneRequest(
  repo: AllowlistRepository,
  request: LinkRequest,
  deps: LinkHandlerDeps,
  actions?: PhoneActions,
): Promise<LinkHandlerResult> {
  if (request.route === "signin") {
    const auth = deps.signIn;
    if (!auth) return json(404, { error: "Open Parent Settings on the TV." });
    if (request.method === "PUT") {
      if (!auth.signedIn && !auth.pending && !auth.userCode) {
        auth.start();
        return json(202, { pending: true });
      }
    } else if (request.method !== "GET") {
      return json(405, { error: "Method not allowed" });
    }
    if (auth.signedIn) return json(200, { signedIn: true });
    return json(200, { userCode: auth.userCode, pending: auth.pending, failed: auth.failed });
  }
  if (
    request.route === "remote" ||
    request.route === "now" ||
    request.route === "timer"
  ) {
    if (!actions) return json(503, { error: "Not ready" });
    return handleRemote(repo, request, deps, actions);
  }
  return handleLinkRequest(repo, request, deps);
}

async function handleRemote(
  repo: AllowlistRepository,
  request: LinkRequest,
  deps: LinkHandlerDeps,
  actions: PhoneActions,
): Promise<LinkHandlerResult> {
  if (request.method === "GET" && (request.route === "remote" || request.route === "now")) {
    const snapshot = actions.snapshot();
    const catalogOnly = deps.catalogOnly?.() ?? false;
    const catalogAvailable = deps.catalogAvailable?.() !== false;
    const entries = (catalogOnly || request.route === "remote") ? visibleEntries(repo, deps) : [];
    const currentId = (catalogOnly && (!catalogAvailable || !entries.some((entry) => entry.id === snapshot.currentId)))
      ? null : snapshot.currentId;
    const mode = catalogOnly ? { catalogOnly: true } : {};
    if (request.route === "now") return json(200, { id: currentId, ...mode });
    return json(200, {
      ...mode,
      ...(deps.phoneBackupEnabled ? { phoneBackupEnabled: true } : {}),
      links: entries.map(toView),
      currentId,
      phase: snapshot.phase,
      watchMin: snapshot.watchMin,
      restMin: snapshot.restMin,
      remainingMs: snapshot.remainingMs,
    });
  }

  if (request.route === "now" && request.method === "PUT") {
    return setCurrentChannel(repo, request.body, deps, actions);
  }

  if (request.route === "timer" && request.method === "PUT") {
    return setTimer(request.body, actions);
  }

  return json(405, { error: "Method not allowed" });
}

async function setCurrentChannel(
  repo: AllowlistRepository,
  rawBody: string,
  deps: LinkHandlerDeps,
  actions: PhoneActions,
): Promise<LinkHandlerResult> {
  const id = readId(rawBody);
  if (!id || !visibleEntries(repo, deps).some((entry) => entry.id === id)) {
    return json(404, { error: MISSING });
  }
  if (actions.snapshot().phase === "Playing") {
    await actions.tune(id);
  } else {
    actions.saveCursor(id);
  }
  return json(200, { id });
}

function setTimer(rawBody: string, actions: PhoneActions): LinkHandlerResult {
  const minutes = readMinutes(rawBody);
  if ("error" in minutes) return json(400, { error: minutes.error });
  const error = actions.changePolicy(minutes.watchMin, minutes.restMin);
  if (error) return json(400, { error });
  return json(200, { watchMin: minutes.watchMin, restMin: minutes.restMin });
}

function readId(rawBody: string): string {
  try {
    const parsed = JSON.parse(rawBody) as { id?: unknown };
    return typeof parsed.id === "string" ? parsed.id.trim() : "";
  } catch {
    return "";
  }
}

function readMinutes(
  rawBody: string,
): { watchMin: number; restMin: number } | { error: string } {
  let watchMin: unknown;
  let restMin: unknown;
  try {
    const parsed = JSON.parse(rawBody) as {
      watchMin?: unknown;
      restMin?: unknown;
    };
    watchMin = parsed.watchMin;
    restMin = parsed.restMin;
  } catch {
    return { error: "Invalid watchDurationMs" };
  }
  if (!isFiniteNumber(watchMin)) return { error: "Invalid watchDurationMs" };
  if (!isFiniteNumber(restMin)) return { error: "Invalid restDurationMs" };
  return { watchMin, restMin };
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function cardFromChoice(
  id: string,
  kind: AllowlistKind,
  meta: { title: string; thumbnailUrl: string | null; detail: string | null } | null,
): ShowCard {
  return {
    id,
    kind,
    title: meta?.title?.trim() || id,
    thumbnailUrl: meta?.thumbnailUrl ?? null,
    url: canonicalYoutubeUrl(kind, id),
    detail: meta?.detail ?? null,
  };
}

export type FindShowsResult = {
  status: number;
  payload: { cards?: ShowCard[]; nextPageToken?: string | null; error?: string };
};

/**
 * Search text, a pasted video or playlist link, or a channel link → show cards.
 * The phone page reaches this over HTTP; touch devices call it directly.
 */
export async function findShowCards(
  text: string,
  pageToken: string | null,
  deps: Pick<LinkHandlerDeps, "catalog" | "catalogOnly">,
): Promise<FindShowsResult> {
  const result = (status: number, payload: FindShowsResult["payload"]) => ({ status, payload });
  const classified = classifyYoutubeInput(text);
  if (classified.kind === "error") return result(400, { error: classified.message });
  if (!deps.catalog) {
    return result(503, { error: "The TV could not reach YouTube." });
  }

  try {
    if (classified.kind === "search") {
      const found = await deps.catalog.search(classified.query, pageToken);
      const cards = Array.isArray(found) ? found : found.cards;
      const nextPageToken = Array.isArray(found) ? null : found.nextPageToken;
      if (cards.length === 0 && !pageToken) {
        return result(200, { cards: [], nextPageToken: null, error: "No shows found." });
      }
      return result(200, { cards, nextPageToken });
    }
    if (classified.kind === "channel") {
      const card = await deps.catalog.channelUploads(classified);
      if (!card) {
        return result(404, {
          error: "That channel could not be added. Paste a video or playlist from it.",
        });
      }
      return result(200, { cards: [card] });
    }
    const cards: ShowCard[] = [];
    for (const choice of classified.choices) {
      if (deps.catalogOnly?.()) {
        return result(403, { error: "Choose a show from the built-in catalog." });
      }
      const meta =
        choice.kind === "Video"
          ? await deps.catalog.video(choice.id)
          : await deps.catalog.playlist(choice.id);
      cards.push(cardFromChoice(choice.id, choice.kind, meta));
    }
    return result(200, { cards });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not reach YouTube.";
    return result(502, { error: message });
  }
}

async function findShows(
  rawBody: string,
  deps: LinkHandlerDeps,
): Promise<LinkHandlerResult> {
  let text = "";
  let pageToken: string | null = null;
  try {
    const parsed = JSON.parse(rawBody) as { text?: unknown; pageToken?: unknown };
    text = typeof parsed.text === "string" ? parsed.text : "";
    pageToken =
      typeof parsed.pageToken === "string" && parsed.pageToken.trim()
        ? parsed.pageToken.trim()
        : null;
  } catch {
    return json(400, { error: "Paste a YouTube link or type a show name." });
  }
  const found = await findShowCards(text, pageToken, deps);
  return json(found.status, found.payload);
}

async function libraryShows(deps: LinkHandlerDeps): Promise<LinkHandlerResult> {
  if (!deps.catalog) return json(200, { connected: false, cards: [] });
  try {
    return json(200, await deps.catalog.library());
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not reach YouTube.";
    return json(502, { error: message });
  }
}

async function addLink(
  repo: AllowlistRepository,
  rawBody: string,
  deps: LinkHandlerDeps,
): Promise<LinkHandlerResult> {
  let url = "";
  try {
    const parsedBody = JSON.parse(rawBody) as { url?: unknown };
    url = typeof parsedBody.url === "string" ? parsedBody.url : "";
  } catch {
    return json(400, { error: BAD_URL });
  }

  const parsed = parseYoutubeUrl(url);
  if (!parsed.ok) {
    return json(400, {
      error: parsed.error.kind === "UnsupportedHost" ? UNSUPPORTED : BAD_URL,
    });
  }

  if (repo.list().some((entry) => entry.id === parsed.value.id)) {
    return json(409, { error: DUPLICATE });
  }

  const canonical = canonicalYoutubeUrl(parsed.value.kind, parsed.value.id);
  let meta: OEmbedHit | null = null;
  if (deps.lookup) {
    try {
      meta = await deps.lookup(canonical);
    } catch {
      meta = null;
    }
  }
  if (deps.catalogOnly?.()) return restricted();
  if (repo.list().some((entry) => entry.id === parsed.value.id)) {
    return json(409, { error: DUPLICATE });
  }
  const title = meta?.title.trim() || parsed.value.id;
  const entry: AllowlistEntry = {
    id: parsed.value.id,
    kind: parsed.value.kind,
    title,
    thumbnailUrl: meta?.thumbnailUrl ?? null,
    embeddable: null,
    source: "ManualUrl",
    addedAtWallMs: deps.now,
    lastProbedWallMs: null,
  };
  repo.upsert(entry);
  deps.added?.("other");
  return json(201, { link: toView(entry) }, true);
}
