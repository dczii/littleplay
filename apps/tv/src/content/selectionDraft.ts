import type { AllowlistEntry } from "@littleplay/core";
import type { AllowlistRepository } from "../data/allowlistRepo";
import { filterPresetEntries, isCatalogEntry, presetEntry } from "../subscriptions/catalog";
import { discoveryEntry, readCachedDiscovery } from "./discoveryCatalog";
import { PRESET_PLAYLISTS } from "./presetPlaylists";

export type SelectionDraft = Map<string, AllowlistEntry>;
export function selectionFrom(entries: readonly AllowlistEntry[], catalogOnly: boolean): SelectionDraft {
  return new Map((catalogOnly ? filterPresetEntries(entries) : entries).map(entry => [entry.id, entry]));
}
function samePick(a: AllowlistEntry | undefined, b: AllowlistEntry | undefined): boolean {
  return a?.id === b?.id && a?.kind === b?.kind && a?.source === b?.source;
}
export function hasSelectionChanges(initial: SelectionDraft, draft: SelectionDraft): boolean {
  return initial.size !== draft.size || [...draft].some(([id, entry]) => !samePick(entry, initial.get(id)));
}

/** Bring an open picker up to date after the phone or a backup changed the list.
 * The parent's unsaved edits are replayed on top of the live selection, under
 * the same rules saving uses. */
export function rebaseSelection(open: {initial: SelectionDraft; draft: SelectionDraft},
  entries: readonly AllowlistEntry[], catalogOnly: boolean): {initial: SelectionDraft; draft: SelectionDraft} {
  const live = selectionFrom(entries, catalogOnly), draft = new Map(live);
  for (const [id, original] of open.initial) {
    const current = live.get(id);
    if (!open.draft.has(id) && current && samePick(current, original) &&
        current.addedAtWallMs === original.addedAtWallMs) draft.delete(id);
  }
  for (const [id, entry] of open.draft) {
    if (samePick(open.initial.get(id), entry)) continue;
    if (!live.has(id) || entry.source === "Discovery" || entry.source === "Catalog") draft.set(id, entry);
  }
  return {initial: live, draft};
}

/** Only explicit draft edits are performed. Concurrent remote additions/removals
 * and hidden legacy entries remain untouched. Validate new dynamic picks using
 * cache authority at save time, never the UI's submitted metadata. */
export function saveSelectionDraft(repo: AllowlistRepository, initial: SelectionDraft, draft: SelectionDraft,
  catalogOnly: boolean, now = Date.now()): {entries: AllowlistEntry[]} | {error: string} {
  const live = new Map(repo.list().map(entry => [entry.id, entry]));
  const remove: string[] = [], add: AllowlistEntry[] = [];
  const snapshot = readCachedDiscovery(repo, now);
  for (const [id, original] of initial) {
    if (draft.has(id)) continue;
    const current = live.get(id);
    // Another device might have replaced this selection since the draft opened.
    if (current && samePick(current, original) && current.addedAtWallMs === original.addedAtWallMs) {
      remove.push(id); live.delete(id);
    }
  }
  for (const [id, entry] of draft) {
    if (samePick(initial.get(id), entry)) continue;
    let next = entry;
    if (entry.source === "Discovery") {
      const verified = discoveryEntry(snapshot, id, now);
      if (!verified) return {error: "A selected video is no longer in the catalog. Remove it and choose another."};
      next = verified;
    } else if (entry.source === "Catalog") {
      const preset = PRESET_PLAYLISTS.find(item => item.id === id && item.kind === entry.kind);
      if (!preset) return {error: "Choose an available built-in show."};
      next = presetEntry(preset, now);
    }
    if (catalogOnly && !isCatalogEntry(next)) return {error: "Choose a video from the shared catalog."};
    const current = live.get(id);
    // Explicit catalog selection may promote the same previously manual video.
    // Otherwise keep a concurrently added copy rather than replacing metadata.
    if (!current || (next.source === "Discovery" || next.source === "Catalog") && !samePick(current, next)) {
      live.set(id, next); add.push(next);
    }
  }
  if (!selectionFrom([...live.values()], catalogOnly).size) return {error: "Select at least one video before saving."};
  repo.applyEdits(remove, add);
  return {entries: repo.list()};
}
