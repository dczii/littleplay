# 001 — Add motion tokens and reduced-motion convention

- **Status**: DONE
- **Commit**: e8bb909
- **Severity**: LOW
- **Category**: Cohesion & tokens / Accessibility
- **Estimated scope**: 1–2 files

## Problem

`apps/tv/src/theme/tokens.ts` has colors and layout only. No shared durations or easings, and no reduce-motion gate — any ad-hoc motion will diverge and ignore accessibility.

## Target

- `apps/tv/src/theme/motion.ts` with `EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1)`, `duration.press = 120`, `duration.fast = 160`, `duration.screen = 220`, `pressScale = 0.97`.
- Call sites use Reanimated `useReducedMotion()`; drop scale/translate when reduced, keep opacity/color.

## Steps

1. Add `motion.ts` tokens.
2. Install `react-native-reanimated` + `react-native-worklets` via `npx expo install`.
3. All later plans import from `theme/motion.ts`.

## Boundaries

- Do not invent parallel easings in components.
- Do not add expo-haptics (VIBRATE blocked on TV).

## Verification

- Typecheck passes; tokens imported by motion helpers.
