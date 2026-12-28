import type { AllowlistEntry } from "@littleplay/core";
import type { AllowlistRepository } from "../data/allowlistRepo";
import { fetchVideoMetadata, type VideoMetadata } from "../youtube/client";
import { DISCOVERY_FRESH_MS, discoveryEntry, type DiscoverySnapshot } from "./discoveryCatalog";

const MAX_METADATA_AGE = 30 * DISCOVERY_FRESH_MS;

/** Refresh metadata for saved discoveries without adding/removing content. Items
 * outside the current rankings are looked up by ID only, in bounded batches.
 * A removed, restricted or unknown video stays selected for the parent to remove;
 * the player independently checks eligibility before every playback. */
export async function refreshDiscoveryMetadata(repo: AllowlistRepository, snapshot: DiscoverySnapshot | null,
  apiKey: string, options: {now?: number; lookup?: typeof fetchVideoMetadata} = {}): Promise<AllowlistEntry[]> {
  const now = options.now ?? Date.now(), lookup = options.lookup ?? fetchVideoMetadata;
  const entries = repo.list().filter(entry => entry.source === "Discovery" && entry.kind === "Video");
  const updates = new Map<string, Pick<AllowlistEntry, "title" | "thumbnailUrl" | "lastProbedWallMs">>();
  const due: AllowlistEntry[] = [];
  for (const entry of entries) {
    const current = discoveryEntry(snapshot, entry.id, now);
    if (current && (current.lastProbedWallMs ?? 0) >= (entry.lastProbedWallMs ?? 0)) {
      updates.set(entry.id, current);
    } else if (now - (entry.lastProbedWallMs ?? 0) >= DISCOVERY_FRESH_MS) due.push(entry);
  }
  const metadata = new Map<string, VideoMetadata>();
  if (apiKey) for (let i = 0; i < due.length; i += 50) {
    try {
      const rows = await lookup(due.slice(i, i + 50).map(entry => entry.id), {type: "apiKey"}, apiKey);
      if (!Array.isArray(rows)) break;
      for (const row of rows) metadata.set(row.id, row);
    } catch { break; }
  }
  for (const entry of due) {
    const row = metadata.get(entry.id);
    if (row && !row.missing) {
      updates.set(entry.id, {title: row.title || entry.id, thumbnailUrl: row.thumbnailUrl, lastProbedWallMs: now});
    } else if (row?.missing || now - (entry.lastProbedWallMs ?? entry.addedAtWallMs) >= MAX_METADATA_AGE) {
      // Do not retain removed or unrefreshable metadata indefinitely. Keep the
      // parent's ID and selection so the item can be removed or revalidated.
      updates.set(entry.id, {title: `Video ${entry.id}`, thumbnailUrl: null,
        lastProbedWallMs: row?.missing ? now : entry.lastProbedWallMs});
    }
  }
  // Re-read after requests: a simultaneous phone removal or replacement wins.
  const original = new Map(entries.map(entry => [entry.id, entry]));
  const changed: AllowlistEntry[] = [];
  for (const entry of repo.list()) {
    const start = original.get(entry.id), update = updates.get(entry.id);
    if (!start || !update || entry.source !== "Discovery" || entry.kind !== "Video" ||
        entry.addedAtWallMs !== start.addedAtWallMs || (entry.lastProbedWallMs ?? 0) > (update.lastProbedWallMs ?? 0)) continue;
    const {title, thumbnailUrl, lastProbedWallMs} = update;
    if (entry.title !== title || entry.thumbnailUrl !== thumbnailUrl || entry.lastProbedWallMs !== lastProbedWallMs) {
      changed.push({...entry, title, thumbnailUrl, lastProbedWallMs});
    }
  }
  if (changed.length) repo.applyEdits([], changed);
  return changed;
}
