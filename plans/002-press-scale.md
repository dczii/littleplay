# 002 — Press scale on interactive controls

- **Status**: DONE
- **Commit**: e8bb909
- **Severity**: MEDIUM
- **Category**: Physicality & origin

## Target

`scale(0.97)` over 120ms `EASE_OUT` on press-in; restore on press-out. Focus border stays instant. Files: `TvButton`, `DurationStepper`, `PinCells`, `ChooseContentScreen` cards, settings row Pressable.

## Verification

Feel: Select on remote briefly shrinks control; spamming press never restarts from zero (timing retargets).
