import { describe, expect, it, vi } from "vitest";
import type { AllowlistEntry } from "@littleplay/core";
import { expandAndPickNext } from "./expandAllowlist";
vi.mock("android-identity", () => ({ androidPackageName: () => "com.littleplay.tv", signingCertSha1Hex: () => "abc" }));
vi.mock("expo-constants", () => ({ default: { expoConfig: { extra: {} } } }));

const entry = (id: string): AllowlistEntry => ({
  id, kind: "Video", title: id, thumbnailUrl: null, embeddable: true,
  source: "ManualUrl", addedAtWallMs: 1, lastProbedWallMs: null,
});
const auth = { type: "apiKey" } as const;
describe("child-facing playback status verification", () => {
  it("skips unknown status, permits explicitly classified embeddable videos", async () => {
    const result = await expandAndPickNext([entry("unknown"), entry("kids"), entry("general")], null, auth, "key", {
      fetchImpl: async () => new Response(JSON.stringify({ items: [
        { id: "unknown", status: { privacyStatus: "public", embeddable: true } },
        { id: "kids", status: { privacyStatus: "public", embeddable: true, madeForKids: true } },
        { id: "general", status: { privacyStatus: "public", embeddable: true, madeForKids: false } },
      ] }), { status: 200 }),
    });
    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.definitiveSkipIds).toEqual(new Set(["unknown"]));
    expect(result.next?.videoId).toBe("kids");
  });
  it("requires current made-for-kids, public and embeddable status for dynamic catalog picks", async () => {
    const items = ["kids", "general", "unlisted", "unknownEmbed"].map(id => ({...entry(id), source: "Discovery" as const}));
    const result = await expandAndPickNext(items, null, auth, "key", {fetchImpl: async () => Response.json({items: [
      {id: "kids", status: {privacyStatus: "public", embeddable: true, madeForKids: true}},
      {id: "general", status: {privacyStatus: "public", embeddable: true, madeForKids: false}},
      {id: "unlisted", status: {privacyStatus: "unlisted", embeddable: true, madeForKids: true}},
      {id: "unknownEmbed", status: {privacyStatus: "public", madeForKids: true}},
    ]})});
    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.definitiveSkipIds).toEqual(new Set(["general", "unlisted", "unknownEmbed"]));
    expect(result.next?.videoId).toBe("kids");
  });
  it("does not fall back to unverified playback when the API is unavailable", async () => {
    const result = await expandAndPickNext([entry("kids")], null, auth, "key", {
      fetchImpl: async () => { throw new Error("offline"); },
    });
    expect(result).toMatchObject({ status: "error", error: { kind: "NetworkDown" } });
  });
});
