# LittlePlay notifications plan

**Status:** Phase 1 implemented December 29, 2026 and merged to `main`. Checked on one Android phone; a real alarm firing, tablet, TV and store build checks pending. Phase 2 remains proposed.

**Implementation commit:** [`620ca91`](https://github.com/dczii/littleplay/commit/620ca915006b3cc998b9de4212129aa42f936ef1). The branch is based on `main` at `2c3849f`; the reminder-specific changes were published without the unrelated local documentation and design cleanup. Reminders were made automatic afterwards (see the decision below). Version 1.2.30 (38) carries it to internal testing. The analytics validator has not been deployed.

**Goal:** Remind parents about LittlePlay when the app has not been opened for a few days.

**Approach:** Start with reminders scheduled on the device, not server push. Each time the app opens, it cancels the old reminders and sets new ones. If the family stays away, a reminder appears. This needs no server, account, device token or upload of when a family last visited, which suits the [privacy policy](../PRIVACY.md).

**Decision (December 29, 2026):** Reminders are automatic. The app shows no reminder card or settings row. It asks for Android's notification permission once after timer setup. If allowed, reminders are scheduled; if not, none are sent. This replaces the earlier opt-in card and Parent Settings row.

## Phase 1: inactivity reminders on phones and tablets

| Decision | Proposal |
| --- | --- |
| **Timing** | Around 10:00 local time, 3 days after the last visit and again at 10 days. Then stop until the app is next opened. |
| **Audience** | Parents, after timer setup is complete. On whenever Android allows notifications. |
| **Asking** | Android's own permission prompt, once, after timer setup. No LittlePlay screen. Android 12 and earlier has no prompt and allows notifications by default. |
| **Control** | Android's notification settings for LittlePlay. |
| **Tap** | Opens the app normally. It never starts a video or skips a break. |
| **Style** | Quiet: no sound, vibration or badge. |

### Suggested copy

- **Day 3:** "Planning some screen time? Your LittlePlay timer is ready when you are."
- **Day 10:** "Want to change things up? Review your child's shows and timer."

Avoid guilt, streaks, show titles and "your child misses you". A child may see the notification or answer the prompt; reminders rely on adult supervision.

### Implementation

1. **Local Expo Android module.** The recommended `expo-notifications` package could not be downloaded in the restricted workspace. Instead [local-reminders](../apps/tv/modules/local-reminders/) uses Android’s inexact AlarmManager, quiet notification channel, and local preferences through Expo’s existing local module autolinking. This avoids adding Firebase or an external dependency. Only phones and tablets are eligible (both JS and native device checks).
2. **Calendar and scheduling.** Day 3 and day 10 at about 10:00 local time, calculated as calendar days across DST. Two fixed alarm IDs, revision checks and delivery flags prevent duplicate reminders. Future alarms are restored after reboot, package updates, and clock/time-zone changes. Overdue alarms are not replayed during restoration. No exact-alarm permission.
3. **Connect to the app.** [The reminders hook](../apps/tv/src/reminders/useReminders.ts), started from [session](../apps/tv/src/app/session.ts), refreshes alarms on foreground/background when notifications are allowed and cancels them when they are not. Failure stays isolated from the timer. Tapping a reminder launches the existing activity and never changes the timer or player.
4. **Permission.** The hook asks once and never again. Old native builds and TVs do nothing.
5. **Opt-in analytics.** Added `reminders.on` (permission granted) and `reminders.opened` to the [collector](../apps/tv/src/analytics/collector.ts) and [ingest validator](../supabase/functions/analytics-ingest/validate.ts). No scheduling timestamps, identifiers or individual retention metrics are uploaded. Deploy the validator update before the new app is distributed so the existing ingest service accepts these action names.
6. **Privacy and release.** [Privacy policy](../PRIVACY.md), bundled policy and [Play compliance notes](GOOGLE_PLAY_COMPLIANCE.md) updated. A fresh native Android build is required; no store release has been made.

### Verification

- Passed: TypeScript typecheck, full core and app unit suites (218 tests), lint (existing warnings only).
- Passed: native calendar tests for local 10:00 targets, spring/fall DST and not restoring delivered/overdue alarms (run `pnpm --filter tv test:reminder-dates` on a JDK host).
- Passed: Expo Android autolinking detects the module; the notification icon compiles with AAPT2; its Kotlin and Java sources compile against the installed Android SDK, Expo Modules Core and React Native API jars (resource ID stub for this isolated compile).
- Pending: store build, tablet and TV checks, a real alarm firing, and analytics validator deployment.

**Verification rerun (December 29, 2026):** Using the existing Node 20.19.4 installation, all 58 core tests and 160 app tests passed, as did the core dependency-boundary check, TypeScript check and standalone Java calendar tests. Lint reported zero errors and 13 existing warnings. Expo Android autolinking again resolved `LocalRemindersModule`. An offline `:app:assembleDebug` retry stopped before compilation because the Gradle wrapper could not write its external cache lock. No new APK or deployed backend changes resulted from this retry.

**Local native build (December 29, 2026):** `:app:assembleRelease` (arm64-v8a, R8 enabled, debug-signed) succeeded. The APK's merged manifest contains `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED` and the non-exported `ReminderReceiver` with its four system actions, with no exact-alarm or vibration permission. The notification icon and reminder classes survive shrinking. This APK was not installed on a device and is not a store build. It predates the automatic-reminders decision above.

**Phone check, automatic reminders (December 29, 2026):** Samsung SM-F971B, Android 17, using a debuggable release-variant build with a separate app ID. The prompt appeared by itself after setup. Allowing it scheduled both reminders for 10:00 on days 3 and 10. Denying it scheduled nothing and it was not asked again; allowing notifications later scheduled both. Reopening reset both reminders. With the saved last visit moved back four days and the receiver triggered by hand, the day 3 notice appeared once on the silent channel; early, stale and duplicate triggers added nothing. Tapping it during a break opened the break, which kept running. After a phone restart and unlock, and again after reinstalling the app as an update, both reminders were restored for their original times without opening the app. After the restart this took up to about a minute. A due reminder triggered with notifications blocked showed nothing. Changing the phone from Manila to New York time moved both reminders to 10:00 New York time after about 10 seconds, and changing back restored them, without opening the app. A real alarm firing at its due time and battery saver were not tested. All 157 app tests, the typecheck and calendar tests passed.

### Phase 1 completion and release checklist

**Source and automated checks — complete**

- [x] Implement device-local Android reminders, with Day 3 and Day 10 scheduling.
- [x] Schedule automatically from the Android permission, with no reminder UI, and exclude TVs.
- [x] Add privacy disclosures and consent-gated analytics action validation.
- [x] Pass all 215 core/app tests, native calendar tests, typecheck, and lint (no errors).
- [x] Verify native Expo module discovery and publish the implementation to the feature branch.

**Build, device verification and rollout — pending**

- [x] Build a fresh native Android APK locally and verify the merged manifest.
- [x] Install a test build on a phone.
- [ ] Test on an Android phone and tablet: permission allowed, denied, later revoked and later allowed; the prompt appears only once.
- [x] Verify on a phone that reminders are quiet and survive a restart, app update and time zone change.
- [ ] Verify a real alarm firing at its due time, including with battery saver on.
- [ ] Verify TV: no reminder UI or scheduled alarms and no notification permission request.
- [x] Confirm on a phone that opening the app before day 3 cancels and resets both reminders, and that no reminder appears once notifications are blocked.
- [x] Confirm on a phone that tapping a reminder during a break still shows the break without starting playback.
- [ ] Review Google Play Families compliance and publish the updated privacy policy before distribution.
- [ ] Deploy and verify the analytics ingest validator update before distributing the new app.
- [ ] Record device results and approve the versioned release before merging or distributing publicly.

Phase 1 is source-complete, not release-verified. Phase 2 has not started; proceed only after Phase 1 device validation and a review of whether the reminders are useful.

Force-stopping the app cancels reminders until it is next opened. Some manufacturers' battery settings may delay them.

## Phase 2: "New shows added" (only if phase 1 helps)

This needs real server push: Firebase, stored device tokens, a Supabase sending job, token cleanup and new privacy disclosures. Send at most one a week, and only when the catalog has really changed.

## TVs

Leave TVs out of phase 1. Expo lists only Android and iOS support, and it is not confirmed that Google TV shows these notifications reliably. TV-only families also use a web page on their phone, not the app, so there is no phone app to notify. Reaching them would need a signed-in phone app or email.

## Before release

No specific rule on re-engagement notifications was found in the Google Play Families page, but that is not clearance. The [compliance notes](GOOGLE_PLAY_COMPLIANCE.md) list target ages and children's consent as unresolved. Include reminders in that review.

## Sources

- [Android schedule alarms](https://developer.android.com/develop/background-work/services/alarms)
- [Android notification channels](https://developer.android.com/develop/ui/views/notifications/channels)
- [Expo notifications, SDK 57 (original proposal)](https://docs.expo.dev/versions/v57.0.0/sdk/notifications/)
- [Android notification permission](https://developer.android.com/develop/ui/views/notifications/notification-permission)
- [Google Play Families policies](https://support.google.com/googleplay/android-developer/answer/9893335?hl=en)
