---
name: Openings & shear-nib modeling
description: How pipe penetrations (openings) and shear nibs must be modeled consistently across all five surfaces.
---

# Per-opening data model
Openings are a list of `{ diameter, elevation, nibWidth, nibHeight }` (free-form dimensions, additionalProperties — no OpenAPI/codegen change). A `getOpenings(dims)` normalizer is duplicated in two places and MUST stay in sync:
- frontend: `artifacts/precast-platform/src/lib/openings.ts`
- api-server: `artifacts/api-server/src/utils/engineering.ts` (also re-imported by `routes/elements.ts`)

It prefers `openings[]` when any row has a valid diameter; otherwise it falls back to legacy scalar `openingCount`/`openingDiameter`/`openingElevation`.

**Why:** backward compatibility — old elements only have the scalar fields.
**How to apply:** when migrating legacy → `openings[]` in the form (`generic-element-form.tsx` useFieldArray sync effect), seed BOTH diameter AND elevation (and nib dims) from the legacy scalars, or a normal edit/save silently collapses elevation to 0.

# Per-opening shear nibs + the pickNib fallback rule
Each opening carries its OWN `nibWidth`/`nibHeight`. `getOpenings`' `pickNib(v, fb)` falls back to the legacy SHARED `shearNibWidth`/`shearNibHeight` ONLY when the row leaves the value unset (`undefined`/`null`/`""`). An explicit numeric `0` is honored = "no nib on this opening", and must NOT be overridden by a legacy shared value. (Earlier bug: `n > 0 ? n : fb` swallowed explicit 0.)
**How to apply:** keep both `pickNib` copies identical; clamp negatives to 0 but never treat 0 as missing.

# Shear nib = SOLID RECTANGULAR concrete block/haunch (NOT a thin ring/torus collar)
A nib locally thickens the wall around each pipe; the pipe passes through it. Convention:
- `nibWidth` = projection OUT from the outer wall face (mm), i.e. the block depth along the pipe axis.
- `nibHeight` = concrete margin around the pipe on EACH side → block face (in the wall plane) is a square of side `dia + 2*nibHeight` with a bore of `dia`.
Render/compute only when `dia>0 && nibWidth>0 && nibHeight>0`.

Identical nibs are grouped by `(diameter|nibWidth|nibHeight)` so the schedule/geometry stay compact; quantities scale by group count.

This block must be expressed identically across ALL five surfaces:
1. 3D viewer (`element-overview.tsx`) — boxGeometry block per opening (Circular/Box/Headwall); steel = same block *0.9 wireframe.
2. production drawing (`geometry.ts` buildCircular/buildBox/buildPanel) — plan/elevation rect block (not a collar circle) + per-opening section rects. `pipe_headwall` routes through `buildPanel`; `buildPanel` keeps the legacy end-corbel rect ONLY when there are no circular openings.
3. steel gen (`engineering.ts addShearNib`) — per-group U-bars/L-bars/stirrups/ring. In-plane terms use the block face `dia + 2*nibH` (bars distributed around `barsAround(dia+2*nibH)`, dev ring dia = `dia+2*nibH`); section dims use `nibW` (depth) and `nibH` (margin). Do NOT mix the out-of-plane projection `nibW` into in-plane perimeter/diameter terms.
4. concrete volume (`routes/elements.ts nibCollarVolume`) — per opening = `[(dia+2*nibH)^2 - π*(dia/2)^2] * nibW` (block face area minus bore, times projection).
5. validation (`validateDesign`) — nib-set-but-no-openings is an error; per-opening clash checks.

**Why:** the five surfaces drifted before (collar shown in 3D/drawing but missing or differently-sized in steel/volume is the classic bug).
**How to apply:** any change to nib/opening geometry must be mirrored in all five, keeping zone prefixes "OPENING"/"SHEAR NIB" (3D toggles + validateDesign hasZone depend on them).
