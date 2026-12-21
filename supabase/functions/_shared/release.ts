import {HttpError} from "./http.ts";

/** The parts of a Google Play track (edits.tracks.get) that the release sync reads. */
export type PlayTrack = {
  releases?: {status?: string; versionCodes?: string[]}[];
};

// Google Play's largest allowed version code.
const maxVersionCode = 2100000000;

/**
 * The newest version code Play offers every device on the track: the highest one
 * in a completed release. Staged, halted and draft releases are skipped, so TVs
 * are never sent to a version Play does not offer them yet.
 */
export function liveVersionCode(track: PlayTrack): number | null {
  let newest: number | null = null;
  for (const release of track.releases ?? []) {
    if (release.status !== "completed") continue;
    for (const code of release.versionCodes ?? []) {
      const value = Number(code);
      if (Number.isSafeInteger(value) && value > 0 && value <= maxVersionCode && (newest === null || value > newest)) {
        newest = value;
      }
    }
  }
  return newest;
}

function playFailure(status: number) {
  return status === 401 || status === 403
    ? new HttpError(502, "Google Play refused access to the app's releases. Check the service account's Play Console permissions.")
    : new HttpError(503, "Google Play releases are temporarily unavailable.");
}

/**
 * Reads the production track. Play only exposes tracks inside an edit, so this
 * opens one, reads it and deletes it. It never commits, so it cannot change a
 * release or disturb an edit another tool has open.
 */
export async function readProductionTrack(app: string, accessToken: string): Promise<PlayTrack> {
  const headers = {Authorization: "Bearer " + accessToken};
  const created = await fetch(app + "/edits", {
    method: "POST", headers: {...headers, "Content-Type": "application/json"}, body: "{}",
  });
  if (!created.ok) throw playFailure(created.status);
  const edit = app + "/edits/" + encodeURIComponent((await created.json()).id);
  try {
    const track = await fetch(edit + "/tracks/production", {headers});
    if (!track.ok) throw playFailure(track.status);
    return await track.json();
  } finally {
    // Play expires unused edits by itself, so a failed delete is harmless.
    await fetch(edit, {method: "DELETE", headers}).then(response => response.body?.cancel(), () => {});
  }
}
