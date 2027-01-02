# LittlePlay

LittlePlay is a YouTube timer for Android TV, phones, and tablets. A parent
chooses shows and sets watch and break durations. When the watch timer
ends, LittlePlay pauses viewing until the break finishes and the viewer
selects **Continue watching**.

The timer is enforced only inside this app. It cannot prevent viewing in the
official YouTube app or protect against uninstalling the app, clearing its
data, or changing the device clock. Standard YouTube controls and links may
lead to other content or external playback; adult supervision is recommended.

## Version 1.2.31 (Android version code 39, internal testing)

On TV, videos now start by themselves: after Continue watching, when the
channel changes, and when one video ends and the next begins. The watch timer
still ends playback, and a new watch window still needs Continue watching.
Phones and tablets still wait for play. The phone page opened from the TV's QR
code has a Play/Pause button for the video on the TV.

Covered by automated tests and a browser check of the phone page. Autoplay on a
real TV is still to be tested.

## Version 1.2.30 (Android version code 38, internal testing)

Phones and tablets can now show a quiet reminder after 3 and 10 days away from
LittlePlay. After timer setup, Android 13 and later asks once whether to allow
notifications. If they are not allowed, no reminders are sent. Earlier Android
versions allow notifications by default. Reminders can be turned off in
Android's notification settings. They are scheduled on the device, make no
sound, and never start a video or skip a break. TVs do not show them.

Checked on one phone. A real three-day reminder, tablets and TVs are still to
be tested.

- [Reminders plan and test results](docs/PUSH_NOTIFICATIONS_PLAN.md)

## Version 1.2.29 (Android version code 37, internal testing)

Parents can choose from two shared video lists, Popular and New, in the app
and on the phone page they open from the TV's QR code. The lists refresh daily
from approved channels and need no sign-in. The bundled shows remain as
starter videos when the lists are unavailable. Testing with a real TV and
phone is still pending.

- [Popular and New catalog plan and status](docs/POPULAR_NEW_CATALOG_PLAN.md)

## Version 1.2.28 (Android version code 36, internal testing)

This version brings back the retro TV set around the video. Phones and tablets
keep the Next video button and channel list inside the set. On TV the remote
changes channels instead: the channel keys always work, and left and right work
while Parent settings has focus. When a video ends on TV, the next one is cued
and waits for play.

Known issue: on a Xiaomi TV (Android 14) the remote could not reach YouTube's
play button, so a video could not be started with the remote.

## Version 1.2.27 (Android version code 35)

This version adds optional calm music during breaks. It is off by default. A
parent can turn it on in timer setup, Parent settings or on the break screen,
and it stops when the break ends or the app leaves the foreground. Like
1.2.26, it is built with the `touch-tour-store` profile and submitted with the
`play-internal` profile.

## Version 1.2.26 (Android version code 34, internal testing)

This version adds the Google Play compliance work: parent acceptance,
standard YouTube controls and opt-in usage sharing. It also removes the
parent PIN: Parent settings, Manage playlists and usage sharing open
directly, and the app deletes any PIN record an earlier build saved. The
LittlePlay privacy policy and terms open inside the app. On phones and
tablets, the Ready screen shows the selected channel's poster beside a larger
Continue watching button. Parents can
opt in to share click counts, including built-in channel selections, and timer
minutes. Timer minutes include pauses and cannot establish video watch
time. Paid routines remain disabled. These changes are not part of the
previously uploaded build 32. Like 1.2.24, it is built with the
`touch-tour-store` profile, so phones and tablets keep the interactive tour,
and submitted with the `play-internal` profile.

- [Google Play compliance gate](docs/GOOGLE_PLAY_COMPLIANCE.md)

## Version 1.2.24 (Android version code 32, internal testing)

This version turns on the interactive timer setup tutorial on Android phones
and tablets. Android TV keeps its existing tutorial. It was built with the
`touch-tour-store` EAS profile, the production profile with
`EXPO_PUBLIC_TOUCH_TOUR_ENABLED=1`, and released to the Google Play internal
testing track. The `touch-tour-preview` profile builds the same app as an APK
for installing directly.

- [Interactive tour implementation plan](docs/INTERACTIVE_TOUR_PLAN.md)

## Version 1.2.23 (Android version code 31)

This release adds an optional analytics pilot. **Usage sharing is off by
default.** Pilot builds offer a PIN-protected opt-in during timer setup and
in Parent Settings. Sharing includes counts of timer choices, button
presses, broad content categories added, and foreground timer usage.
Foreground minutes can include pauses. The reports exclude individual
video IDs and viewing histories.

- [Privacy policy](PRIVACY.md) covers the data collected and how to stop sharing.
- [Reporting setup](supabase/analytics/README.md) covers Supabase, Metabase, and the 30-day Space report.

