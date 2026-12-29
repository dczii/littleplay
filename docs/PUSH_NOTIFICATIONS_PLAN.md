# LittlePlay notifications plan

**Status:** Phase 1 implemented December 29, 2026 and merged to `main`. Checked on one Android phone; a real alarm firing, tablet, TV and store build checks pending. Phase 2 (Firebase announcements) is planned, not started.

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

## Phase 2: scheduled announcements with Firebase (proposed for 1.2.31)

**Status:** Planned December 29, 2026. Not started. Release 1.2.30 first.

**Goal:** Let us write a message such as "New shows added" in the Firebase console and send it now or schedule it, without an app update. The day 3 and day 10 reminders stay on the device exactly as they are.

### Two separate systems

| | Day 3 and day 10 reminders | Announcements |
| --- | --- | --- |
| **Decided by** | The phone, from the last visit | Us, in the Firebase console |
| **Sent by** | Android AlarmManager | Firebase Cloud Messaging (FCM) |
| **Works offline** | Yes | No, it arrives when the phone reconnects |
| **Leaves the device** | Nothing | A Firebase installation ID or token, app version and device details |
| **Android channel** | `littleplay_inactivity_v1` (existing) | `littleplay_announcements_v1` (new) |
| **Code** | `modules/local-reminders` (unchanged) | `modules/announcements` (new) |

Firebase does not replace the reminders. Sending them from Firebase would mean uploading when each family last opened the app, which LittlePlay does not collect.

### Rules

- **One permission prompt.** Announcements use the answer already given for reminders. No new prompt, card or settings row. If notifications are blocked, nothing is sent or registered.
- **Separate channels.** Android settings lets a parent turn off announcements and keep reminders, or the reverse.
- **Quiet.** No sound, vibration or badge, like the reminders.
- **Not during use.** A message that arrives while the app is open is dropped, so it never interrupts a child.
- **Tapping opens the app normally.** It never starts a video, skips a break or opens a link. Announcements carry no custom data.
- **Opening from an announcement counts as a visit** and restarts the 3 and 10 day count. Receiving one does not.
- **Phones and tablets only.** TVs never register with Firebase.
- **At most one a week,** and only for real news. Avoid 10:00 to 11:00, when reminders arrive.

### Setup by the owner

1. Create a Firebase project **with Google Analytics turned off**. Sending does not depend on it; delivery reports do, and we accept losing those.
2. Register the Android app `com.littleplay.tv` and download `google-services.json`.
3. Restrict its API key to this app's package and signing certificates. This repository is public, so do not commit the file. Store it as an EAS file variable, and keep an ignored copy for local builds.
4. Limit who can send. Anyone with messaging access to the project can notify every family.

### Implementation

1. **Configuration.** Point `android.googleServicesFile` at the EAS file variable in `app.config.js`. If the file is missing, the build should still work with announcements off.
2. **New Expo module, `announcements`.** Add `firebase-messaging` only, with no Analytics. Reuse the same phone and tablet check as `local-reminders`. Do not edit the reminders module.
3. **Off by default.** Set `firebase_messaging_auto_init_enabled` and `firebase_analytics_collection_enabled` to `false` in the manifest. Register only on a phone or tablet, after timer setup, when notifications are allowed.
4. **Follow the permission.** On each visit, register if notifications and the announcements channel are allowed. If they are blocked, turn auto-init off and delete the registration.
5. **Display.** Create the quiet channel. Set `default_notification_channel_id` and `default_notification_icon` in the manifest to it and the LittlePlay icon, because Android itself displays console messages while the app is in the background.
6. **Foreground.** A small messaging service ignores messages while the app is open.
7. **Test builds.** Show the registration token only in a debug build, to send a test message. Never log or upload it in a release.
8. **Failure stays isolated.** Without Play Services, a network or a valid configuration, the timer and local reminders work as before.

No Supabase job, token table or sending server is needed. The console sends to the whole app.

### Sending or scheduling an announcement

1. In the Firebase console, open **Messaging** and create a notification campaign.
2. Write a short title and text. Follow the copy rules above: no guilt, streaks or child's name.
3. Use **Send test message** with the token from a debug build, and check it on a phone.
4. Target the LittlePlay Android app.
5. Choose **Now** or a scheduled date and time. Avoid 10:00 to 11:00.
6. Set the Android channel to `littleplay_announcements_v1`, sound off, and **Expires** to 1 day. The default is four weeks, which could show old news to a phone that was offline.
7. Record the date and text, and check a real phone after it sends. A scheduled campaign can be cancelled until it starts.

