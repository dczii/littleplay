# LittlePlay analytics implementation plan

**Implementation status** — The [pilot](../supabase/analytics/README.md) implements actions, timer choices, foreground windows and broad collection additions. It uses one private daily table and four reporting views. Reporting suppresses sparse cells. LittlePlay ingestion accepts opt-in counts. Built-in channel buttons use fixed action labels. Playback signals remain off.

**Stack** — Supabase Postgres and Edge Functions for ingestion, Metabase for internal reporting. Collection stays disabled until the release checks below pass. This plan targets the Expo app in `apps/tv`. No changes to the Kotlin app or timer engine are required.

## What we want to learn

| Question | Dashboard measure | Decision |
| --- | --- | --- |
| What do parents choose? | Successful additions by LittlePlay collection and source | Which collections to expand |
| What do viewers start watching? | Confirmed starts grouped by broad LittlePlay collection, subject to separate review | Whether selections translate into playback |
| What do people click? | Accepted actions by screen and input method | Which controls to simplify or promote |
| Which watch and break lengths do parents choose? | Distribution of saved minute pairs, split by setup and edits | Which defaults and presets to offer |
| How much of a watch window gets used? | Foreground timer minutes versus configured minutes per observed window | Whether presets fit actual use |

Count actions and saves. One family can contribute many observations. Do not present these as unique people, current household settings, conversion funnels or proof that a child watched the screen.

## 1. Set collection boundaries before implementation

