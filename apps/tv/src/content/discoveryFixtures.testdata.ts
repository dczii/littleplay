import { AllowlistRepository } from "../data/allowlistRepo";
import { createAllowlistMemorySql } from "../data/memoryAllowlistSql";
import type { DiscoverySnapshot } from "./discoveryCatalog";
export const NOW = Date.parse("2026-12-28T10:00:00Z");
export const ID = "abc123def45";
export const ID2 = "xyz123def45";
export const config = {url: "https://example.supabase.co/", key: "publishable-example"};
export const video = (id: string) => ({id, title: "Approved show", channelId: "UC" + "x".repeat(22), channelTitle: "Official channel",
  thumbnailUrl: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`, publishedAt: "2026-12-27T10:00:00Z", madeForKids: true as const, embeddable: true as const});
export const snapshot: DiscoverySnapshot = {version: "abcd1234-1234-4abc-8def-123456789aaa", fetched_at: "2026-12-28T09:00:00Z", popular: [video(ID)], new: [video(ID2), video(ID)]};
export const repo = () => new AllowlistRepository(createAllowlistMemorySql());
