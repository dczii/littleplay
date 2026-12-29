import { describe, expect, it } from "vitest";
import { SqliteKv, createMemorySqlExecutor } from "../data/sqliteKv";
import { loadBreakMusic, saveBreakMusic, shouldPlayBreakMusic } from "./breakMusic";

describe("break music", () => {
  it("is off until a parent turns it on, and remembers the choice", () => {
    const kv = new SqliteKv(createMemorySqlExecutor());
    expect(loadBreakMusic(kv)).toBe(false);
    saveBreakMusic(kv, true);
    expect(loadBreakMusic(kv)).toBe(true);
    saveBreakMusic(kv, false);
    expect(loadBreakMusic(kv)).toBe(false);
  });

  it("plays only while a break is running", () => {
    const on = { enabled: true, foreground: true };
    expect(shouldPlayBreakMusic({ ...on, phase: "Resting" })).toBe(true);
    for (const phase of ["Setup", "AwaitingConfirmation", "Playing", undefined] as const) {
      expect(shouldPlayBreakMusic({ ...on, phase })).toBe(false);
    }
  });

  it("stays silent when turned off or in the background", () => {
    expect(shouldPlayBreakMusic({ enabled: false, foreground: true, phase: "Resting" })).toBe(false);
    expect(shouldPlayBreakMusic({ enabled: true, foreground: false, phase: "Resting" })).toBe(false);
  });
});
