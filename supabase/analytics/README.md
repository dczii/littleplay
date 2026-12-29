# LittlePlay analytics pilot

The LittlePlay project accepts counters from apps configured with its publishable key.
Each device requires a fresh parent PIN opt-in. The Actions report groups explicit
channel presses under player.select_* for bundled choices and player.tune for
other choices. Automatic loads, playback and individual watch times are excluded.
Foreground timer minutes may include pauses. Review the [release checklist](../../docs/GOOGLE_PLAY_COMPLIANCE.md) before distribution. No production data is needed to build the dashboard.

## Local Metabase with sample data

From the repository root run `python3 supabase/analytics/local.py` with Docker Compose running. Open [Metabase](http://127.0.0.1:3000) and sign in using the three lines in `~/.config/littleplay-metabase/login.txt` (URL, email, password). The script creates **LittlePlay · Sample data** in the administrator's personal collection and checks all 14 questions. Running it again reuses the same dashboard. If you change the password, update the last line of the private login file before running the script again.

Only the web port is published, on loopback. The two local PostgreSQL databases use separate named volumes for Metabase metadata and synthetic counts. Keep the private `~/.config/littleplay-metabase/compose.env` file with your backups. It contains the database credentials and encryption keys. The sample fixture is dated the day before initialization. Increase the dashboard day range if the fixture falls outside the default 30 days.

To stop the local stack while retaining its data, run the following from the repository root. Run the Python script again to start it.

```sh
docker compose --env-file ~/.config/littleplay-metabase/compose.env -f supabase/analytics/compose.yaml stop
```

Keep this sandbox separate from live data. To build a second dashboard with a hosted reporting connection, follow the instructions below.

## Verify in isolation

1. Apply the [analytics](../migrations/20261217065809_analytics.sql), [snapshot](../migrations/20261217065834_space_snapshot.sql) and [small group](../migrations/20261221063333_include_small_analytics_groups.sql) migrations in order in a disposable Supabase project. Run the [local checks](../README.md#local-verification). Use the direct Postgres connection with a migration role for the two commands below. The verification transaction truncates only the two analytics tables and rolls back. Never run these fixtures in production.
2. Run the following from the repo root. The second command leaves synthetic data dated yesterday for Metabase. The fixed batch ID makes replay safe within receipt retention.

   ```sh
   psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/analytics/verify.sql
   psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/analytics/sample.sql
   ```
3. Verify that the cleanup job exists in `cron.job` and succeeds. Where pg_cron is unavailable, schedule `select analytics_private.cleanup()` daily under the migration owner. It keeps 90 UTC days of counts and 14 days of receipts.

## Build the dashboard

Use a private Metabase instance with a persistent application database separate from the Supabase data source. Disable public links and anonymous embedding. Create a restricted collection for the product team. A dedicated login inherits only the reporting group. Set its password securely with psql.

```sql
create role littleplay_metabase login in role littleplay_reporting;
alter role littleplay_metabase set default_transaction_read_only = on;
alter role littleplay_metabase set statement_timeout = '15s';
\password littleplay_metabase
```

Before connecting, inspect inherited PUBLIC grants and any security-definer functions. Check that the login cannot access backups, account data, billing or analytics_private. Fix unexpected privileges before use. Connect Metabase to Postgres over verified TLS with this login and restrict schema sync to `analytics_reports`. Never use the Supabase service key for Metabase.

Set `MB_URL` to the HTTPS instance root, `MB_DATABASE_ID` to the numeric reporting connection ID and `MB_COLLECTION_ID` to the restricted collection ID. Inject `MB_API_KEY` or a short-lived `MB_SESSION` via the environment. The creating identity needs native query access and collection write permission. Run `python3 supabase/analytics/dashboard.py` once. Each run creates a new dashboard and 14 saved questions. Tested with Metabase v0.66.1.1. Remove any partial copies before retrying.

- The default filter covers the last 30 complete UTC days. The latest seven days may still receive delayed uploads. All positive daily counts are included, even a single observation. Keep reports private because small groups can reveal individual choices.
- The fixture shows 57.7% default setup share, 37 additions, 75 clicks and 60% foreground utilization. Setup defaults are 15/30. If the defaults change, version the metric before comparing different releases. Settings edits include each saved step. Input is inferred from TV versus touch layout except for paired-phone requests.
- Content counts reflect committed additions to broad groups. User-supplied links are labeled other. Timer use includes buffering, pauses and settings overlays while the timer runs in the foreground. Incomplete observations are excluded from utilization. No video rankings or playback durations are collected.

## Exercise an opt-in test build

Deploy `analytics-ingest` to the isolated project with the checked-in function configuration. The public endpoint supports signed-out devices. Its server-only RPC uses the Supabase-provided service role. Set `ANALYTICS_INGEST_ENABLED=true` in other test projects. The deployed LittlePlay project defaults to enabled. Set `ANALYTICS_INGEST_ENABLED=false` to halt uploads. Configure a gateway rate limit before public rollout. The handler's 120 requests per minute per worker is a burst limit only. Public counts can be spoofed. Review IP, request and infrastructure log retention and never log bodies or auth headers.

Set `ANALYTICS_ENABLED=true`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in the test app environment and rebuild. Verify TV focus and touch interaction in Timer setup and Parent Settings. Choose **Usage sharing off**, then **Allow sharing** and enter the parent PIN. Confirm no pre-consent events appear. Exercise the steppers, save, add shows and continue watching. Background and resume, let a window expire, then repeat with a reset. Compare counts using the migration owner in staging. Allow at least 35 seconds in the foreground for a normal flush. Revoke while offline and restart. Confirm there are no further uploads.

The choice applies to this device independently of sign-in. A local PIN prevents casual changes after setup but does not verify an adult's identity. Any user with access to the sharing control can stop sharing. Verify parent consent, store declarations and the release policy before a production pilot. For rollback disable the server flag first. HTTP 410 clears the queue and choice on the next upload attempt. Set `ANALYTICS_ENABLED=false` to clear them on startup even when offline.

## Space reporting

Apply the [snapshot migration](../migrations/20261217065834_space_snapshot.sql) after the analytics migration. [The reporting query](space-report.sql) returns a single JSON object for the last 30 complete UTC days using only the four reporting views. Empty arrays mean no reportable activity. Do not substitute the sample database for production.

The private Space holds a saved snapshot. Refresh the report with the authorized Supabase connection and set the visualization's modelContent.report to that object. Keep credentials out of the widget. The daily refresh currently uses a device-only Codex schedule at 06:00 Asia/Manila. Check Scheduled on the Mac if the dates stop advancing. This reporting path is independent of Metabase and does not turn on ingestion.
