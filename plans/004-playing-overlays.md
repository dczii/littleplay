# 004 — Playing info overlay and last-60s pill

- **Status**: DONE
- **Commit**: e8bb909
- **Severity**: MEDIUM
- **Category**: Missed opportunities

## Target

Info overlay: FadeIn/FadeOut + slight translateY, 160ms. Pill: amber layer opacity timed 220ms when `last60` flips (no layout anim on backgroundColor).

## Verification

Info key fades title in/out; at 60s pill color eases to amber.