- Resolve the current no-analytics requirement in [PRD](PRD.md) and [architecture](ARCHITECTURE.md) before rollout. Update [privacy disclosures](../PRIVACY.md), store declarations and the parent-facing explanation. Review children's privacy, applicable consent requirements and hosting logs before enabling any production data.
- Propose an optional parent choice after PIN creation and before the first timer save, also available behind the Parent Settings PIN. Default off, independent of sign-in, backup and subscription. Declining leaves all features available. Never backfill pre-consent activity. Turning it off stops collection and uploads, cancels outstanding work where possible and clears local analytics data. Explain that already aggregated counts cannot be isolated by family.
- Keep the first release to LittlePlay actions, saved settings and timer behavior. Gate playback measurement separately. Review [YouTube developer policies, especially III.E](https://developers.google.com/youtube/terms/developer-policies) before using player signals or API data for any analytics. Document the approved signals and purposes. If unresolved, leave playback reporting disabled and label collection charts **Selections**.
- Exclude individual video rankings, viewing histories, YouTube IDs and metadata, links, search terms, PIN inputs, OAuth data, account or device identifiers, raw errors, exact event timestamps and free text. Do not hash identifiers as a workaround. Keep analytics independent of backups and billing. Review IP and request retention at the gateway separately from database storage.

## 2. Define the client contract

Add a typed collector under `apps/tv/src/analytics/` with a closed union of the following counters. Accumulate locally by UTC day and allowed dimensions. Count each accepted action once at its owning handler. Never instrument general key events, render cycles, focus changes or timer ticks.

| Counter | Allowed dimensions | Count when |
| --- | --- | --- |
| `timer_saved` | stage (setup/edit), watch_min, rest_min, default_pair | Initial setup succeeds or an edit changes the saved pair |
| `action` | screen, action, input (remote/touch/phone_link/unknown) | An enabled control is activated, even if its operation later fails |
| `content_added` | source (built_in/manual/import), collection | The selected item is newly committed to the allowlist |
| `window_started` | watch_min, rest_min | Continue succeeds and starts a new timer window |
| `window_summary` | watch_min, outcome (expired/ended_early/incomplete) | A window closes or an interrupted observation is reconciled. Sum foreground seconds alongside count |
| `playback_started` (gated) | collection, trigger (selection/automatic/resume) | First confirmed playing state for a loaded item, once per load |

**Integration points**

- [session.ts](../apps/tv/src/app/session.ts) owns successful `completeSetup`, `changePolicy` and `confirmWatching`. Cover both policy save branches and paired-phone edits. Exclude validation failures, unchanged edits, backup restores and automatic schedule changes. Validate whole minutes using [core policy](../packages/core/src/timer/policy.ts) bounds, watch 1–60 and rest 1–180. Compare setup against the [shipped defaults](../apps/tv/src/ui/screens/TimerSetupScreen.tsx) of 15/30. Keep the default pair in one shared constant.
- Start with timer increase/decrease/save, content add/remove, ready continue and player next/previous/exit where available. Map screen/action pairs explicitly. Count a held button once per gesture. Keep a save click separate from a successful save. Record paired-phone actions at the receiving app only.
- [Preset IDs](../apps/tv/src/content/presetPlaylists.ts) currently contain YouTube IDs. Introduce a small editorial taxonomy independent of those IDs, shared by [ChooseContentScreen](../apps/tv/src/ui/screens/ChooseContentScreen.tsx) and [phone link](../apps/tv/src/phone/linkHandler.ts). Use broad groups spanning multiple items, with `other` for unclassified or custom content. Never infer categories from private titles or send per-item aliases.
- Snapshot the effective policy at window start. Sum monotonic foreground intervals in the Playing timer phase, capped at the original deadline. Close intervals on background, rest or exit. Reconcile once on resume. A background transition alone is not an early exit. Mark lost observations incomplete after process death and exclude them from utilization. Never change timer enforcement to gather data.
- For approved playback measurement, use [PlayerSession](../apps/tv/src/player/PlayerSession.ts) and [usePlaybackController](../apps/tv/src/player/usePlaybackController.ts). Ignore stale generations, load requests, buffering, errors and repeated play after pause. An automatic advance is not a click. Never use saved resume position as elapsed time. If actual playback seconds are separately approved, sum only foreground intervals of confirmed playback, closing on pause, buffering, item change, error, background or end.

## 3. Build the Supabase pipeline

1. Create a migration under `supabase/migrations/` with private daily tables for settings, actions, selections and windows, keyed by day and the dimensions above. Use integer counters, bounded values and a separate expiring batch receipt table. Keep gated metrics out of the initial schema.
2. Add `supabase/functions/analytics-ingest/`. Support signed-out installs without attaching a parent session. Accept only versioned batches of counters. Reject unknown properties, invalid combinations, future dates, oversized counts and payloads over 32 KiB. Limit to 100 rows per request. Apply gateway rate limits and monitor anomalous volumes. A public client cannot prove that its counts are genuine.
3. Give only the backend write access. In one transaction insert a random per-batch receipt and increment counters via upserts only for a new receipt. A duplicate returns success. Revoke direct mobile reads and writes and restrict execution of the ingestion routine. Never log payloads or credentials.
4. In SQLite freeze pending counters into an immutable batch with a fresh random UUID. Flush asynchronously after a window or on the next foreground opportunity. Retry timeouts, 429 and server errors with bounded exponential backoff and jitter using the same ID. Drop permanent validation failures. Cap the queue at 256 KiB and seven days. Keep receipts for 14 days and daily totals for 90 days initially. Schedule and verify cleanup. Analytics failures must never delay playback or saves.
5. Ship client and server disable switches. Reject disabled ingestion and discard pending batches when disabled. Keep test traffic in an isolated Supabase project.

## 4. Configure Metabase

Start with a private [Metabase Open Source](https://www.metabase.com/start/oss) deployment, a persistent application database separate from LittlePlay data, and a [PostgreSQL connection](https://www.metabase.com/docs/latest/databases/connections/postgresql) over TLS. Give a dedicated reporting role read access only to curated reporting views. Verify effective grants including inherited public privileges. Keep raw tables, receipts, backups, auth and purchases inaccessible. Disable public sharing and restrict dashboard access to the product team.

Build one dashboard with a UTC date filter defaulting to the last 30 complete days. Display the last refresh time and mark the most recent seven days provisional for offline uploads. Group sparse categories into Other before exposing results. Start with a minimum of ten observations per displayed group, which does not guarantee ten distinct households.

| Tab | Cards and calculations |
| --- | --- |
| Settings | Watch and break histograms, most common pairs, weighted median minutes, default setup share = default setup saves / all setup saves. Filter setup and edits separately |
| Clicks | Action counts by screen, input breakdown and daily trends. Show clicks and successful changes side by side |
| Content | Additions by source and editorial collection. Only after approval, add a separate confirmed starts chart split by trigger |
| Timer use | Starts by effective pair, outcome counts, incomplete observations and utilization = sum of foreground seconds / sum of configured seconds for the same complete observations |

Return no data for zero denominators. Compute ratios from summed counts, never from averages of daily percentages. Show gated charts as unavailable until approved. Save view SQL in migrations and document dashboard setup and ownership in `supabase/README.md`.

## 5. Delivery and release checks

| Milestone | Exit criteria |
| --- | --- |
| A. Contract and synthetic dashboard | Agree on consent, definitions and taxonomy. Seed staging with synthetic counts. Confirm charts and restricted database access before collecting anything |
| B. Ingestion and queue | Replay a batch twice and simulate concurrent retries. Totals increment once. Invalid data and unauthorized reads fail. Verify cleanup, offline limits and kill switches |
| C. Settings, clicks and selections | Test TV, touch and phone link. One activation counts once. Rejected saves produce no save counter. Declining or revoking consent produces no further uploads, including after restart |
| D. Timer use | Test expiry, background, resume, restart and policy changes. A 15-minute window with 9 foreground minutes shows 60% utilization. An incomplete window does not change that figure |
| E. Pilot | Complete the disclosure and policy reviews. Use consenting adult testers first. Compare scripted actions to database totals and dashboard results. Monitor failures and roll back by disabling collection and ingestion |
| F. Playback follow-up | Only after separate clearance, test selection, automatic advance, pause/resume, player failures and stale callbacks. Confirm starts never appear as selections |

Run `pnpm test` and the [Supabase local verification commands](../supabase/README.md#local-verification) with new collector, SQL and endpoint tests during implementation. For dashboard acceptance, seed 30 default setups, 20 custom setups and 15 edits. Expect a 60% default setup share even after retries. Verify small groups are suppressed and no raw identifiers appear in captured requests or Metabase.
