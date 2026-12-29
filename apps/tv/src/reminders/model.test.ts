import { describe, expect, it } from "vitest";
import { TimerEngine, freshPersistedTimer, type TimeView } from "@littleplay/core";
import { completedReminderCycle, shouldInvite, unavailableReminders } from "./model";

const time = (minutes: number): TimeView => ({
  bootCount: 1, elapsedRealtimeMs: minutes * 60000, wallClockMs: 1000000 + minutes * 60000,
});
const policy = { watchDurationMs: 5 * 60000, restDurationMs: 5 * 60000 };

describe("reminder invitation", () => {
  it("appears only for eligible devices after a completed cycle and not after a choice", () => {
    const fresh = { ...unavailableReminders, available: true };
    expect(shouldInvite(fresh, false)).toBe(false);
    expect(shouldInvite(fresh, true)).toBe(true);
    expect(shouldInvite(unavailableReminders, true)).toBe(false);
    expect(shouldInvite({ ...fresh, dismissed: true }, true)).toBe(false);
    expect(shouldInvite({ ...fresh, asked: true }, true)).toBe(false);
    expect(shouldInvite({ ...fresh, enabled: true }, true)).toBe(false);
  });

  it("does not qualify setup, watch expiry or reset but does qualify rest expiry", () => {
    const engine = new TimerEngine(freshPersistedTimer());
    const setup = engine.completeSetup(policy, time(0));
    if (setup.kind !== "Applied") throw new Error("setup rejected");
    expect(completedReminderCycle(setup.event)).toBe(false);
    engine.confirmWatching(time(1));
    expect(completedReminderCycle(engine.tick(time(6)))).toBe(false);
    expect(completedReminderCycle(engine.tick(time(11)))).toBe(true);
    const reset = engine.resetCycle(time(12));
    if (reset.kind !== "Applied") throw new Error("reset rejected");
    expect(completedReminderCycle(reset.event)).toBe(false);
  });

  it("qualifies a cycle recovered after both deadlines elapsed", () => {
    const engine = new TimerEngine(freshPersistedTimer());
    engine.completeSetup(policy, time(0));
    engine.confirmWatching(time(1));
    const restored = new TimerEngine(engine.persisted());
    expect(completedReminderCycle(restored.tick(time(15)))).toBe(true);
  });
});
