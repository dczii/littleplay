import type { AllowlistEntry } from "@littleplay/core";
import { PRESET_PLAYLISTS, type PresetItem } from "../content/presetPlaylists";

const presetsById = new Map(PRESET_PLAYLISTS.map((preset) => [preset.id, preset]));

/** Only bundled IDs or locally verified discovery picks qualify for catalog-only playback.
 * A manual/search/account entry must never gain access just by matching a dynamic ID. */
export function isCatalogEntry(entry: AllowlistEntry): boolean {
  return presetsById.get(entry.id)?.kind === entry.kind ||
    (entry.source === "Discovery" && entry.kind === "Video" && /^[A-Za-z0-9_-]{11}$/.test(entry.id));
}

export function filterPresetEntries(entries: readonly AllowlistEntry[]): AllowlistEntry[] {
  return entries.filter(isCatalogEntry);
}

export function presetEntry(preset: PresetItem, now: number): AllowlistEntry {
  return {
    id: preset.id,
    kind: preset.kind,
    title: preset.title,
    thumbnailUrl: preset.thumbnailUrl,
    embeddable: preset.kind === "Video" ? true : null,
    source: "Catalog",
    addedAtWallMs: now,
    lastProbedWallMs: null,
  };
}
