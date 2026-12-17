# LittlePlay

LittlePlay is a YouTube timer for Android TV, phones, and tablets. A parent
chooses shows and sets watch and break durations. When the watch timer
ends, LittlePlay pauses viewing until the break finishes and the viewer
selects **Continue watching**.

The timer is enforced only inside this app. It cannot prevent viewing in the
official YouTube app or protect against uninstalling the app, clearing its
data, or changing the device clock.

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

`packages/core` holds `TimerEngine`, `PinGate`, and the YouTube URL /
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
Android App Bundle for TV and touch devices. On success it submits that exact
build to the Google Play internal testing track using the `play-internal`
profile. Each release needs a new version code. It does not update the public
release or the closed testing track.

For a build without submission, run `eas build -p android --profile production`
from `apps/tv`. To submit an existing build or retry only the submission, run
`eas submit -p android --profile play-internal --id <build-id>` there.
The original `production` submission profile still creates an internal draft.
Update `app_release` only after the public release is available on Google Play.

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
