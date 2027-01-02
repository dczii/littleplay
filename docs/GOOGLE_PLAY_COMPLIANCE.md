# LittlePlay Google Play compliance gate — December 21, 2026

This document applies to versions 1.2.26 (version code 34), 1.2.27
(version code 35, which adds optional break music), 1.2.28 (version code
36, which restores the TV set frame outside the player and, on TV only, cues
the next video when one ends instead of keeping the end screen), 1.2.29
(version code 37, which adds the shared Popular and New video lists), 1.2.30
(version code 38, which adds automatic inactivity reminders) and 1.2.31
(version code 39, which starts videos automatically on TV and adds play and
pause to the phone page), not the
signed build 32 already distributed to internal testers.

## Implemented locally

- Versioned parent acceptance before YouTube access, parent account flows
  or LAN content editing. There is no parent PIN: Parent settings and
  content editing open directly, and LittlePlay relies on adult
  supervision. Acceptance is not proof of legal parental consent or a
  device-wide control. The LittlePlay privacy policy and terms are bundled
  and open inside the app, including on TVs without a browser.
- Standard YouTube player controls, no touch shield or video overlays,
  explicit playback on phones and tablets (cue rather than autoplay; TVs start
  each video automatically within the watch window), and timer/selection controls
  outside the viewport. Native fullscreen exits upon back, background or timer expiry;
  the local WebView document uses the HTTPS application-ID origin for YouTube
  client identity. The timer still ends the current in-app watch window.
  YouTube player links can open externally; related content cannot be
  represented as a strict allowlist. Fullscreen, ad links, remote navigation and
  timer expiry must be verified on actual devices.
- Explicit Made for Kids status lookup before LittlePlay selects a video;
  missing status or API failure cannot bypass the check. Privacy Enhanced
  Mode applies to all embedded videos; usage sharing requires separate opt-in. This does
  not control every subsequent embedded-player navigation or prove
  third-party data collection/ad suitability.
- Strict YouTube search parameter, listing and privacy disclosure updates,
  Terms of Use, API 36 and R8 build-property configuration.
- Optional usage sharing that a parent turns on in timer setup or Parent settings. Subscriptions remain disabled. Existing subscriptions are not canceled by this change.
  Account settings backup remains available when configured.
- Quiet local inactivity reminders for Android phones and tablets: automatic
  when notifications are allowed, with Android's permission prompt shown once
  after timer setup and no in-app control. Direct app launch only,
  no server tokens, no Firebase SDK, inexact alarms and local boot recovery.
  Permission revocation, real-device scheduling, and child-visible reminder
  copy must be reviewed before release. The app adds POST_NOTIFICATIONS and
  RECEIVE_BOOT_COMPLETED; no exact-alarm or vibration permission is needed.

## Remaining release blockers / owner verification

1. **YouTube:** Obtain clarity/approval for the parental timer behavior,
   register the child-directed API client if applicable, test playback,
   links, standard controls, ad behavior, attribution, Made for Kids
   safeguards, and verify API client identity/referrer. The code changes
   do not establish approval or guarantee compliance.
2. **Families:** Determine actual target ages, SDK/ad eligibility including
   YouTube and Google sign-in, content rating, appropriate protections for
   mixed audiences, and applicable children's privacy consent. The
   acknowledgement is not verifiable parental consent, and with no PIN a
   child could change timer settings, turn on usage sharing, answer
   the notification prompt or view reminders. Review the automatic reminders,
   the prompt and the copy with the Families
   assessment.
3. **Privacy:** Publish a reachable HTTPS Terms and Privacy Policy; confirm
   the live repository links (including visibility). Document all runtime
   network traffic, review whether backup metadata is refreshed/deleted
   within YouTube limits and revocation propagates to hosted backups.
   Retention remediation must preserve intentionally selected links and
   avoid deleting user backups without a tested migration.
4. **Data Safety:** Classify actual data collection and sharing based on the
   exact release AAB: Google/YouTube playback and device/network data,
   optional Google account details, backed-up settings/selected content,
   optional app actions, built-in show selections, timer use, diagnostics and legacy builds distributed
   across tracks. Complete the declaration in Play Console.
5. **Account deletion:** Publish and verify HTTPS Supabase deletion page,
   OAuth redirects, authenticated deletion (including linked backups), and
   retention exception disclosures. Test from a fresh device and browser.
6. **Release:** Build a signed AAB with a new version code, validate merged
   permissions, target SDK, 16 KB page alignment, R8/DEX thresholds, native
   player bridge, real phones/tablets/TV, accessibility and adaptive layout.
   Verify developer registration, applicable testing requirement, production
   access and screenshots. Check regional obligations based on distribution.
7. **Subscriptions/analytics:** Review usage sharing before distribution and keep subscriptions disabled pending review. Monetize independent LittlePlay
   functionality rather than access to YouTube content. Audit consent
   requirements and legacy subscription fulfillment before distributing
   an update to paying customers.

## Proposed Play Console app access notes

LittlePlay is a parent-configured in-app timer. Initial setup requires parent
acceptance of terms. Set the watch and break durations. Parent settings opens
without a PIN. Add a YouTube show, choose Continue watching, then use the standard
YouTube play button. Watch the timer finish, verify playback closes, wait
for the break and confirm the next window. Google sign-in is optional for
backup; provide a working review account if needed. The review build has
optional usage sharing off by default and paid routines disabled. Supply actual screenshots and a
recording from each supported form factor; document any regional differences.

Policies: [Google Play User Data](https://support.google.com/googleplay/android-developer/answer/10144311),
[Families](https://support.google.com/googleplay/android-developer/answer/9893335),
[YouTube Developer Policies](https://developers.google.com/youtube/terms/developer-policies),
[YouTube Required Minimum Functionality](https://developers.google.com/youtube/terms/required-minimum-functionality).
