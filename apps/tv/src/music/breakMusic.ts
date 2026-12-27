import type { TimerPhase } from "@littleplay/core";
import { KV_KEYS, type SqliteKv } from "../data/sqliteKv";

/** Off until a parent turns it on. */
export function loadBreakMusic(kv: SqliteKv): boolean {
  return kv.get(KV_KEYS.breakMusic) === "1";
}

export function saveBreakMusic(kv: SqliteKv, on: boolean): void {
  kv.set(KV_KEYS.breakMusic, on ? "1" : "0");
}

/** Music belongs to the break alone. It never plays over a show or from the background. */
export function shouldPlayBreakMusic(state: {
  enabled: boolean;
  foreground: boolean;
  phase: TimerPhase | undefined;
}): boolean {
  return state.enabled && state.foreground && state.phase === "Resting";
}
