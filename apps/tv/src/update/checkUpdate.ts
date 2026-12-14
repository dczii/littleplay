export type UpdateSource = "play" | "listing";

export type UpdateDeps = {
  isTv: boolean;
  installed: number | null;
  askPlay: () => Promise<boolean>;
  latest: () => Promise<number | null>;
};

/**
 * Where to get a newer version, or null when there is none to offer. Play knows
 * what this device can install, so its answer wins. TVs, and copies Play
 * cannot answer for, compare with the published version instead.
 */
export async function checkUpdate({ isTv, installed, askPlay, latest }: UpdateDeps): Promise<UpdateSource | null> {
  if (!isTv) {
    try {
      return (await askPlay()) ? "play" : null;
    } catch {
      // Fall through to the published version.
    }
  }
  try {
    const newest = await latest();
    return installed !== null && newest !== null && newest > installed ? "listing" : null;
  } catch {
    return null;
  }
}
