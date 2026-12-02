import { describe, expect, it, vi } from "vitest";
import { createMemorySqlExecutor, SqliteKv } from "../data/sqliteKv";
import { clearParentPin, hasParentPin, setParentPin, unlockParentPin } from "./pin";
import { deviceTime } from "../time/deviceTime";

vi.mock("expo-crypto", () => ({ getRandomBytes: (length: number) => new Uint8Array(length).fill(99) }));
vi.mock("../time/deviceTime", () => ({ deviceTime: vi.fn(() => ({ elapsedRealtimeMs: 1000, wallClockMs: 1000, bootCount: 7 })) }));

describe("device parent PIN", () => {
  it("stores only a salted verifier, scopes it to the parent, and requires recovery to replace it", async () => {
    const kv = new SqliteKv(createMemorySqlExecutor());
    expect(await setParentPin(kv, "first", "12")).toBeTruthy();
    expect(hasParentPin(kv, "first")).toBe(false);
    expect(await setParentPin(kv, "first", "1234")).toBeNull();
    expect(hasParentPin(kv, "first")).toBe(true);
    expect([...kv.getAll().values()].join("")).not.toContain("1234");
    expect(await setParentPin(kv, "first", "4321")).toBeTruthy();
    expect(await unlockParentPin(kv, "first", "1234")).toBeNull();
    expect(await unlockParentPin(kv, "second", "1234")).toBeTruthy();
    clearParentPin(kv, "first");
    expect(hasParentPin(kv, "first")).toBe(false);
  });

  it("retains the lockout over a reopen and serializes parallel guesses", async () => {
    const sql = createMemorySqlExecutor();
    const kv = new SqliteKv(sql);
    await setParentPin(kv, "parent", "1234");
    const guesses = await Promise.all([unlockParentPin(kv, "parent", "9999"), unlockParentPin(kv, "parent", "1234")]);
    expect(guesses.every(Boolean)).toBe(true);
    for (let i = 0; i < 4; i++) await unlockParentPin(kv, "parent", "0000");
    const reopened = new SqliteKv(sql);
    expect(await unlockParentPin(reopened, "parent", "1234")).toMatch(/30 seconds/);
    vi.mocked(deviceTime).mockReturnValueOnce({ elapsedRealtimeMs: 32000, wallClockMs: 32000, bootCount: 7 });
    expect(await unlockParentPin(reopened, "parent", "1234")).toBeNull();
  });

  it("does not recreate a cleared verifier if setup is still hashing", async () => {
    const kv = new SqliteKv(createMemorySqlExecutor());
    const creating = setParentPin(kv, "removed", "1234");
    clearParentPin(kv, "removed");
    expect(await creating).toMatch(/canceled/);
    expect(hasParentPin(kv, "removed")).toBe(false);
  });
});
