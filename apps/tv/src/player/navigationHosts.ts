/** Main-frame navigation is limited to the local player document.
 * User-initiated web links are opened outside the native bridge WebView.
 * Kept as a reference for the native navigation policy.
 */
export const PLAYER_ASSET_URL = "https://com.littleplay.tv/assets/youtube_player.html";
export function isPlayerAssetUrl(url: string): boolean {
  return url === PLAYER_ASSET_URL;
}
