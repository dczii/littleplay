import { createMemorySqlExecutor, KV_KEYS, SqliteKv } from "./sqliteKv";
import { loadStore, saveTimer } from "./timerStore";
import {
  DEFAULT_POLICY,
  freshPersistedTimer,
} from "@littleplay/core";
import { describe, expect, it } from "vitest";

describe("sqlite kv timer mapping", () => {
  it("round-trips PersistedTimer without PIN fields", () => {
    const kv = new SqliteKv(createMemorySqlExecutor());
    kv.migrate();

    const fresh = loadStore(kv);
    expect(fresh.timer).toEqual(freshPersistedTimer());

    const timer = {
      ...freshPersistedTimer(),
      phase: "Playing" as const,
      policy: DEFAULT_POLICY,
      watchDeadlineElapsedMs: 1000,
      watchDeadlineWallMs: 2_000_000,
      restDeadlineElapsedMs: null,
      restDeadlineWallMs: null,
      phaseStartElapsedMs: 0,
      phaseStartWallMs: 1_999_000,
      deadlineBootCount: 3,
    };
    saveTimer(kv, timer);

    const loaded = loadStore(kv);
    expect(loaded.timer).toEqual(timer);

    const keys = [...kv.getAll().keys()];
    expect(keys.some((k) => k.startsWith("pin"))).toBe(false);
  });
});

describe("first-run tour", () => {
  it("keeps an unfinished tour available until skipped or finished", () => {
    const db = createMemorySqlExecutor();
    const kv = new SqliteKv(db);
    kv.migrate();
    const fresh = loadStore(kv);
    expect(fresh.showTour).toBe(true);
    saveTimer(kv, fresh.timer);
    expect(loadStore(new SqliteKv(db)).showTour).toBe(true);

    kv.set(KV_KEYS.tourDismissed, "1");
    saveTimer(kv, fresh.timer);
    const reopened = loadStore(new SqliteKv(db));
    expect(reopened.showTour).toBe(false);
    expect(reopened.timer).toEqual(fresh.timer);
  });

  it.each(["AwaitingConfirmation", "Playing", "Resting"] as const)(
    "leaves existing installs in %s alone without a tour preference",
    (phase) => {
      const kv = new SqliteKv(createMemorySqlExecutor());
      kv.migrate();
      saveTimer(kv, { ...freshPersistedTimer(), phase });
      expect(loadStore(kv).showTour).toBe(false);
    },
  );
});
