import { describe, expect, it } from "vitest";
import { forgetParentPins } from "./forgetParentPins";
import { createMemorySqlExecutor, SqliteKv } from "./sqliteKv";

describe("forgetParentPins", () => {
  it("removes stored PIN verifiers and keeps everything else", () => {
    const kv = new SqliteKv(createMemorySqlExecutor());
    kv.migrate();
    kv.set("parent.pin.local-parent", "{}");
    kv.set("parent.pin.account-1", "{}");
    kv.set("accepted_terms_version", "v1");

    forgetParentPins(kv);

    expect([...kv.getAll().keys()]).toEqual(["accepted_terms_version"]);
  });
});
