import { KV_KEYS, type SqliteKv } from "../data/sqliteKv";

/** Increment when material terms or privacy practices change. */
export const TERMS_VERSION = "2026-12-21.2";
export const PRIVACY_URL = "https://github.com/dczii/90s-tv/blob/main/PRIVACY.md";
export const TERMS_URL = "https://github.com/dczii/90s-tv/blob/main/TERMS.md";
export const YOUTUBE_TERMS_URL = "https://www.youtube.com/t/terms";
export const GOOGLE_PRIVACY_URL = "https://policies.google.com/privacy";

export function hasAcceptedTerms(kv: SqliteKv): boolean {
  return kv.get(KV_KEYS.acceptedTerms) === TERMS_VERSION;
}
