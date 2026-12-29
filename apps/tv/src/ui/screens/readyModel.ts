import type { TimerSnapshot } from "@littleplay/core";
import type { ReminderControls } from "../../reminders/useReminders";
import type { PlaybackChannel } from "../../player/channels";

export type ReadyProps = {
  snapshot: TimerSnapshot;
  reminders?: ReminderControls;
  onContinue: () => void;
  onOpenSettings: () => void;
  onManageContent: () => void;
  allowlistEmpty?: boolean;
  /** Subscription access ended, so built-in shows are hidden. */
  trialEnded?: boolean;
  catalogOnly?: boolean;
  continueBusy?: boolean;
  noPlayable?: boolean;
  continueError?: string | null;
  /** The channel Continue resumes. Its poster follows every channel change. */
  upNext?: PlaybackChannel | null;
};

/** Why Continue cannot run yet; null when it can. */
export type ReadyBlock = "videos" | "plan" | "playable" | null;

/** Never leave a dead button: each blocked state gets the one action that unblocks it. */
export function readyBlock({
  allowlistEmpty = false,
  trialEnded = false,
  noPlayable = false,
}: Pick<ReadyProps, "allowlistEmpty" | "trialEnded" | "noPlayable">): ReadyBlock {
  if (allowlistEmpty) return trialEnded ? "plan" : "videos";
  return noPlayable ? "playable" : null;
}

export function readyCopy(block: ReadyBlock, touch: boolean, catalogOnly: boolean) {
  switch (block) {
    case "videos":
      return {
        title: "Nothing to watch yet.",
        sub: catalogOnly
          ? "Add videos in Manage playlists to start watching."
          : touch
            ? "Browse Popular and New or search YouTube in Manage playlists."
            : "Add videos in Manage playlists, or scan the code in Parent settings to add YouTube links.",
        action: "Add videos",
      };
    case "plan":
      return {
        title: "Your free trial has ended.",
        sub: "A parent can choose a plan in Parent settings to keep watching.",
        action: "Parent settings",
      };
    case "playable":
      return {
        title: "Nothing can play right now.",
        sub: "None of your videos can play on this device. Try other shows in Manage playlists.",
        action: "Manage playlists",
      };
    default:
      return {
        title: "Ready when you are.",
        sub: "Your timer starts only after you continue.",
        action: "Continue watching",
      };
  }
}

/** Stand-in poster copy when there is nothing to play. */
export function emptyPosterCopy(block: "videos" | "plan") {
  return block === "plan"
    ? { title: "No shows available", sub: "Choose a plan to bring them back." }
    : { title: "No videos yet", sub: "Shows you add will play here." };
}

export function minutesLabel(n: number): string {
  return `${n} minute${n === 1 ? "" : "s"}`;
}
