import type { TimerEvent } from "@littleplay/core";

/** An actual completed rest, including recovery across both deadlines. Never a reset or setup. */
export function completedReminderCycle(event: TimerEvent): boolean {
  return event.kind === "PhaseChanged" && event.to === "AwaitingConfirmation" &&
    (event.reason === "RestExpired" || event.reason === "RecoveredPastRest" ||
      (event.from === "Resting" && event.reason === "PolicyExpiredCurrentPhase"));
}

export type ReminderState = {
  available: boolean;
  enabled: boolean;
  allowed: boolean;
  asked: boolean;
  dismissed: boolean;
};

export const unavailableReminders: ReminderState = {
  available: false, enabled: false, allowed: false, asked: false, dismissed: false,
};

export function shouldInvite(state: ReminderState, cycleCompleted: boolean): boolean {
  return state.available && cycleCompleted && !state.enabled && !state.asked && !state.dismissed;
}
