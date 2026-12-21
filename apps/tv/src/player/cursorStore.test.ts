import { describe, expect, it } from "vitest";
import { createMemorySqlExecutor, SqliteKv } from "../data/sqliteKv";
import { clearCursor, loadCursor, saveCursor, subscribeCursor } from "./cursorStore";

function memoryKv(): SqliteKv {
  const kv = new SqliteKv(createMemorySqlExecutor());
  kv.migrate();
  return kv;
}

describe("cursorStore", () => {
  it("tells listeners about every save and clear", () => {
    const kv = memoryKv();
    const seen: (string | null)[] = [];
    const stop = subscribeCursor(() => seen.push(loadCursor(kv)?.entryId ?? null));

    saveCursor(kv, { entryId: "franklin", index: 0 });
    saveCursor(kv, { entryId: "bear", index: 2 });
    clearCursor(kv);
    stop();
    saveCursor(kv, { entryId: "blue", index: 0 });

    expect(seen).toEqual(["franklin", "bear", null]);
    expect(loadCursor(kv)).toEqual({ entryId: "blue", index: 0 });
  });
});
