# Popular and New default YouTube catalog — three-phase plan

**Status:** Phase 1 backend source and automated tests implemented; live deployment, approved channel IDs and quota verification pending. Phases 2 and 3 remain planned.

## Goal and scope

Offer parents two default video discovery tabs, **Popular (10)** and **New (10)**, in LittlePlay's existing content selection flow. The same catalog must be available to free (including signed-out and expired-trial), trial and paid users on Android phones, tablets, Android TV, and the TV's paired-phone HTML page. No YouTube sign-in or subscription is required for catalog access. Playback still starts only through the existing intentional Continue watching flow and follows the configured watch/break timer.

- Popular: most-viewed eligible videos among approved-channel search results.
- New: most recent eligible uploads from approved channels.
- Cards display thumbnail, title, channel and selection state. Support multiple selections, removal, and saving using the existing flows. Switching tabs must not lose selections; selected videos remain visible even after leaving the daily catalog.
- Aim for 10 unique videos per tab. Show fewer if there are not enough verified videos, never pad with unapproved videos. Prefer 20 distinct choices when possible without misrepresenting ranking; a video may appear in both tabs if it legitimately meets both rankings, but can be selected only once.
- Keep the existing bundled shows as a separate fallback, rather than falsely labeling them as new or popular. Existing user selections and custom-content permissions remain intact.
- Feature applies to content discovery by parents; it is not a child-safe guarantee or a substitute for supervision.

## Phase 1 — Shared YouTube catalog and Supabase foundation

**Deliverable:** A validated shared catalog snapshot, refreshed once daily, with a public read-only interface and no client-side YouTube search quota cost.

1. Confirm an initial list of official, parent-appropriate YouTube channel IDs before enabling the feed. Review candidates with the project owner; don't use arbitrary search results or global Trending. Make the channel allowlist configurable on the backend.
2. Use YouTube Data API v3:
   - **Popular:** `search.list` per approved channel with `type=video`, `order=viewCount`, `safeSearch=strict`, `videoEmbeddable=true`, and a bounded candidate pool. Merge candidates using the raw `statistics.viewCount` returned by `videos.list`; label as popular among approved channels, not all of YouTube or LittlePlay's users.
   - **New:** resolve approved channels' uploads playlist via `channels.list`, then use `playlistItems.list` to get recent candidates. Sort by actual video `snippet.publishedAt` (not playlist insertion date). This avoids relying on search indexing for latest uploads.
   - Batch `videos.list` lookups (up to 50 IDs) to obtain `snippet,status,contentDetails,statistics` and video availability. Require public, embeddable, explicitly made-for-kids, non-age-restricted, non-live/upcoming videos from allowed channel IDs. Exclude globally blocked videos and handle viewer-region restrictions at playback. Unknown eligibility fails closed; parent review remains required.
   - Fetch enough candidates within a fixed quota budget to produce 10 eligible results per tab. Verify actual configured quota and server API access in a test environment; no per-user polling of YouTube discovery endpoints.
3. Create a Supabase migration for the catalog snapshot and a scheduled Edge Function refresh (once per 24 hours). Store the server YouTube key and scheduler authentication secret in Supabase secrets; do not reuse an Android-restricted key for server calls. No service key or YouTube key goes to the HTML browser.
4. Store an atomic versioned snapshot: `version`, `fetchedAt`, `popular[]`, `new[]`; each item contains video ID, title, channel ID/name, thumbnail URL, publish date and eligibility information needed for the display/selection. Restrict writes to the refresh job, expose only public catalog metadata to anon and authenticated clients via a read-only route/policy. No user profiles, selections, search terms or viewing history are required to fetch the catalog.
5. Retain the last validated snapshot during temporary network/quota failures; mark stale data, bound its lifetime and retry with backoff. Refresh or remove stored API metadata within YouTube's applicable 30-day limit. If no eligible fresh/stale snapshot is available, use the existing bundled fallback and explain the feed is unavailable. Do not fabricate rankings or silently replace selected videos.
6. Log refresh status, counts, errors and API usage server-side, without recording viewer identifiers or video viewing history. Validate cache behavior, access policies, duplicate IDs, invalid/missing metadata, quota failures and partial refreshes; test with mocked API responses then authorized live requests.

