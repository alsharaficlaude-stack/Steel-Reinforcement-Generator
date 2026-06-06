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
A nib locally thickens the wall around each pipe; the pipe passes through it. Convention (engineer-facing, corrected June 2026):
- `nibWidth` = OVERALL block face WIDTH in the wall plane (horizontal/tangential), mm.
- `nibHeight` = OVERALL block face HEIGHT in the wall plane (vertical), mm.
- block face = `nibWidth × nibHeight` with a bore of `dia` through it; the block spans the wall and projects ONE wall thickness past the outer face (depth along pipe axis = `2 × wallThickness`).
- wallThickness: circular = `(OD−ID)/2`; box = `wallThickness`; panel/headwall = `thickness T`.
Render/compute only when `dia>0 && nibWidth>0 && nibHeight>0`.

**Why:** the OLD convention treated `nibHeight` as a per-side margin (`face = dia + 2*nibHeight`) and `nibWidth` as projection depth. Engineers enter nibWidth/nibHeight as the literal overall block W×H, so a Ø700 nib with nibHeight 2200 rendered 5100mm tall — taller than a 2300mm manhole — and the dev ring came out at Ø5100. Do NOT reintroduce `dia + 2*nibHeight` anywhere.

Identical nibs are grouped by `(diameter|nibWidth|nibHeight)` so the schedule/geometry stay compact; quantities scale by group count.

This block must be expressed identically across ALL five surfaces:
1. 3D viewer (`element-overview.tsx`) — boxGeometry block per opening (Circular/Box/Headwall); steel = same block *0.9 wireframe.
2. production drawing (`geometry.ts` buildCircular/buildBox/buildPanel) — plan/elevation rect block (not a collar circle) + per-opening section rects. `pipe_headwall` routes through `buildPanel`; `buildPanel` keeps the legacy end-corbel rect ONLY when there are no circular openings.
3. steel gen (`engineering.ts addShearNib`) — per-group U-bars/L-bars/stirrups/ring. Quantities scale with the block face: `acrossW = round(nibW/spacing)+1` vertical lines, `acrossH = round(nibH/spacing)+1` horizontal lines. The development RING hugs the PIPE: dia = `dia + 2*cover` (NOT the block face). Bar leg dims use `nibW`/`nibH` directly.
4. concrete volume (`routes/elements.ts nibCollarVolume(dims, wallThickness)`) — per opening = `[nibW*nibH - π*(dia/2)^2] * wallThickness` (projecting haunch beyond wall; callers pass circular `wallT=(OD-ID)/2` or box `wt`).
5. validation (`validateDesign`) — nib-set-but-no-openings is an error; per-opening clash checks.

**Why:** the five surfaces drifted before (collar shown in 3D/drawing but missing or differently-sized in steel/volume is the classic bug).
**How to apply:** any change to nib/opening geometry must be mirrored in all five, keeping zone prefixes "OPENING"/"SHEAR NIB" (3D toggles + validateDesign hasZone depend on them).
