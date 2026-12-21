import type { AllowlistCursor, ExpandedVideoId } from "@littleplay/core";

export type PlaybackChannel = {
  /** 1-based dial position, in allowlist order. */
  number: number;
  entryId: string;
  title: string;
  thumbnailUrl: string | null;
};

export function formatChannelNumber(number: number): string {
  return String(number).padStart(2, "0");
}

/** Each selected show is one channel, in the order it was saved. */
export function channelsFromEntries(
  entries: readonly {
    id: string;
    title: string;
    thumbnailUrl: string | null;
  }[],
): PlaybackChannel[] {
  return entries.map((entry, index) => ({
    number: index + 1,
    entryId: entry.id,
    title: entry.title,
    thumbnailUrl: entry.thumbnailUrl,
  }));
}

/**
 * The channel Continue resumes, before any playlist is expanded: the cursor's
 * show while it is still selected, otherwise the first show.
 */
export function upNextChannel(
  channels: readonly PlaybackChannel[],
  cursorEntryId: string | null,
): PlaybackChannel | null {
  return (
    channels.find((channel) => channel.entryId === cursorEntryId) ??
    channels[0] ??
    null
  );
}

/**
 * Android TV emits D-pad and channel keys on key up (`eventKeyAction` 1).
 * Key down is not sent unless a native flag is turned on, so treating 0 as
 * the only press drops every remote left/right.
 */
export function channelDeltaForTvEvent(event: {
  eventType?: string | null;
  eventKeyAction?: number | null;
}): -1 | 0 | 1 {
  if (event.eventKeyAction != null && event.eventKeyAction !== 1) return 0;
  if (event.eventType === "right" || event.eventType === "channelUp") return 1;
  if (event.eventType === "left" || event.eventType === "channelDown") return -1;
  return 0;
}

/**
 * Step the dial. Unknown current lands on the first channel for a positive
 * step and the last channel for a negative step. The dial wraps.
 */
export function stepChannel(
  channels: readonly PlaybackChannel[],
  currentEntryId: string | null,
  delta: number,
): PlaybackChannel | null {
  if (channels.length === 0 || delta === 0) return null;
  const at = channels.findIndex((channel) => channel.entryId === currentEntryId);
  if (at < 0) {
    return delta < 0 ? channels[channels.length - 1]! : channels[0]!;
  }
  const next = (at + delta) % channels.length;
  const wrapped = next < 0 ? next + channels.length : next;
  return channels[wrapped] ?? null;
}

export type ChannelResume = {
  videoId: string;
  seconds: number;
};

/** Ignore a glance at a channel so coming back does not seek to a flash. */
const MIN_RESUME_SECONDS = 1;

/**
 * Where to start a channel. A remembered spot wins when that video is still
 * playable; otherwise the channel starts at its first playable video.
 */
export function resumeOnChannel(
  expanded: readonly ExpandedVideoId[],
  entryId: string,
  spot: ChannelResume | null,
  definitiveSkipIds: ReadonlySet<string> = new Set(),
  cursor: AllowlistCursor | null = null,
): { item: ExpandedVideoId; seconds: number } | null {
  if (
    spot &&
    spot.seconds >= MIN_RESUME_SECONDS &&
    !definitiveSkipIds.has(spot.videoId)
  ) {
    const remembered = expanded.find(
      (item) => item.entryId === entryId && item.videoId === spot.videoId,
    );
    if (remembered) return { item: remembered, seconds: spot.seconds };
  }
  const onThisChannel = cursor?.entryId === entryId ? cursor : null;
  const item = nextInChannel(
    expanded,
    entryId,
    onThisChannel,
    definitiveSkipIds,
    false,
  );
  if (!item) return null;
  return { item, seconds: 0 };
}

/**
 * Next playable video that stays on one channel.
 * `startAfter` walks forward from the cursor and wraps to the start of that
 * channel. A cursor on another channel starts at the first playable item.
 */
export function nextInChannel(
  expanded: readonly ExpandedVideoId[],
  entryId: string,
  cursor: AllowlistCursor | null,
  definitiveSkipIds: ReadonlySet<string> = new Set(),
  startAfter = false,
): ExpandedVideoId | null {
  const channel = expanded.filter((item) => item.entryId === entryId);
  if (channel.length === 0) return null;

  let start = 0;
  if (cursor?.entryId === entryId) {
    const at = channel.findIndex((item) => item.index === cursor.index);
    if (at >= 0) start = startAfter ? at + 1 : at;
  }

  for (let step = 0; step < channel.length; step++) {
    const candidate = channel[(start + step) % channel.length]!;
    if (!definitiveSkipIds.has(candidate.videoId)) return candidate;
  }
  return null;
}

/**
 * Pick up where watching stopped: the cursor's channel (or the first channel
 * if that show is gone), at its remembered spot when that video still plays.
 */
export function resumeWatching(
  expanded: readonly ExpandedVideoId[],
  cursor: AllowlistCursor | null,
  spots: ReadonlyMap<string, ChannelResume>,
  definitiveSkipIds: ReadonlySet<string> = new Set(),
): { item: ExpandedVideoId; seconds: number } | null {
  const first = resumeInChannel(expanded, cursor, definitiveSkipIds);
  if (!first) return null;
  return (
    resumeOnChannel(
      expanded,
      first.entryId,
      spots.get(first.entryId) ?? null,
      definitiveSkipIds,
      cursor,
    ) ?? { item: first, seconds: 0 }
  );
}

/** Resume the cursor's channel, or the first channel if that show is gone. */
export function resumeInChannel(
  expanded: readonly ExpandedVideoId[],
  cursor: AllowlistCursor | null,
  definitiveSkipIds: ReadonlySet<string> = new Set(),
): ExpandedVideoId | null {
  if (cursor) {
    const stayed = nextInChannel(
      expanded,
      cursor.entryId,
      cursor,
      definitiveSkipIds,
      false,
    );
    if (stayed) return stayed;
  }
  for (const entryId of new Set(expanded.map((item) => item.entryId))) {
    const item = nextInChannel(expanded, entryId, null, definitiveSkipIds, false);
    if (item) return item;
  }
  return null;
}
