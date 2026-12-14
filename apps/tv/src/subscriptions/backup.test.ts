import { expect, it } from "vitest";
import { backupWrite } from "./backup";

it("preserves existing backup on login and account switch", () => {
  expect(backupWrite(null, "one", 900000, 1800000).ignoreDuplicates).toBe(true);
  expect(backupWrite("one", "two", 900000, 1800000).ignoreDuplicates).toBe(true);
});

it("writes only timer minutes and account ID on edits", () => {
  expect(backupWrite("one", "one", 900000, 1800000)).toEqual({
    row: { user_id: "one", watch_minutes: 15, rest_minutes: 30 },
    ignoreDuplicates: false,
  });
});
