import { describe, expect, it } from "vitest";
import { createMemorySqlExecutor, SqliteKv } from "../data/sqliteKv";
import { cyclePolicy, hasFreeTrial, hasRoutines, routineKey, type AccessCheck } from "./access";

const clock = { wallClockMs: Date.parse("2026-12-05T12:00:00"), elapsedRealtimeMs: 1000, bootCount: 1 };
const check: AccessCheck = {
  clock,
  access: {
    trialEndsAt: "2026-12-06T00:00:00Z",
    paidUntil: null,
    plan: null,
    autoRenews: false,
    serverTime: "2026-12-05T00:00:00Z",
  },
};
const basic = { watchDurationMs: 600000, restDurationMs: 900000 };
const weekdays = { watchDurationMs: 300000, restDurationMs: 600000 };
const weekends = { watchDurationMs: 900000, restDurationMs: 1200000 };

describe("subscription access for a watch cycle", () => {
  it("does not extend access when the wall clock moves backward", () => {
    expect(hasRoutines(check, clock)).toBe(true);
    expect(hasRoutines(check, {
      ...clock, elapsedRealtimeMs: clock.elapsedRealtimeMs + 86400000,
      wallClockMs: clock.wallClockMs - 86400000,
    })).toBe(false);
    expect(hasRoutines(check, { ...clock, bootCount: 2 })).toBe(false);
  });

  it("only treats an unexpired trial as free-trial catalog access", () => {
    expect(hasFreeTrial(check, clock)).toBe(true);
    expect(hasFreeTrial({
      ...check,
      access: { ...check.access, trialEndsAt: "2026-12-04T00:00:00Z", paidUntil: "2026-12-20T00:00:00Z" },
    }, clock)).toBe(false);
  });

  it("uses the local day only for an active account with a saved routine", () => {
    const kv = new SqliteKv(createMemorySqlExecutor());
    kv.set(routineKey("parent"), JSON.stringify({ weekdays, weekends }));
    expect(cyclePolicy(kv, "parent", check, basic, clock)).toEqual(weekends);
    expect(cyclePolicy(kv, "another-parent", check, basic, clock)).toEqual(basic);
    expect(cyclePolicy(kv, "parent", null, basic, clock)).toEqual(basic);
  });
});
