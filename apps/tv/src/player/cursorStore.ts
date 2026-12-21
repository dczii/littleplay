import type { AllowlistCursor } from "@littleplay/core";
import { KV_KEYS, type SqliteKv } from "../data/sqliteKv";

const listeners = new Set<() => void>();

/**
 * Hear every cursor write, including the phone remote picking a channel
 * between shows, so the Ready screen can show the channel Continue resumes.
 */
export function subscribeCursor(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notifyCursor(): void {
  for (const listener of [...listeners]) listener();
}

export function loadCursor(kv: SqliteKv): AllowlistCursor | null {
  const entryId = kv.get(KV_KEYS.allowlistCursorEntryId);
  const indexRaw = kv.get(KV_KEYS.allowlistCursorIndex);
  if (!entryId || indexRaw == null) return null;
  const index = Number(indexRaw);
  if (!Number.isFinite(index) || index < 0) return null;
  return { entryId, index };
}

export function saveCursor(kv: SqliteKv, cursor: AllowlistCursor): void {
  kv.set(KV_KEYS.allowlistCursorEntryId, cursor.entryId);
  kv.set(KV_KEYS.allowlistCursorIndex, String(cursor.index));
  notifyCursor();
}

export function clearCursor(kv: SqliteKv): void {
  kv.delete(KV_KEYS.allowlistCursorEntryId);
  kv.delete(KV_KEYS.allowlistCursorIndex);
  notifyCursor();
}
