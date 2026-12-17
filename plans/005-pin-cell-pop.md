# 005 — PIN cell digit pop

- **Status**: DONE
- **Commit**: e8bb909
- **Severity**: MEDIUM
- **Category**: Missed opportunities

## Target

Filled PIN cell scales from 0.92→1 + opacity in ≤150ms on digit; reduced motion: opacity only.

## Verification

Each pad press pops the next cell; backspace clears without stuck scale.
