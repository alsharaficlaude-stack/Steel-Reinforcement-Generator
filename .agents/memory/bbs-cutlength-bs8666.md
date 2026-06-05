---
name: BBS cut-length engine (calcBar / BS8666:2020)
description: How calcBar computes BS8666 cut lengths, the precise-weight vs scheduled-length split, and which codes are supported.
---

# BBS cut-length engine (`calcBar`, engineering.ts)

`calcBar` is the single source of cut-length/weight math. bbs.ts, reinforcement.ts,
elements.ts, ai.ts all derive bar weights from it; element steelWeight (lifting.ts)
and dashboard totals sum stored bar `totalWeight`. Frontend computes NO cut lengths —
on-screen BBS + PDF/Excel/CSV exports all consume the API `BBSResult`. So a calcBar
change propagates everywhere automatically.

## Key conventions (BS8666:2020)
- **bendAllowance(angle,d,r):** 90° = `0.5r + d` (the value the standard's Table 3
  formulae are built on). Non-90° = exact centre-line geometry. Do NOT replace the
  90° value with the geometric one — worked examples use 0.5r+d.
- **minScheduleRadius:** discrete Table 2 lookup (6–40mm); `2d` (≤16) / `3.5d` (>16)
  fallback reproduces the table for standard sizes.
- **Scheduled vs precise:** returned `cutLength` is rounded to 25mm (`roundCutLength`);
  `totalLength`/`totalWeight` use the PRECISE centre-line length. bbs.ts trusts these
  precise fields when dimension A>0 (don't recompute weight from the rounded cut length).
- **App-generated codes:** 00, 11, 25 (U-bar = 2A+B−2bend, app convention — not the
  literal BS8666 shape 25), 33/51 (closed link = 2(A+B)+2·linkHook−3·bend), 60
  (πA+lap). Multi-bend codes via BENDS_BY_CODE map.

**Why:** engineer feedback that the BBS wasn't matching the standard; the old engine
used a flat bend + 0.1mm rounding + blanket A+B+C+D fallback.

## Limits / gotchas
- Data model is dimensions A–D only (no E). True 5-dim shapes (41/44…) hit the
  leg-sum fallback — adding dimension E is out of scope.
- Increment is hard-coded 25mm in calcBar (roundCutLength supports an arg). See the
  "configurable increment" follow-up.
