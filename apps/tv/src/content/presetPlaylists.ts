import type { AllowlistKind } from "@littleplay/core";

export type PresetItem = {
  selection: "player.select_little_bear" | "player.select_daniel_tiger" | "player.select_thomas_and_friends" | "player.select_kids_field_trips" | "player.select_caities_classroom";
  collection: "stories" | "field_trips";
  id: string;
  kind: AllowlistKind;
  title: string;
  description: string;
  thumbnailUrl: string;
  /** Canonical YouTube URL for reference / future refresh. */
  url: string;
  /**
   * First playable video ids for catalog mode when Data API expand is
   * unavailable (restricted API key, offline, etc.).
   */
  seedVideoIds: readonly string[];
};

/**
 * App-bundled content parents can pick without connecting YouTube.
 * Prefer playlist?list= ids. A watch?v=&list= URL is a Video unless stored
 * as the playlist id explicitly.
 */
export const PRESET_PLAYLISTS: readonly PresetItem[] = [
  {
    id: "HiSU1iisbHA",
    selection: "player.select_little_bear",
    kind: "Video",
    collection: "stories",
    title: "Little Bear Full Episodes",
    description: "5-hour Little Bear marathon",
    thumbnailUrl: "https://i.ytimg.com/vi/HiSU1iisbHA/hqdefault.jpg",
    url: "https://www.youtube.com/watch?v=HiSU1iisbHA",
    seedVideoIds: ["HiSU1iisbHA"],
  },
  {
    id: "lBZ-CjqYJCo",
    selection: "player.select_daniel_tiger",
    kind: "Video",
    collection: "stories",
    title: "Daniel Tiger",
    description: "Favorite season 1 episodes",
    thumbnailUrl: "https://i.ytimg.com/vi/lBZ-CjqYJCo/hqdefault.jpg",
    url: "https://www.youtube.com/watch?v=lBZ-CjqYJCo",
    seedVideoIds: ["lBZ-CjqYJCo"],
  },
  {
    id: "AGEqfVxlc20",
    selection: "player.select_thomas_and_friends",
    kind: "Video",
    collection: "stories",
    title: "Thomas & Friends",
    description: "Favorite Thomas & Friends adventures",
    thumbnailUrl: "https://i.ytimg.com/vi/AGEqfVxlc20/hqdefault.jpg",
    url: "https://www.youtube.com/watch?v=AGEqfVxlc20",
    seedVideoIds: ["AGEqfVxlc20"],
  },
  {
    id: "8KtnrtHRiCg",
    selection: "player.select_kids_field_trips",
    kind: "Video",
    collection: "field_trips",
    title: "Kids Field Trips",
    description: "More than an hour of field trips",
    thumbnailUrl: "https://i.ytimg.com/vi/8KtnrtHRiCg/hqdefault.jpg",
    url: "https://www.youtube.com/watch?v=8KtnrtHRiCg",
    seedVideoIds: ["8KtnrtHRiCg"],
  },
  {
    id: "4T0H4_y1mqc",
    selection: "player.select_caities_classroom",
    kind: "Video",
    collection: "field_trips",
    title: "Caitie's Classroom Field Trips",
    description: "More than an hour of field trips",
    thumbnailUrl: "https://i.ytimg.com/vi/4T0H4_y1mqc/hqdefault.jpg",
    url: "https://www.youtube.com/watch?v=4T0H4_y1mqc",
    seedVideoIds: ["4T0H4_y1mqc"],
  },
];

export function seedVideoIdsFor(entryId: string): readonly string[] {
  return PRESET_PLAYLISTS.find((p) => p.id === entryId)?.seedVideoIds ?? [];
}