## Delivery track

React Native (Expo TV + TypeScript `packages/core`). Do not implement the
Kotlin Compose rewrite in parallel against the same `applicationId`.

- [PRD](docs/PRD.md) — product requirements
- [Architecture](docs/ARCHITECTURE.md) — Expo TV module map and `RN-D*` locks
- [React Native plan](docs/REACT_NATIVE_PLAN.md) — five steps
- [Subscription implementation plan](docs/SUBSCRIPTIONS_PLAN.md) — proposed parent sign-in, trial, billing and screen flows. Rollout is disabled.
- [Analytics implementation plan](docs/ANALYTICS_PLAN.md) — [Supabase and Metabase pilot](supabase/analytics/README.md). Collection is disabled by default.
- [Step plans](docs/react-native/) — stack, timer, YouTube, player, verify
- [Product law](docs/youtube-timer/) — `YT-D1`–`YT-D29` (Kotlin guts are not this track)

[`docs/PLAN.md`](docs/PLAN.md) and [`docs/prompts/`](docs/prompts/) are the
retired broadcast/download plan.

## Repo layout

```
packages/core    @littleplay/core — Node-testable domain (no react-native)
apps/tv          Expo app, slug littleplay, applicationId com.littleplay.tv
```

The Gradle `:core` / `:app` tree is historical on this track. Do not treat
`./gradlew :core:test` as green.

## Building

```
pnpm test                         # core Vitest (100% timerEngine) + tv kv mapping
pnpm --filter tv prebuild:tv      # EXPO_TV=1 expo prebuild --platform android --clean
pnpm --filter tv android          # needs ANDROID_HOME / an Android TV emulator or device
```

`packages/core` holds `TimerEngine` and the YouTube URL /
allowlist model (Node only). `apps/tv` supplies `device-time`,
`android-identity`, `expo-sqlite`, SecureStore OAuth tokens, and the
phase-driven D-pad shell. Copy `apps/tv/.env.example` → `.env` for API
keys. Expo SDK 57 wants Node 22 (see `.nvmrc`). Assemble needs JDK 17 and
an Android SDK; hardware OAuth / player verification is Step 5.

### Android release for internal testing

Run these commands from the repository root with Node 22 and an authenticated
EAS CLI. Update the version in both `apps/tv/app.json` and `apps/tv/package.json`
and increment `android.versionCode` in the Expo config for each release.

```sh
pnpm --filter tv typecheck
pnpm test
pnpm --filter tv release:internal
```

The [Expo workflow](apps/tv/.eas/workflows/play-internal.yml) builds a signed
Android App Bundle for TV and touch devices with the `touch-tour-store`
profile, so phones and tablets keep the interactive tour. On success it
submits that exact build to the Google Play internal testing track using the
`play-internal` profile. Each release needs a new version code. It does not
update the public release or the closed testing track.

For a build without submission, run
`eas build -p android --profile touch-tour-store` from `apps/tv`. The
`production` build profile turns the interactive tour off on phones and
tablets. To submit an existing build or retry only the submission, run
`eas submit -p android --profile play-internal --id <build-id>` there.
The original `production` submission profile still creates an internal draft.
TVs cannot ask Google Play for updates. Instead, a daily backend job copies the
version code of the fully rolled-out production release into `app_release`, and
TVs offer the update once it is higher than theirs. See the
[update prompt setup](supabase/README.md#update-prompt).

## Debugging the TV (wireless adb)

Chromecast with Google TV has no USB debugging port. Pairing and connecting
are two steps, and they use **different ports**. The pairing code and both
ports change every time you open the pairing dialog.

On the TV: **Settings → System → Developer options → Wireless debugging**.
Turn it on, then **Pair device with pairing code**. Note three values:

- IP address (same for both steps)
- pairing port and 6-digit code, from the pairing dialog
- connection port, from the Wireless debugging screen behind that dialog

On the Mac, `adb` lives in the SDK and is not on `PATH` by default:

```
export PATH="$HOME/Library/Android/sdk/platform-tools:$PATH"
adb pair <ip>:<pairing-port>       # type the 6-digit code when prompted
adb connect <ip>:<connection-port> # not the pairing port
adb devices                         # <ip>:<connection-port>  device
```

`adb connect` with no host:port prints usage and does nothing. Pairing
alone also leaves `adb devices` empty until `adb connect` succeeds. If the
daemon is stale, `adb kill-server && adb start-server`, then pair again.

Install and launch with the device connected:

```
pnpm --filter tv android
```

`tools/make-banner.py` still regenerates the historical Kotlin TV banner.
The React Native banner is `apps/tv/assets/tv-banner.png` (320×180),
produced by `tools/make-tv-banner.py`.