**Phase 1 exit criteria:** Both tabs return up to 10 validated items; shared snapshot reads work without sign-in; anonymous writes and non-scheduler refresh calls fail; a refresh failure does not overwrite the last good data; API keys remain server-side; approved channels and live quota are confirmed. No app UI release yet.

## Phase 2 — Native app integration and all-tier access

**Deliverable:** Popular/New tabs in the native setup and Parent Settings content picker on phone, tablet and Android TV, verified against the shared catalog.

1. Add a reusable catalog client/model with the same snapshot for all device layouts. Use the existing Supabase configuration (`apps/tv/src/subscriptions/config.ts`) independent of whether paid subscriptions are enabled. Extend the SQLite catalog cache in `apps/tv/src/data/allowlistRepo.ts` or use an equivalent versioned local cache. Avoid unnecessary network requests; display loading, retry, empty and stale states.
2. Update `apps/tv/src/ui/screens/ChooseContentScreen.tsx` to provide Popular and New tabs, retain existing built-in fallback/add-from-YouTube entry points, and expose selected items across tabs (including older picks no longer present). Use LittlePlay's existing theme, responsive grid and selection affordances; touch on phones/tablets, D-pad focus on TV. Update `CuratedPlaylistsScreen.tsx`, related setup/parent settings copy and tour where needed.
3. Unify catalog availability checks in `apps/tv/src/subscriptions/useParentFlow.tsx`, `apps/tv/src/app/session.ts`, `apps/tv/src/RootApp.tsx`, and `apps/tv/src/phone/linkHandler.ts`. Current checks can restrict enrolled families to an active free trial and discard their entries outside it; remove that dependency for the shared catalog and basic playback. Trial/paid routine access remains a separate concern. Do not enable unrestricted manual search/link imports for catalog-only users as a side effect.
4. Extend `apps/tv/src/subscriptions/catalog.ts` beyond the fixed preset IDs. Persist dynamic catalog picks with explicit trusted catalog provenance only after validating the entry against the catalog snapshot. Retain previously selected dynamic items when ranking changes; don't downgrade them to ManualUrl or trust client-submitted arbitrary IDs/metadata. Revalidate retained picks for removal/eligibility at playback and refresh displayed API metadata as needed. Preserve local selections, existing presets, hidden legacy entries, account backup handling and concurrent changes from the phone remote; deduplicate by video ID.
5. Reuse `apps/tv/src/player/expandAllowlist.ts` and the existing embedded player/timer. Verify catalog videos still pass a current eligibility check (including made-for-kids being true for these dynamic picks); skip removed/restricted videos and never autoplay new discoveries. Ensure updates do not interrupt an active watch/break cycle or reset timers.
6. Test legacy/signed-out, free/expired trial, active trial, active paid, expired paid and subscription-disabled modes. Test tab switching, selection persistence, save/remove, duplicate handling, offline/retry, old selections, playback validation, timers, Android Back and TV D-pad focus. Run `pnpm --filter tv typecheck`, `pnpm --filter tv lint` and `pnpm --filter tv test`; verify Android phone/tablet and TV emulator/physical device. Use internal builds only until HTML parity in Phase 3.

**Phase 2 exit criteria:** All native devices show both tabs from the same snapshot, users can add or remove validated videos and play only selected content without purchase, selections survive refresh/restart/tier changes, and tier/remote regression tests pass. No release that leaves the HTML page behind.

## Phase 3 — TV HTML paired-phone interface, parity and release

**Deliverable:** The same Popular/New catalog in the HTML page served by Android TV, fully integrated with the TV's saved selection; end-to-end verification and production rollout.

