import type { SqliteKv } from "./sqliteKv";

/** Earlier versions stored a salted parent PIN verifier under this prefix. */
const LEGACY_PIN_PREFIX = "parent.pin.";

/** LittlePlay no longer has a parent PIN, so drop any verifier an older version left behind. */
export function forgetParentPins(kv: SqliteKv): void {
  for (const key of kv.getAll().keys()) {
    if (key.startsWith(LEGACY_PIN_PREFIX)) kv.delete(key);
  }
}
