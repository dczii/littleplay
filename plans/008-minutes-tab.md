# 008 — Minutes tab on the phone page

- **Status**: DONE
- **Commit**: b0f5552
- **Severity**: MEDIUM
- **Category**: Missed opportunities
- **Estimated scope**: 1 file, the phone page asset

## Problem

Watch and break minutes are a second form at the bottom of the channel list. Changing them means scrolling past the remote, the add field, and every link, then submitting. The swap is a teleport: no tab, no press feedback, and the timer error shares the link error line.

```html
<!-- apps/tv/modules/phone-link/android/src/main/assets/phone-link.html:216 — current -->
<h2>Links</h2>
<ul id="list"></ul>
<h2>Watch and break</h2>
<form class="timers" id="timer-form">
  <p class="phase" id="phase"></p>
  <label>
    Watch minutes
    <input id="watch" type="number" inputmode="numeric" min="1" max="60" step="1" />
  </label>
  <label>
    Break minutes
    <input id="rest" type="number" inputmode="numeric" min="1" max="180" step="1" />
  </label>
  <button id="save-timer" type="submit">Save timers</button>
</form>
```

The page has no motion tokens and no `:active` scale. Buttons are pressed often enough that a press needs feedback, and rarely enough that a tab change can move.

## Target

Two tabs, **Channels** (default) and **Minutes**. `#minutes` opens Minutes and survives reload. Channels keeps the remote, add form, link error, and list. Minutes keeps the live phase line, two steppers, three presets, a quiet Saved line, and its own error.

Bounds stay the TV policy: watch 1–60, break 1–180, whole minutes. Presets are `15 / 5`, `20 / 10`, `30 / 15`. Steppers and presets save with `PUT /api/timer` using the existing body `{ watchMin, restMin }`. The digits update on the tap. The request is coalesced 200ms after the last tap. A newer tap invalidates an older response. There is no Save button.

Motion, copied exactly:

```css
:root {
  --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
}

button {
  transition: transform 160ms var(--ease-out);
}
button:active:not(:disabled) {
  transform: scale(0.97);
}

.tab-pill {
  transition: transform 180ms var(--ease-out);
}
.tabs[data-tab="minutes"] .tab-pill {
  transform: translateX(100%);
}

.panel {
  opacity: 0;
  transform: translateY(6px);
  transition: opacity 180ms var(--ease-out), transform 180ms var(--ease-out);
}
.panel.is-active {
  opacity: 1;
  transform: translateY(0);
}

.saved {
  opacity: 0;
  transition: opacity 180ms var(--ease-out);
}
.saved.is-on {
  opacity: 1;
}

@media (prefers-reduced-motion: reduce) {
  .panel {
    transform: none;
    transition: opacity 180ms var(--ease-out);
  }
  .tab-pill,
  button {
    transition: none;
  }
}
```

The pill moves with `transform` only. Its width is `calc(50% - 0.25rem)` inside `0.25rem` of padding, so `translateX(100%)` lands on the second tab. Do not animate `width`, `left`, `height`, or the minute digits. Do not use `transition: all`, `@keyframes`, `scale(0)`, or `ease-in`. No hover scale.

Inactive panel is `position: absolute; height: 0; overflow: hidden; visibility: hidden; pointer-events: none` so the page height is the active panel only. Active panel is `position: relative; height: auto; visibility: visible; pointer-events: auto`.

## Repo conventions to follow

This page is one static asset. It already uses the dark field `#0a101c`, cards `#121c2b`, coral `#ff7657`, and muted `#94a3b8`. Imitate the remote row buttons in `phone-link.html` (transparent-navy control, coral only for the primary action). The TV app's Reanimated tokens are a different stack. Do not import them. Put `--ease-out` on this page's `:root`.

Timer bounds match `packages/core/src/timer/policy.ts`: watch 1–60 minutes, break 1–180 minutes.

## Steps

1. In `apps/tv/modules/phone-link/android/src/main/assets/phone-link.html`, add `--ease-out` and the rules in Target. Override `button` background for tab, stepper, and preset controls so only Add and the active preset/pill use coral.
2. Replace the stacked "Links" / "Watch and break" blocks with a `role="tablist"` and two panels, `data-panel="channels"` and `data-panel="minutes"`. Channels contains the banner, remote, add form, `#error`, and `#list`. Minutes contains `#phase`, two steppers (`data-step="watch"|"rest"`, `data-delta="-1"|"1"`), the three presets, `#saved`, and `#timer-error`.
3. `showTab(name)` sets `data-tab` on the tab list, `aria-selected` on the tabs, and `is-active` on one panel. `location.hash === "#minutes"` selects Minutes. Tab clicks call `history.replaceState` so Channels is the bare path and Minutes is `#minutes`. Listen for `hashchange`.
4. Replace the timer `<form>` submit with `watchMin` / `restMin` state, `paintMinutes()`, and `changeMinutes()`. Clamp before painting. Disable − at the minimum and + at the maximum. `aria-pressed="true"` on the preset that matches both values. Coalesce saves 200ms. Ignore responses whose generation is not the latest. On success, add `is-on` to `#saved` and remove it after 1600ms. On failure, write `#timer-error` and do not use `#error`.
5. `loadRemote` assigns `watchMin`, `restMin`, and `#phase` from the snapshot and calls `paintMinutes()` without saving.

## Boundaries

- Do NOT change `apps/tv/src/phone/linkHandler.ts`, the TV screens, or the timer API shape.
- Do NOT animate the minute digits, and do NOT add a count-up.
- Do NOT add a dependency or a build step. This file is served as an Android asset.
- If the timer markup has already been replaced, STOP and report instead of inventing a second tab system.

## Verification

- **Mechanical**: open the asset in a browser. Channels is visible and Minutes is not taking vertical space. `#minutes` shows Minutes. Clicking Channels removes the hash. With no TV, the page still switches tabs and shows the existing reach error on Channels.
- **Feel check**: tap a tab and confirm the coral pill slides on `transform` and the panel fades while moving 6px, not from off-screen. Spam the tabs: the pill retargets from its current position and does not restart from the other side. In DevTools Animations, set playback to 10% and confirm the pill and panel finish together around 180ms, and the digits do not move. Toggle `prefers-reduced-motion: reduce` and confirm the pill jumps, the panel does not translate, and opacity still fades. Press −, +, a preset, and a tab: each scales to 0.97 and returns. There is no hover scale.
- **Done when**: Minutes is its own tab, steppers and presets send one `PUT /api/timer` per burst, Saved is opacity-only, and Channels still adds, removes, and steps the current channel.
