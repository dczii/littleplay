# LittlePlay subscription implementation plan

**Rollout is disabled.** Supabase is the selected backend for parent accounts, trials and subscription access. Google Play handles checkout. The proposed prices assume a Philippine launch.

## Offer and access

| Offer | Parent pays | What happens at the end |
| --- | --- | --- |
| 7-day trial | Free, once per parent Google account. Starts when the parent selects **Start 7-day trial**. | Returns to basic access unless the parent buys a plan. No payment method or automatic charge. |
| 7-day pass | ₱32 once | Expires after seven days. The parent can buy another pass. |
| 3 months | ₱250 every three months | Renews through Google Play until canceled. |
| 1 year | ₱750 each year | Renews through Google Play until canceled. |

For families enrolled in the new experience, basic access includes the built-in shows and one watch/break timer. The trial adds a preview of **weekly routines** so a parent can set different watch and break lengths for school days and weekends. All paid durations unlock the same routines. Expiry restores the basic timer for the next cycle and retains the saved routine for renewal. The current watch or break finishes under the policy that started it.

**Update, 2026-12-28:** the catalog for every tier now also includes the shared Popular and New lists, on the app and the paired phone. Where this plan says "built-in shows" or "built-in catalog", read it as the bundled shows plus those lists. The limits on search, links and imports still apply. See [the catalog plan](POPULAR_NEW_CATALOG_PLAN.md).

