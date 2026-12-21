# Animation plans

Commit stamped at authoring: `e8bb909`.

| # | Plan | Severity | Status | Depends on |
| --- | --- | --- | --- | --- |
| 001 | Motion tokens + reduced motion | LOW | DONE | — |
| 002 | Press scale feedback | MEDIUM | DONE | 001 |
| 003 | Screen crossfade | HIGH | DONE | 001 |
| 004 | Playing info overlay + pill | MEDIUM | DONE | 001 |
| 005 | PIN cell digit pop | MEDIUM | DONE | 001 |
| 006 | Rest ring progress | MEDIUM | DONE | 001 |
| 007 | Welcome entrance + playlist check | LOW | DONE | 001 |
| 008 | Phone page minutes tab | MEDIUM | DONE | — |
| 009 | Interactive spotlight tutorial | MEDIUM | PHASE 1 IMPLEMENTED, DEVICE CHECKS PENDING | — |

## Execution order

001 → 002 → 003 → 004 → 005 → 006 → 007 (implemented together in one pass).

008 is the phone page only. It does not depend on the TV motion tokens.

009 starts with a phone and tablet pilot, followed by the full guided tour and gated TV support. See [INTERACTIVE_TOUR_PLAN.md](../docs/INTERACTIVE_TOUR_PLAN.md).

## Notes

- Stack: Expo 57 + `react-native-tvos`, Reanimated 4.5 + worklets. No expo-router (RN-D5).
- D-pad focus rings stay instant (YT-D25). VIBRATE blocked — no haptics.
- Reduced motion: opacity/color kept; scale/translate dropped via `useReducedMotion()`.
