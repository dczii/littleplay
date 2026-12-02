import type { AllowlistEntry } from "@littleplay/core";
import { PRESET_PLAYLISTS, type PresetItem } from "../content/presetPlaylists";

const presetsById = new Map(PRESET_PLAYLISTS.map((preset) => [preset.id, preset]));

export function filterPresetEntries(entries: readonly AllowlistEntry[]): AllowlistEntry[] {
  return entries.filter((entry) => presetsById.get(entry.id)?.kind === entry.kind);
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
