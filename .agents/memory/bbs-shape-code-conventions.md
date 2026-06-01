---
name: BBS shape-code conventions
description: How precast bar shape codes map to cut-length formulas and 2D sketches, and the rule keeping backend + frontend in sync.
---

# BBS shape-code conventions

The app's `suggestReinforcement` only emits a small set of shape codes:
`00` (straight), `11` (single 90° bend / tie), `25` (U-bar), `33` (closed
rectangular link/stirrup), `60` (circular ring/helix). Other BS8666 codes
(21-23, 31/32/34/41, 51, 75, 98/99) are only reached via manually-entered bars.

## Cut-length families (BS8666:2020)
- Bend deduction per 90° bend = `0.5r + d`, where `r = minScheduleRadius(d)`
  = `2d` for d≤16, `3.5d` for d≥20.
- Open shapes (11/21/25/31-41) **subtract** bend deductions — never add 16d/24d.
- Closed links (33/51) = `2(A+B) + 2·hook − 3·bend`, hook = `max(10d, 70)`.
- U-bar (25/26) = `2A + B − 2·bend`.
- Circular (60/75/98/99) = `π·A` (A = mean diameter).

## The coherence rule
**Why:** the 2D sketch group in `element-bbs.tsx` and the formula group in
`engineering.ts::calcBar` must classify each shape code the same way. A code
drawn as a closed rectangle but computed as an open 3-bend (or drawn circular
but computed open) shows users a length that contradicts the picture.
**How to apply:** any time you add/move a shape code in one of those two files,
mirror it in the other. Notably `33/51` = closed-link in BOTH; `31/32/34/41` =
open 3-bend in BOTH; `60/75/98/99` = circular in BOTH.

## BBS recompute vs stored cutLength
`bbs.ts` recomputes cut length from dimensions every render (corrects legacy DB
rows without re-approval). It only falls back to the stored `cutLength` when
dimension A is missing (A≤0), because `calcBar`'s negative-guard always yields a
positive synthetic length — so gating on `calc.cutLength > 0` alone would
silently override a manually-entered value.

## 3D column main-bar placement
`element-overview.tsx` ColumnModel: bars sit on the section **perimeter**, never
the core. 4 corners first, then extras placed greedily on the edge with the
largest current gap (`edgeLen/(bars+1)`), ties resolved in opposite-pair order
`[0,2,1,3]` so square sections fill opposite faces, not two adjacent ones.
