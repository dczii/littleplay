# 003 — Screen crossfade in RootApp

- **Status**: DONE
- **Commit**: e8bb909
- **Severity**: HIGH
- **Category**: Missed opportunities / Purpose

## Target

`ScreenFade` wraps resolved screen with `FadeIn` 220ms / `FadeOut` 160ms ease-out keyed by phase/wizard route. No expo-router. Reduced motion: instant swap.

## Verification

Wizard and phase changes fade instead of hard-cut; Playing still full-bleed after fade.