During the trial, parents can select and remove built-in shows. YouTube search, manual links, channel lookup and connected-library imports are unavailable on both the app and the paired phone. Treat subscriber-only YouTube discovery as a separate launch decision. For the first release, the proposed paid benefit is scheduling, with the same built-in catalog for all enrolled families. If YouTube approves paid API access in writing, custom discovery and imports can be added to the paid plans. Embedded playback stays free. [YouTube developer policies, sections III.F and III.G](https://developers.google.com/youtube/terms/developer-policies)

## Views and navigation

| View | Change | What the parent sees or does |
| --- | --- | --- |
| Parent sign-in | New, first step for enrolled families | **Continue with Google**. TV shows a QR code for the Google verification URL plus the short code. On Android phones and tablets, use the Google account picker. Show waiting, retry and expired-code states. YouTube library consent is a separate action. |
| Parent PIN | New setup and unlock views using the existing core PIN logic | Create and confirm a PIN on first setup. Unlock Parent Settings and purchases with it. Return to the originating screen on Back. Allow the verified parent to recover access. |
| Trial details | New, once for eligible accounts | Show the available features, built-in catalog restriction and what happens on day eight. **Start 7-day trial** starts the clock. **Use basic** continues into setup. Returning accounts resume their existing status. |
| Set timers and Choose shows | Adapt the existing views | Set the basic watch/break lengths, then pick at least one built-in show. Replace the setup QR’s “add YouTube links” invitation with a catalog selection action. Save leads to **Ready**. |
| Parent Settings → Weekly routines | New editor | Trial and paid families can set weekday and weekend durations. Use the device’s local day at the start of a watch cycle. Show the basic timer as the fallback. |
| Parent Settings → Account & plan | New view, linked from both TV and touch layouts | Show the signed-in account, trial end date, pass expiry or renewal date. Offer **Choose a plan**, **Restore purchases**, **Manage subscription** for recurring plans, sign-out and account deletion. On day eight, show **Trial ended · Basic** here. |
| Choose a plan | New, parent-only | Show the three durations, total localized price and renewal terms. Selecting one opens Google Play’s checkout. Show pending, canceled, verified and retry states in this view. Success returns to **Account & plan**. |
| Paired phone remote | Adapt the existing local web page | Keep timer and remote controls. Add a built-in picker for enrolled families. The TV supplies the available actions and validates every selection. Account setup and purchases belong in the Android app. |

### Family flows

| Entry point | Path |
| --- | --- |
| **Production today** | Existing setup → Ready → Continue watching → Playing → Rest → Ready. Existing Parent Settings and phone-link actions remain available. |
| **New family after rollout** | Google sign-in → create PIN → start trial or use basic → set timers → choose shows → Ready. Playback starts only when someone selects **Continue watching**. |
| **Parent upgrades during or after the trial** | Parent Settings → unlock PIN → Account & plan → Choose a plan → Google Play → verified access. Back or a canceled checkout returns to plan selection. |
| **Trial or pass expires** | The child finishes the current cycle. The next cycle uses the basic timer. Parent Settings shows the end date, saved routines and purchase options. |
| **Returning parent or replacement TV** | Google sign-in → load account status → set a local PIN if needed → resume device setup or Ready. Restore verified paid access. Timers and show selections stay local to each device. |
| **Existing installation during rollout** | Keep the current experience until the parent opts in from Settings. Explain the catalog restriction before enrollment. Keep saved custom entries on disk and apply the enrolled catalog filter to future selections. Preserve timer deadlines and playback positions. |

## Supabase backend

| Component | Responsibility |
| --- | --- |
| Supabase Auth | Enable the Google provider and configure the expected Google token audiences for the TV and Android sign-in flows. Exchange the Google ID token for a Supabase session with `signInWithIdToken`. Use the Supabase user ID as the parent account key across devices and keep the session in secure storage. [Google provider setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) · [ID token sign-in](https://supabase.com/docs/reference/javascript/auth-signinwithidtoken) |
| Supabase Postgres | Store one trial per parent and verified Google Play purchase records. Starting a trial inserts a row using database time and a unique parent ID. A retry returns the original expiry. Keep purchase tokens in a private table and expose only the signed-in parent’s plan, status and expiry. Use row-level security for client-readable records and reserve writes to trial dates and paid access for server code. [Row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security) |
| Supabase Edge Functions | Handle TV sign-in, purchase verification, restore and account deletion. Trial starts use an authenticated Postgres function. A separate function receives Google Play notifications through authenticated Pub/Sub push, verifies Google’s signature, audience and expected service account, then reads the current subscription from Play. Both paths use the same purchase update logic. Store Google Play credentials in function secrets. [Edge Function authentication](https://supabase.com/docs/guides/functions/auth) · [Pub/Sub push authentication](https://docs.cloud.google.com/pubsub/docs/authenticate-push-subscriptions) · [Function secrets](https://supabase.com/docs/guides/functions/secrets) |

The app contacts Supabase at sign-in, when a parent starts a trial or manages a purchase, and when access needs refreshing. The PIN, timer settings, show selections and playback positions stay on each device. Use the local Supabase stack for development and a separate test project for Google sign-in and Play integration. The disabled production build skips Supabase client initialization.

## Local configuration

`apps/tv/.env.example` defaults to `SUBSCRIPTIONS_ENABLED=false`. Missing or
unrecognized values also leave the feature off. Use the exact value `true`
in an internal build, with `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and
`GOOGLE_PARENT_WEB_CLIENT_ID`. Regenerate the Android configuration and
rebuild after changing the switch because it controls native dependencies.

The Supabase migration, Edge Functions, and account deletion page are in
[`supabase/`](../supabase/README.md). Configure and verify Google sign-in,
Google Play price plans and Pub/Sub with license testers before public
enablement. Use the publishable key in the app. Store server credentials
with the Supabase functions.

## Build order

1. **Introduce a default-off rollout switch.** Add a boolean in Expo configuration, defaulting to false in every build. When false, keep the current route tree, phone-link handlers and permissions. Skip account setup, trial creation, entitlement requests and billing initialization entirely. Start internal testing with a separate enabled build and Google Play license testers. Production enablement is a separate release decision.
2. **Wire identity, PIN and trial state.** Connect TV device-code sign-in and the Android account picker to Supabase Auth. Verify that both flows resolve the same Google account to the same Supabase user ID. Connect the core PIN verifier and persisted lockout to Parent Settings. Call the trial-start function only when the parent selects **Start 7-day trial**. The existing YouTube OAuth token serves library access only. [Google TV sign-in](https://developers.google.com/identity/gsi/web/guides/devices) · [Android Google sign-in](https://developer.android.com/identity/sign-in/credential-manager-siwg)
3. **Apply one access policy across devices.** Derive allowed actions from rollout status, account state and verified expiry. In catalog-only mode, validate show IDs and types against the bundled presets, including saved rows created by older versions. Apply that list to setup, the Ready count, playback channels, saved cursor and phone list/tune operations. Reject phone `find`, arbitrary `add` and `library` operations before contacting YouTube or writing to SQLite. Give the phone picker an explicit preset-selection operation. Recheck access on resume, on expiry and before applying pending changes.
4. **Deliver the paid feature and billing.** Build weekly routines on top of the existing timer policy. Configure one Play subscription with weekly prepaid, quarterly recurring and annual recurring base plans. Use Play’s product details for displayed prices and its native checkout. Bind the purchase to the signed-in parent using an opaque account identifier. The purchase verification function checks the token with `purchases.subscriptionsv2.get`, records it against one parent in Postgres, and acknowledges confirmed purchases that require acknowledgement. Re-read Play state on developer notifications and restore. Handle duplicate notifications, cancellations, prepaid top-ups, grace periods, holds and revocations. A pending purchase grants access only after confirmation. [Play base plans](https://support.google.com/googleplay/android-developer/answer/140504?hl=en) · [Subscription lifecycle](https://developer.android.com/google/play/billing/lifecycle/subscriptions)
5. **Test migration and prepare release.** Before collecting accounts, update the local-only privacy policy, Play listing and Data safety answers, and provide in-app and web account-deletion paths. Keep Play billing management available to existing subscribers if new enrollment or sales are later paused. Test offline or interrupted sign-in, interrupted checkout and backend outages. Keep previously verified access through its known expiry and allow basic use afterward. [Play account deletion guidance](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en)

## Code entry points

| Work | Existing entry points |
| --- | --- |
| Rollout and parent navigation | [Expo config](../apps/tv/app.config.js), [root navigation](../apps/tv/src/RootApp.tsx), [app session](../apps/tv/src/app/session.ts), [Parent Settings](../apps/tv/src/ui/screens/ParentSettingsScreen.tsx), [PIN gate](../packages/core/src/pin/gate.ts) |
| Onboarding, access and playback | [timer setup](../apps/tv/src/ui/screens/TimerSetupScreen.tsx), [show picker](../apps/tv/src/ui/screens/ChooseContentScreen.tsx), [built-in catalog](../apps/tv/src/content/presetPlaylists.ts), [allowlist storage](../apps/tv/src/data/allowlistRepo.ts), [playback controller](../apps/tv/src/player/usePlaybackController.ts) |
| Paired phone | [request handler](../apps/tv/src/phone/linkHandler.ts), [native route mapping](../apps/tv/modules/phone-link/android/src/main/java/expo/modules/phonelink/PhoneLinkServer.kt), [phone page](../apps/tv/modules/phone-link/android/src/main/assets/phone-link.html) |

## Acceptance checks

- With the **feature off**, fresh install, app update and restart follow the current setup. Existing search, link imports, timer controls and playback work. Verify zero calls to account, trial and billing services.
- Start a **trial** on two devices, reinstall, move the device clock and sign back in. Each path returns the same trial end date. Switching accounts clears the prior account’s session and cached access.
- Verify **account isolation** with two Supabase users. Each can read only their own subscription status. The app cannot set its trial expiry or grant itself paid access. An unauthenticated Pub/Sub request cannot change a purchase record.
- Select a **built-in show** from TV and phone. Verify that a stale phone page, a pasted URL, a connected playlist and a saved non-preset cursor cannot introduce custom content into an enrolled trial. Existing entries survive migration.
- Exercise **all three purchases** on a Play internal track. Check prepaid expiry, auto-renewal, cancellation through the paid-through date, pending payment, refund/revocation, and restore after reinstall. Verify an existing token cannot be claimed by another LittlePlay account.
- Walk through **parent and child flows** on a TV with a D-pad and an Android touch device. Verify PIN gating, QR expiry/retry, Back navigation and readable prices. Expiry never opens checkout over a child’s show or break. A school-night routine and a weekend routine each take effect at the next eligible cycle.