### Privacy and Google Play (must be settled before release)

- [ ] **Families policy.** Apps for children may be limited in which SDKs they include and which identifiers they send. Google's pages do not say whether FCM and its installation ID are acceptable for an app children use. Confirm this first. It may require a neutral age screen, or rule Firebase out.
- [ ] **Privacy policy.** It currently says LittlePlay uses no server or push tokens for reminders. Keep that for reminders, and add a section on announcements, the Firebase identifier, Google as processor, and how to stop them.
- [ ] **Data safety form.** Declare what the FCM SDK collects, using Firebase's disclosure page.
- [ ] **Compliance notes.** Replace "no Firebase SDK" in [the compliance notes](GOOGLE_PLAY_COMPLIANCE.md) when this ships.

### Test checklist

- [ ] Day 3 and day 10 reminders give the same results as the Phase 1 phone checks.
- [ ] Notifications allowed: a test message and a scheduled message both arrive quietly on the announcements channel.
- [ ] Notifications denied: no registration and no message. Allowed later: registration works. Blocked again: registration is deleted.
- [ ] Announcements channel off: reminders still arrive. Reminders channel off: announcements still arrive.
- [ ] App open: nothing appears. During a break: tapping keeps the break and starts no video.
- [ ] Phone offline: a message arrives after reconnecting within a day, and not after it expires.
- [ ] A reminder and an announcement on the same day both appear, and neither replaces the other.
- [ ] TV: no Firebase registration, prompt or message. Phone without Play Services: the app works normally.
- [ ] Merged manifest: no advertising ID or Analytics, and no new permission beyond what FCM needs.

### Order of work

1. Release 1.2.30 and confirm a real day 3 reminder arrives.
2. Settle the Families question. **Stop here if the answer is no.**
3. Owner creates the Firebase project.
4. Build the module and run the tests on a phone, tablet and TV.
5. Update the privacy policy, Data safety form and compliance notes.
6. Release 1.2.31 to internal testing, send one scheduled test announcement, then widen the release.

**Turning it off:** stop sending campaigns. To remove it fully, release a version without the module. The reminders do not depend on either.

### To confirm while building

- Recurring campaigns and the exact scheduling options in the console. Google's pages mention scheduled messages but do not describe repeats, so plan on one-off schedules.
- The current registration call. Firebase's setup page now describes `register()` and installation IDs, alongside registration tokens.
- Force-stopping the app also blocks FCM messages until it is opened again.

## TVs

Leave TVs out of both phases. Expo lists only Android and iOS support, and it is not confirmed that Google TV shows these notifications reliably. TV-only families also use a web page on their phone, not the app, so there is no phone app to notify. Reaching them would need a signed-in phone app or email.

## Before release

No specific rule on re-engagement notifications was found in the Google Play Families page, but that is not clearance. The [compliance notes](GOOGLE_PLAY_COMPLIANCE.md) list target ages and children's consent as unresolved. Include reminders in that review.

## Sources

- [Android schedule alarms](https://developer.android.com/develop/background-work/services/alarms)
- [Android notification channels](https://developer.android.com/develop/ui/views/notifications/channels)
- [Expo notifications, SDK 57 (original proposal)](https://docs.expo.dev/versions/v57.0.0/sdk/notifications/)
- [Android notification permission](https://developer.android.com/develop/ui/views/notifications/notification-permission)
- [Google Play Families policies](https://support.google.com/googleplay/android-developer/answer/9893335?hl=en)
- [FCM setup on Android](https://firebase.google.com/docs/cloud-messaging/android/get-started)
- [Send with the Firebase console](https://firebase.google.com/docs/cloud-messaging/android/send-with-console)
- [Receive FCM messages on Android](https://firebase.google.com/docs/cloud-messaging/android/receive-messages)
- [FCM message lifespan](https://firebase.google.com/docs/cloud-messaging/customize-messages/setting-message-lifespan)
- [Firebase data disclosure for Google Play](https://firebase.google.com/docs/android/play-data-disclosure)
- [Data practices in Families apps](https://support.google.com/googleplay/android-developer/answer/11043825?hl=en)