1. Update `apps/tv/modules/phone-link/android/src/main/assets/phone-link.html`. Currently its Choose shows button opens a catalog sheet and reads `/api/presets` only in catalog-only mode. Make discovery available to all tiers and legacy users, alongside existing custom search if permitted; add accessible Popular/New tabs, 10 cards per available list, thumbnail/channel/title, added state, loading/error/retry and fallback. Preserve existing local Wi-Fi pairing, remote controls, timer controls and navigation.
2. Extend `apps/tv/src/phone/linkHandler.ts` to return the same versioned catalog snapshot through `GET /api/presets` (or a compatible new route). Keep compatibility for existing bundled preset consumers. Use the existing bundled `PhoneLinkServer.kt` routing; if changed, limit accepted paths and methods. The HTML fetches via the TV's local authenticated/pairing-scoped endpoint, not YouTube or Supabase directly.
3. Extend `PUT /api/presets` or an equivalent validated add action to accept only a video ID from the TV's eligible shared snapshot. Validate and derive title/thumbnail/provenance on TV; reject forged IDs, stale unknown items and attempts to bypass custom-content restrictions. Reuse existing list/remove behavior (`/api/links`) to reflect actual TV allowlist state. Repeated add is idempotent. Return a clear stale/refresh response if the catalog changed between fetch and selection.
4. Use the TV's shared local repository as the source of truth. Match HTML's existing immediate Add/Remove behavior, synchronize the TV UI and paired browser, prevent duplicate additions across tabs or multiple phones, and avoid silent overwrites when native drafts and phone changes happen concurrently. Switching tabs and refreshes must preserve the added state. No browser access to YouTube or service credentials, no new login requirement or weakening of existing pairing security.
5. Verify paired devices on real TV/local Wi-Fi: responsive HTML on Android and iOS phone browsers, reconnect/interrupted request, unauthorized/forged add, duplicate requests, card rendering/XSS via text-safe DOM APIs, keyboard/assistive navigation, concurrent edits, subscription transitions, and parity between native/HTML snapshots and selections. Include existing timer, playback, phone-link, Wi-Fi and account regression tests; validate app declaration/terms/privacy copy before release if relevant.
6. Build the Android app including the updated native phone-link HTML asset. Increment app version according to the release process; use an Expo/EAS internal build and test on phone, tablet and actual Android TV. Apply Supabase schema and scheduled job before enabling the feature. Confirm real 24-hour refresh, no quota spike, public reads, and feature fallback. Roll out behind a reversible feature switch, with a return to the original bundled catalog if needed; retain parental selections. Ship publicly only after HTML/native parity is verified.

**Phase 3 exit criteria:** Free, trial and paid TV users can open the paired HTML page, choose from the same Popular and New lists, add/remove selections and see the results on the TV, without account/payment restrictions or exposed secrets. Native and HTML device matrix, refresh, security and playback tests pass; internal build verified before public rollout.

## API documentation

- [YouTube search.list](https://developers.google.com/youtube/v3/docs/search/list)
- [YouTube channels.list](https://developers.google.com/youtube/v3/docs/channels/list)
- [YouTube playlistItems.list](https://developers.google.com/youtube/v3/docs/playlistItems/list)
- [YouTube videos.list](https://developers.google.com/youtube/v3/docs/videos/list)
- [Video resource and status/statistics](https://developers.google.com/youtube/v3/docs/videos)
- [Quota calculator](https://developers.google.com/youtube/v3/determine_quota_cost)
- [YouTube API developer policies](https://developers.google.com/youtube/terms/developer-policies)

## Decisions before implementation

Approve the initial official channel allowlist, confirm the project has an appropriate server-side YouTube API key and quota, and confirm the production Supabase environment for the scheduled catalog refresh. The daily refresh and bundled fallback are defaults. Phase 1 source is implemented, but live API calls and infrastructure changes have not been performed. See [backend setup and verification](../supabase/README.md#popular-and-new-youtube-catalog-phase-1).
