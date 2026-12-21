import {adminHeaders, bearer, endpoint, env, HttpError, sameSecret} from "../_shared/http.ts";
import {productionTrack} from "../_shared/play.ts";
import {liveVersionCode} from "../_shared/release.ts";

// TVs compare their version code with app_release because Google Play in-app
// updates do not support Android TV. pg_cron calls this once a day (see the
// play_release_sync migration) so the row follows what Play offers.
Deno.serve(endpoint(async request => {
  if (!sameSecret(bearer(request), env("LITTLEPLAY_RELEASE_SYNC_SECRET"))) {
    throw new HttpError(401, "Authentication required.");
  }
  const versionCode = liveVersionCode(await productionTrack());
  // Before the first full rollout there is nothing to offer, so keep the row.
  if (versionCode === null) return {versionCode: null};
  // This can also lower the row, for example after a release is halted.
  const response = await fetch(env("SUPABASE_URL") + "/rest/v1/app_release?only_row=eq.true", {
    method: "PATCH", headers: {...adminHeaders(), Prefer: "return=minimal"},
    body: JSON.stringify({version_code: versionCode}),
  });
  if (!response.ok) throw new HttpError(503, "Release database unavailable.");
  return {versionCode};
}));
