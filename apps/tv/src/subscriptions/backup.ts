import type { AllowlistEntry } from "@littleplay/core";
import { discoveryEntry, type DiscoverySnapshot } from "../content/discoveryCatalog";

export type BackupTimes = { watch: number; rest: number };
export type BackupShow = Pick<AllowlistEntry, "id" | "kind" | "title" | "thumbnailUrl" | "source">;
export type BackupSettings = { times: BackupTimes; shows: BackupShow[] };
export type BackupSection = keyof BackupSettings;
export type RemoteBackup = { times: BackupTimes; shows: BackupShow[] | null; revision: number };
/** Fingerprints of the settings this device and the account last agreed on. */
export type BackupBase = Partial<Record<BackupSection, string>>;
export type BackupChoice = { section: BackupSection; keep: "device" | "account" };
export type BackupConflicts = Partial<BackupSettings>;

export type BackupDeps = {
  read: () => Promise<RemoteBackup | null>;
  /** Writes only when the stored revision still matches. False means another device wrote first. */
  write: (settings: RemoteBackup, revision: number | null) => Promise<boolean>;
  /** Reads live settings, never a rendered copy that may lag behind an applied change. */
  local: () => BackupSettings | null;
  base: () => BackupBase;
  saveBase: (base: BackupBase) => void;
  applyTimes: (times: BackupTimes) => string | null;
  applyShows: (shows: BackupShow[]) => void;
  active: () => boolean;
};

const timesKey = ({ watch, rest }: BackupTimes) => `${watch}/${rest}`;
/** Titles and thumbnails can refresh on their own, so only the list itself counts as a change. */
const showsKey = (shows: readonly BackupShow[]) => JSON.stringify(shows.map((show) => [show.kind, show.id]));

export function settingsKey(settings: BackupSettings): string {
  return timesKey(settings.times) + showsKey(settings.shows);
}

export function toBackupShows(entries: readonly AllowlistEntry[]): BackupShow[] {
  return entries.map(({ id, kind, title, thumbnailUrl, source }) => ({ id, kind, title, thumbnailUrl, source }));
}

/** Rebuild the local list in account order, keeping what this device already knows about each show. */
export function restoreShows(
  shows: readonly BackupShow[], current: readonly AllowlistEntry[], now: number, snapshot: DiscoverySnapshot | null = null,
): AllowlistEntry[] {
  const known = new Map(current.map((entry) => [entry.id, entry]));
  return shows.map((show, index) => {
    const previous = known.get(show.id);
    const verified = show.source === "Discovery" && show.kind === "Video"
      ? discoveryEntry(snapshot, show.id, now) : null;
    // The backup is user-writable. Preserve locally established provenance or
    // validate against the shared snapshot; never elevate an arbitrary backup ID.
    const source = show.source === "Discovery" && !verified &&
      !(previous?.source === "Discovery" && previous.kind === show.kind && show.kind === "Video")
      ? "ManualUrl" : show.source;
    return {
      ...(previous ?? {embeddable: null, lastProbedWallMs: null}), ...show,
      ...(verified ? {title: verified.title, thumbnailUrl: verified.thumbnailUrl} : {}),
      source, addedAtWallMs: now - shows.length + index,
    };
  });
}

export function parseShows(value: unknown): BackupShow[] | null {
  if (!Array.isArray(value)) return null;
  const seen = new Set<string>();
  return value.flatMap((item): BackupShow[] => {
    const show = item as Partial<BackupShow> | null;
    if (typeof show?.id !== "string" || !/^[\w-]{1,128}$/.test(show.id) || seen.has(show.id)) return [];
    if (show.kind !== "Video" && show.kind !== "Playlist") return [];
    seen.add(show.id);
    return [{
      id: show.id,
      kind: show.kind,
      title: typeof show.title === "string" && show.title ? show.title : show.id,
      thumbnailUrl: typeof show.thumbnailUrl === "string" && show.thumbnailUrl.startsWith("https://")
        ? show.thumbnailUrl : null,
      source: show.source === "Catalog" || show.source === "Account" || show.source === "Discovery" ? show.source : "ManualUrl",
    }];
  });
}

type Move = "same" | "push" | "pull" | "conflict";

function compare(local: string, base: string | undefined, remote: string | null): Move {
  if (remote === null) return "push";
  if (local === remote) return "same";
  if (local === base) return "pull";
  if (remote === base) return "push";
  return "conflict";
}

/**
 * Sync one account. A side that has not changed since the last agreement takes
 * the other side's value. When both differ, or the two have never agreed,
 * neither is touched until the parent chooses.
 */
export async function syncBackup(deps: BackupDeps, choice?: BackupChoice): Promise<BackupConflicts | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const remote = await deps.read();
    const local = deps.local();
    if (!deps.active() || !local) return null;
    const base = deps.base();
    const keys = { times: timesKey(local.times), shows: showsKey(local.shows) };
    const remoteKeys = {
      times: remote && timesKey(remote.times),
      shows: remote?.shows ? showsKey(remote.shows) : null,
    };
    const decide = (section: BackupSection, agreed: string | undefined): Move => {
      const move = compare(keys[section], agreed, remoteKeys[section]);
      if (move !== "conflict" || choice?.section !== section) return move;
      return choice.keep === "device" ? "push" : "pull";
    };
    const times = decide("times", base.times);
    // An empty list on either side has nothing to lose on first sign-in.
    const shows = decide("shows", base.shows ?? showsKey([]));

    const next: BackupBase = { ...base };
    if (times === "pull" && remote) {
      const error = deps.applyTimes(remote.times);
      if (error) throw new Error(error);
      next.times = timesKey(remote.times);
    }
    if (shows === "pull" && remote?.shows) {
      deps.applyShows(remote.shows);
      next.shows = showsKey(remote.shows);
    }
    if (times === "same") next.times = keys.times;
    if (shows === "same") next.shows = keys.shows;
    deps.saveBase(next);

    if (times === "push" || shows === "push") {
      const saved = await deps.write({
        times: times === "push" || !remote ? local.times : remote.times,
        shows: shows === "push" || !remote ? local.shows : remote.shows,
        revision: (remote?.revision ?? 0) + 1,
      }, remote?.revision ?? null);
      if (!deps.active()) return null;
      if (!saved) continue;
      if (times === "push") next.times = keys.times;
      if (shows === "push") next.shows = keys.shows;
      deps.saveBase(next);
    }
    return {
      ...(times === "conflict" && remote ? { times: remote.times } : {}),
      ...(shows === "conflict" && remote?.shows ? { shows: remote.shows } : {}),
    };
  }
  throw new Error("Another device is changing these settings. Try again.");
}
