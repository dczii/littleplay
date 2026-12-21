import { describe, expect, it } from "vitest";
import { isPlayerAssetUrl, PLAYER_ASSET_URL } from "./navigationHosts";

describe("trusted player document", () => {
  it("accepts only the local asset as the bridge document", () => {
    expect(isPlayerAssetUrl(PLAYER_ASSET_URL)).toBe(true);
    expect(isPlayerAssetUrl("https://www.youtube.com")).toBe(false);
    expect(isPlayerAssetUrl(PLAYER_ASSET_URL + "?other=1")).toBe(false);
    expect(isPlayerAssetUrl("https://appassets.androidplatform.net.evil.example/assets/youtube_player.html")).toBe(false);
  });
});
