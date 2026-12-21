import { describe, expect, it } from "vitest";
import { createMemorySqlExecutor, SqliteKv, KV_KEYS } from "../data/sqliteKv";
import { hasAcceptedTerms, TERMS_VERSION } from "./terms";

describe("versioned parent acceptance", () => {
  it("requires a new acceptance after terms change", () => {
    const kv = new SqliteKv(createMemorySqlExecutor());
    expect(hasAcceptedTerms(kv)).toBe(false);
    kv.set(KV_KEYS.acceptedTerms, "previous");
    expect(hasAcceptedTerms(kv)).toBe(false);
    kv.set(KV_KEYS.acceptedTerms, TERMS_VERSION);
    expect(hasAcceptedTerms(kv)).toBe(true);
  });
});
