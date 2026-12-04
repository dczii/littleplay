import type { TimeView, TimerPolicy } from "@littleplay/core";
import type { Access } from "./backend";
import type { SqliteKv } from "../data/sqliteKv";

export type AccessCheck = { access: Access; clock: TimeView };
export type WeeklyRoutine = { weekdays: TimerPolicy; weekends: TimerPolicy };

export const enrollmentKey = "subscriptions.parent";
export const basicPolicyKey = "subscriptions.basic_policy";

export function readLocal<T>(kv: SqliteKv, key: string): T | null {
  const stored = kv.get(key);
  if (!stored) return null;
  try {
    return JSON.parse(stored) as T;
  } catch {
    return null;
  }
}

export function hasRoutines(check: AccessCheck | null, now: TimeView): boolean {
  if (!check) return false;
  const { clock, access } = check;
  if (clock.bootCount !== now.bootCount || now.elapsedRealtimeMs < clock.elapsedRealtimeMs) {
    return false;
  }
  const serverNow = Date.parse(access.serverTime) + Math.max(
    now.elapsedRealtimeMs - clock.elapsedRealtimeMs,
    now.wallClockMs - clock.wallClockMs,
  );
  return [access.trialEndsAt, access.paidUntil].some((end) => end && Date.parse(end) > serverNow);
}

export function hasFreeTrial(check: AccessCheck | null, now: TimeView): boolean {
  if (!check) return false;
  const { clock, access } = check;
  if (clock.bootCount !== now.bootCount || now.elapsedRealtimeMs < clock.elapsedRealtimeMs) {
    return false;
  }
  const serverNow = Date.parse(access.serverTime) + Math.max(
    now.elapsedRealtimeMs - clock.elapsedRealtimeMs,
    now.wallClockMs - clock.wallClockMs,
  );
  return Boolean(access.trialEndsAt && Date.parse(access.trialEndsAt) > serverNow);
}

export function routineKey(accountId: string) {
  return "subscriptions.routines." + accountId;
}

export function cyclePolicy(
  kv: SqliteKv,
  accountId: string,
  check: AccessCheck | null,
  basic: TimerPolicy,
  now: TimeView,
) {
  if (!hasRoutines(check, now)) return basic;
  const routine = readLocal<WeeklyRoutine>(kv, routineKey(accountId));
  const day = new Date(now.wallClockMs).getDay();
  return (day === 0 || day === 6 ? routine?.weekends : routine?.weekdays) ?? basic;
}
