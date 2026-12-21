# 009 — Interactive spotlight tutorial

- **Status**: Phase 1 implemented; Android device verification pending. Phase 2 planned.
- **Scope**: Android phones and tablets first; Android TV after the touch experience is complete and verified.
- **Approach**: Pilot the spotlight library in Phase 1, then implement the complete guided tour in Phase 2.

## Goal

Help parents set up LittlePlay by pointing to real controls on the active screen. A dimmed background, rounded spotlight, directional pointer and concise tooltip explain each control. Parents can try the highlighted controls, move forward or backward, and skip without being blocked from normal setup.

## Technical choice

Start with [react-native-spotlight-tour](https://github.com/stackbuilders/react-native-spotlight-tour). Its provider, attached targets, custom tooltips and Floating UI placement are suitable for a first experiment. The project uses Expo 57, React Native TVOS, Reanimated 4.5 and SVG already. Verify the package's current peer dependencies, Android build, measurements, touch handling and reduced-motion behavior on the actual stack before adopting it. Pin a tested version in the workspace lockfile. If the package cannot meet the pilot criteria cleanly, use a small custom overlay with the existing SVG and Reanimated dependencies behind the same tour interface.

The present tutorial is an illustrated, standalone `TourScreen` driven by `RootApp` and `useAppSession`. The app is landscape-locked, including on touch devices. This plan supports the shipped phone/tablet orientation and available window sizes without changing the app's orientation policy. Use `Platform.isTV` to distinguish the TV experience.

## Phase 1 — Mobile and tablet pilot

### Implementation status

The npm registry was unreachable, so the pilot uses the planned custom fallback with the existing React Native and Reanimated dependencies. No new dependency or lockfile change was necessary. The tooltip docks beside the actual setup controls in landscape (below them in narrower windows), and each inactive control is dimmed and blocked from touch/accessibility while the active control receives an amber outline and, in landscape, a pointer. Targets scroll into view using their layout offsets. The QR panel and usage-sharing controls reappear as soon as the tour is dismissed; the actual timer draft remains in `TimerSetupScreen`.

The pilot is enabled by default on touch devices in development builds. An explicit `EXPO_PUBLIC_TOUCH_TOUR_ENABLED=1` enables it in release-style builds; `0` disables it. The `touch-tour-preview` EAS profile builds an internal APK with the flag enabled, and `touch-tour-store` builds a Play bundle with it enabled. The `production` profile and Android TV continue to use the illustrated tour. The internal release workflow (`pnpm --filter tv release:internal`) builds with `touch-tour-store`. Version 1.2.24 (32), built with `touch-tour-store`, was released to Google Play internal testing on 2026-12-18.

### Verification results

- TypeScript typecheck passed.
- Vitest passed all 102 tests across 17 test files, including four new pilot navigation and platform-flag tests.
- ESLint completed with no errors and 14 existing warnings.
- Expo Android production JavaScript export with the pilot flag passed.
- Native assemble was blocked by the read-only Gradle wrapper lock. ADB could not open its local server socket. An installable APK, touch behavior, TalkBack, placement and remote regression tests still require device validation.

**Deliverable:** A working three-step interactive tutorial on the real timer setup screen, ready for an internal test build on Android phones and tablets.

1. Add the selected dependency to `apps/tv` after confirming peer compatibility. Create a small tour adapter and a reusable LittlePlay tooltip component under `apps/tv/src/ui`.
2. Add a reversible internal feature flag. For touch devices in first-time setup, mount `TimerSetupScreen` with the pilot tour in place of the illustrated screen. Keep the illustrated tour when the flag is disabled and on TV.
3. Attach targets to the Watch time and Break time steppers and the Save timers / Choose shows button. Measure the mounted views after layout and screen transitions; reveal a scrolled target before showing its spotlight.
4. Add Previous, Next, Skip tour, and Got it. A parent can use the highlighted +/− buttons. Finish the pilot on the save-button explanation; saving still uses the normal validated action. Preserve edited values when the overlay closes.
5. Separate active-tour state from setup completion and the existing persisted dismissal flag. Only mark the pilot dismissed on Skip or completion, including a successful save initiated by the parent. Keep the normal phone-link setup behavior active while the real setup screen is visible.
6. Test the build on a narrow landscape phone and a larger landscape tablet. Evaluate clipping, status/navigation bar offsets, scrolling, touch pass-through, accessibility and Android Back behavior.

| Step | Target | Tooltip |
| --- | --- | --- |
| 1 | Watch time | Set how long your child can watch before a break. Try the + or − buttons. |
| 2 | Break time | Choose how long the break should last. |
| 3 | Save timers / Choose shows | Save your routine when you're happy with your timers. |

### Phase 1 acceptance criteria

- [x] Custom renderer uses the existing dependency versions and passes typecheck and Android JavaScript export.
- [ ] Native Android APK builds and installs.
- [ ] Spotlight and tooltip point to the correct control on both phone and tablet, including after scrolling or resizing.
- [ ] Previous, Next and Skip work, and the stepper buttons remain interactive while unrelated controls cannot be accidentally activated through the overlay.
- [ ] Skipping or completing the tutorial preserves draft durations and allows normal setup. Next does not save, reset timers or start playback.
- [ ] Android Back moves to the previous step or exits the tour at the first step without exiting the app.
- [ ] Missing/unmounted targets and interrupted layouts never leave an inescapable overlay.
- [ ] Existing Android TV illustrated tutorial and setup flow pass regression checks.
- [ ] Record device/build results and select the library or custom renderer before beginning full implementation.

## Phase 2 — Full implementation

**Deliverable:** Complete guided onboarding for phones and tablets, with a replay option in Parent settings, followed by TV support when remote navigation has been verified.

### Tour flow

Use a coordinator above the changing screens in `RootApp`. Define stable step IDs and resolve visible targets per screen and entitlement state. The progress count reflects the steps actually offered along that user's path.

| Screen | Highlight | Explanation / interaction |
| --- | --- | --- |
| Timer setup | Watch time | Adjust the viewing duration. |
| Timer setup | Break time | Adjust the break duration. |
| Timer setup | Save timers / Choose shows | Explicitly save your chosen routine. |
| Content setup or Parent settings | Choose playlists / Add a channel / Manage channels | Explain choosing the content allowed in LittlePlay. Use the actual entry point for the user's plan. |
| Choose playlists | Available playlist or YouTube search | Select a show or search and add content when that feature is available. |
| Choose playlists | Save playlists / Save changes | Explain how to save the selection using the existing action and validation. |
| Ready screen | Continue watching | Explain intentional playback after setup and after a break. The tutorial never activates this button automatically. |
| Ready screen | Parent settings | Explain where to manage content and timers and replay the tour. |

Explain automatic breaks in the Continue watching tip. Do not start a real watch cycle, shorten timers or simulate a real rest state to teach the feature. If the existing Google backup tutorial is enabled, retain its guidance as an optional contextual tip in the appropriate parent/account flow.

### Implementation tasks

- Integrate the tour coordinator, adapter, target wrappers and shared tooltip into `RootApp.tsx`, `TimerSetupScreen.tsx`, `ChooseContentScreen.tsx`, `PhaseScreens.tsx` and the touch branch of `ParentSettingsScreen.tsx`.
- Support real catalog-only and legacy/custom-content flows. Respect trial/catalog availability, loading, empty lists, errors, disabled save buttons and PIN/account gates. Skip unavailable targets instead of blocking the parent.
- Move between screens only through valid existing actions/routes. Retain drafts on backward navigation wherever possible. Previous rewinds the explanation without undoing saved settings; at a committed screen boundary, show the prior explanation in review mode if returning would require reversing an engine transition.
- Pause or dismiss the overlay when a PIN prompt, subscription panel, update, app backgrounding or active playback would conflict. Avoid showing onboarding during children's playback and rest.
- Persist a local, versioned tour completion/dismissal state via the existing KV store. Migrate existing `tour_dismissed` users as already onboarded; do not force the new tour on upgrades. Reopening after interruption resumes a valid step or starts the relevant screen section. Add a "Replay tutorial" option inside Parent settings that leaves saved timers, content and account state intact.
- Use LittlePlay theme tokens: navy dimming, amber highlight, warm off-white rounded tooltip, coral primary action, high-contrast secondary actions. Keep tablet tooltips near the target and fit phone tooltips into the available viewport. Use existing motion durations and respect reduced motion and TalkBack. Navigation labels remain visible and touch targets are at least 48 dp.
- Roll out the complete touch tour to phone/tablet users after verification. Keep the existing illustrated TV tour during the touch rollout. Adapt the spotlights to TV only afterward, with D-pad focus confined to the appropriate target and tour actions, clear focus indicators, and Back/Skip tested using a remote. If TV support fails, retain the existing TV tutorial while the completed touch experience ships.

### Verification and release

- Unit tests: step ordering, conditional targets, Next/Previous/Skip, persistence/migration, target loss, restart/replay, and transition handling.
- Regression checks: new and existing installations, catalog-only and legacy flows, trial restrictions, empty content, save validation, timer enforcement and intentional Continue watching, parent PIN and phone link.
- Device matrix: landscape Android phone with small window, larger phone, Android tablet, and Android TV/emulator for TV fallback and later D-pad rollout. Include larger text, TalkBack, reduced motion, scrolling, background/resume and rapid navigation.
- Run `pnpm --filter tv typecheck`, `pnpm --filter tv lint`, `pnpm --filter tv test` and the existing Android build workflow. Manually verify the highlighted controls on actual Android devices before production rollout.
- Keep rollout reversible. Disable the new overlay if it interferes with setup; the existing illustrated experience remains available as fallback until the supported device flows pass verification.

### Phase 2 acceptance criteria

- [ ] Every applicable step works through first-time setup on phones and tablets, using the real controls.
- [ ] Previous, Next, Skip and completion work throughout; no dismiss/return path traps a parent.
- [ ] No onboarding interaction bypasses parent authentication, plan restrictions, timer validation, allowed-content rules or intentional playback confirmation.
- [ ] User progress and existing setup data survive relaunch. Replay does not reset the routine or start playback.
- [ ] Touch rollout passes all tests. TV remains unchanged until its separate remote checks pass within Phase 2.
- [ ] The full implementation is documented, with tested package version, device results and known limitations.

