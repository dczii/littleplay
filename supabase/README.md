# Little Play subscription backend

The app rollout defaults to off. The migration and functions in this directory are deployment sources. Use an isolated test project for sign-in and Play license testers before enabling a build.

## Local verification

With the Supabase CLI, Docker and Deno installed, configure the Google variables below and run these from the repository root.

```sh
supabase start
supabase migration up --local
supabase test db
deno test --no-config supabase/tests
deno check --no-config supabase/functions/*/index.ts
```

## Google sign-in and project secrets

1. Configure Google in Supabase Authentication → Providers. Use the web OAuth client and its secret; add the TV client ID to the list of authorized token audiences. Register the Android application's signing certificate and package `com.littleplay.tv` for native sign-in. The account picker requests an ID token for the web client audience. Register the Supabase callback URL on the Google web client.
2. For local Auth, set `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` (comma-separated audiences, web client first) and `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` before starting Supabase. Local and hosted projects have separate Auth configurations.
3. Set these Edge Function secrets in the test project. For local functions, use a private env file with `supabase functions serve --env-file <file>`. Keep server credentials out of the Expo app's environment.

| Edge secret | Value |
| --- | --- |
| `LITTLEPLAY_GOOGLE_TV_CLIENT_ID`, `LITTLEPLAY_GOOGLE_TV_CLIENT_SECRET` | The Google OAuth client for TVs and Limited Input devices used for parent sign-in. |
| `LITTLEPLAY_PLAY_SERVICE_ACCOUNT_JSON` | Google service account JSON with Android Publisher API enabled and Play Console permissions to verify and acknowledge purchases for Little Play and to view its releases. |
| `LITTLEPLAY_PUBSUB_AUDIENCE` | The exact audience configured on the authenticated Pub/Sub push subscription, typically the full HTTPS URL of `play-notifications`. |
| `LITTLEPLAY_PUBSUB_EMAIL` | The Google service account email selected as the push authentication identity. |
| `LITTLEPLAY_RELEASE_SYNC_SECRET` | A random secret that the daily job sends to `play-release-sync`. Store the same value in Vault as described in [Update prompt](#update-prompt). |

Supabase provides `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to the function runtime. Configure credentials through the project dashboard or CLI secret store. Use secret values only in the designated project.

## Connecting the test deployment

- Apply the SQL migration and deploy the four functions with their checked-in `config.toml` settings. App endpoints validate the signed-in user with Supabase Auth. The TV sign-in endpoint issues temporary pairing handles, and the notification endpoint authenticates Google Pub/Sub independently.
- In Play Console create subscription `littleplay_plus` with base plans `weekly-prepaid`, `quarterly` and `annual`. The app supplies the parent's opaque Supabase user UUID as the Play obfuscated account ID.
- Configure Play real-time developer notifications for `com.littleplay.tv`. Grant Google Play publisher access to the topic. Configure an authenticated push subscription targeting `https://<project-ref>.supabase.co/functions/v1/play-notifications`. Grant the Pub/Sub service agent permission to mint the push identity's token. Deliver a Play test notification, then verify purchase, expiry, refund and restore with license testers.
- Use `web/delete-account.html` for the Play Console web account deletion URL. Set its public project URL and publishable key meta tags, host the file on HTTPS, and add its exact URL to the Supabase Auth redirect allowlist. It uses a Google account picker and PKCE, then asks the signed-in parent to explicitly confirm deletion.
- Account deletion removes the Supabase parent and linked purchase records. A one-way fingerprint of the Google subject and original trial dates are retained to enforce one trial per Google account. Device settings remain on the device. Google Play manages cancellation and continuing charges separately.

## App API

| Operation | Contract |
| --- | --- |
| `rpc/get_access` | Authenticated. Returns `{trialEndsAt, paidUntil, plan, autoRenews, serverTime}`. Dates use ISO timestamps. The trial end remains available after expiry. The paid plan and expiry are null without an active entitlement. |
| `rpc/start_trial` | Authenticated. Starts seven days using database time, returns the same access shape. Repeat calls keep the original end date. |
| `tv-auth` | POST `{"action":"start"}` for the verification URL, user code, handle, polling interval and expiry (seconds). POST `{"action":"poll","handle":"…"}` at the given interval until `idToken` is returned. A pending response may specify a longer interval. |
| `verify-purchase` | POST a Play `purchaseToken` with a Supabase session. Returns `{pending: boolean}`. Confirm access with `get_access` after verification. |
| `delete-account` | POST with the parent's authenticated session following explicit confirmation. Returns `{deleted:true}`. |

[Google device authorization](https://developers.google.com/identity/protocols/oauth2/limited-input-device) · [Supabase Google sign-in](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) · [Google Play billing backend](https://developer.android.com/google/play/billing/backend) · [Authenticated Pub/Sub push](https://cloud.google.com/pubsub/docs/authenticate-push-subscriptions)

## Update prompt

Phones and tablets ask Google Play for updates, so they need no setup. Google
does not support in-app updates on Android TV, so TVs compare their version code
with `public.app_release`.

Every day at 02:23 UTC, pg_cron calls `play-release-sync`. It reads the
production track from Google Play and sets `app_release` to the highest version
code in a completed release. Staged rollouts, halted releases and testing
tracks are ignored. TVs are prompted only once Play offers the version to every
device. If a release is halted, the row goes back to the previous version.

One-time setup:

1. In Play Console → Users and permissions, give the service account in
   `LITTLEPLAY_PLAY_SERVICE_ACCOUNT_JSON` access to view this app's releases.
   The function reports "Google Play refused access" until Play allows it.
2. Generate a random secret, for example with `openssl rand -hex 32`, and set it
   as the Edge secret `LITTLEPLAY_RELEASE_SYNC_SECRET`.
3. Store the project URL and the same secret in Vault from the SQL editor:

   ```sql
   select vault.create_secret('https://<project-ref>.supabase.co', 'littleplay_project_url');
   select vault.create_secret('<the same secret>', 'littleplay_release_sync_secret');
   ```

4. Deploy the function and apply the migration that schedules it:

   ```sh
   supabase functions deploy play-release-sync
   supabase db push
   ```

A TV can take up to a day to see a new release. To sync immediately, for
example after promoting a release, call the function:

```sh
curl -X POST https://<project-ref>.supabase.co/functions/v1/play-release-sync \
  -H "Authorization: Bearer $LITTLEPLAY_RELEASE_SYNC_SECRET"
```

It returns `{"versionCode": 31}` with the value it stored. It returns `null` if
no release is complete yet, and then leaves the row unchanged. Past runs are in
`cron.job_run_details`, and their responses are in `net._http_response`.
A manual `update public.app_release` is overwritten by the next run.

## Popular and New YouTube catalog (Phase 1)

See [the three-phase plan](../docs/POPULAR_NEW_CATALOG_PLAN.md). The shared catalog is independent of subscription/account state. The native picker (Phase 2) and the paired-phone page (Phase 3) both read it through the TV or device cache; the phone page never contacts Supabase itself. The existing LittlePlay production project has the catalog schema, refresh function and credentials configured; first live refresh succeeded with 10 Popular and 10 New, and anonymous REST reads are verified.

**Existing LittlePlay deployment (2026-12-28):** the schema and function are deployed and the owner approved Ms Rachel, PBS KIDS, Sesame Street, and Super Simple Play with Caitie. The first refresh was successful on December 28 at 09:46 UTC (17:46 PHT), returning 10 items per tab in 17 YouTube API requests. For future activation or rotation, after creating a new Google Cloud key restricted to YouTube Data API v3, run `bash scripts/activate-youtube-catalog.sh` from the repository root in an authenticated Supabase CLI terminal, or use the Supabase Edge Function Secrets and Vault dashboards. The script checks the exact project target, prompts privately for the key, creates a matching scheduler secret and configures Vault, then requests the first refresh. It never runs `db push`, and does not reuse the Android key. Do not share credentials or verbose SQL logs.

### Configuration (test project first)

1. Review official kids' channel IDs with the project owner. Set `LITTLEPLAY_CATALOG_CHANNEL_IDS` to a comma-separated list of 1–8 approved `UC…` IDs. No channels are implicitly trusted; an empty or invalid list stops refresh. Check that each approved channel has a public uploads playlist and enough eligible content.
2. In Google Cloud enable YouTube Data API v3 for a dedicated server credential, restricted to that API. Set `LITTLEPLAY_CATALOG_YOUTUBE_API_KEY` as a Supabase Edge secret; do not reuse the Android-restricted key. Check the project's actual search and overall quota allocations. The daily job uses at most eight `search.list` calls, eight `playlistItems.list` calls, one `channels.list` call and 16 `videos.list` calls per attempt. No per-user YouTube discovery calls occur.
3. Generate a random scheduler secret and set `LITTLEPLAY_CATALOG_REFRESH_SECRET` in Edge secrets. In Vault, reuse the existing `littleplay_project_url` (create it only if absent), and create `littleplay_catalog_refresh_secret` with the same scheduler secret. Never commit values or expose them to clients.
4. Deploy only to the intended project after reviewing pending migrations (including unrelated changes):

   ```sh
   supabase functions deploy youtube-catalog-refresh
   supabase db push
   ```

   The checked-in config disables gateway JWT verification for this function because it authenticates the dedicated scheduler bearer secret in its handler. An anonymous or signed-in user cannot invoke a refresh or execute the service-only database RPCs.
5. Trigger a first refresh using the dedicated secret from a secure environment:

   ```sh
   curl -X POST https://<project-ref>.supabase.co/functions/v1/youtube-catalog-refresh \
     -H "Authorization: Bearer $LITTLEPLAY_CATALOG_REFRESH_SECRET"
   ```

   Expect `{status: "refreshed", popular: 10, new: 10, requests: ...}` when sufficient eligible candidates exist. Fewer (even zero) is valid after a complete successful upstream lookup. `not_due` means the quota lease is still active. Check the actual channel list and quality of the returned videos before enabling a client. Do not widen the allowlist or bypass filters to fill slots.

### Public snapshot contract

`GET /rest/v1/youtube_catalog?select=version,fetched_at,popular,new&only_row=eq.true` using the project's **publishable** API key (and optional authenticated user token). The anon and authenticated roles can read the same snapshot. PostgREST returns an array with zero or one row; if your project's Data API exposure settings are restricted, explicitly expose `youtube_catalog` without granting writes. Each list contains at most ten entries `{id,title,channelId,channelTitle,thumbnailUrl,publishedAt,madeForKids:true,embeddable:true}`. The version is an opaque UUID that changes atomically with both lists. Treat `fetched_at` older than 24 hours as stale; after seven days RLS returns no row. Render bundled fallback in future clients; don't label fallback videos as popular/new. A selected video's current playback eligibility must still be checked in the app.

The scheduled job ticks hourly at minute 17 UTC. It only calls the function when due; the service-only lease makes refreshes no more frequent than every 24 hours after success, with a four-hour backoff after failure, and prevents overlapping quota use. A full successful refresh atomically replaces both lists. Failed/malformed upstream responses leave the previous snapshot unchanged. The separate cleanup job deletes expired snapshots daily at 03:25 UTC. The server never stores viewer or account data, raw YouTube error bodies, or credentials in the catalog or refresh logs. Inspect `cron.job_run_details`, `net._http_response` (avoid displaying queued auth headers), and Edge Function logs for sanitized failure codes and successful request counts.

For approval changes needing immediate replacement, an authorized database administrator can delete the current snapshot and reset `next_attempt_at` **only after** updating the allowlist and ensuring no active refresh lease; then trigger the first refresh again. This avoids continuing to offer removed channels during stale fallback. Normal refreshes cannot bypass backoff.

### Turning the catalog off

For a new build, set `DISCOVERY_CATALOG_ENABLED=false` in the Expo environment. The pickers then offer only the bundled shows.

For apps already installed, an authorized database administrator can stop the refresh and remove the snapshot:

```sql
select cron.unschedule('littleplay-youtube-catalog-refresh');
delete from public.youtube_catalog;
```

Each device drops its saved catalog the next time a picker or the phone page checks, at most one hour after its last check while online. Videos a parent already selected stay selected. To turn it back on, schedule the refresh job again with the command in the catalog migration. If the last refresh was under 24 hours ago, also reset `next_attempt_at`, or wait for it to pass.

### Verification

Run `deno test --no-config supabase/tests/youtube_catalog_test.ts` and `supabase test db` against a local or isolated test environment. Tests cover filters, ranking, batching, auth, snapshots, time bounds and write restrictions. Live quota, scheduler and actual anonymous REST reads require configured test-project credentials. Do not deploy to production solely to run these checks.

## Optional settings backup in basic builds

Keep SUBSCRIPTIONS_ENABLED=false. Configure Google Auth as above. Deploy tv-auth
and delete-account with their existing config and the two Google TV secrets.
Set SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and GOOGLE_PARENT_WEB_CLIENT_ID in
the Expo build and rebuild Android. No billing credentials are needed for backup.

For a new project use the repository migrations in order. If using the standalone
dashboard SQL for backup only, it already creates the TV pairing objects from
the subscriptions migration and the timer table. Do not replay the migrations
over that installation without reconciling the shared objects first.

Open Parent Settings and scan the local QR code. Start Google sign-in on the
phone and verify the matching TV code. Initial login preserves existing account
settings. If the account and device differ, choose which times and which show
list to keep. After that, a change on either side reaches the other, and
conflicting edits ask again. Failed saves retry when the app or settings reopen.

Synced: watch and break times, and the selected show list. Device-only: PIN,
YouTube tokens, phone-link token, countdown state, playback position, volume.

On a standalone dashboard install, also run
`migrations/20261214000000_settings_backup.sql`. It only adds columns and can be
run more than once.

## Analytics

See the [opt-in analytics pilot](analytics/README.md) for setup, verification and rollback.
