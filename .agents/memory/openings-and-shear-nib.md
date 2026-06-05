---
name: Openings & shear-nib modeling
description: How pipe penetrations (openings) and shear nibs must be modeled consistently across all five surfaces.
---

# Per-opening data model
Openings are a list of `{ diameter, elevation }` (free-form dimensions, additionalProperties — no OpenAPI/codegen change). A `getOpenings(dims)` normalizer is duplicated in two places and MUST stay in sync:
- frontend: `artifacts/precast-platform/src/lib/openings.ts`
- api-server: `artifacts/api-server/src/utils/engineering.ts` (also re-imported by `routes/elements.ts`)

It prefers `openings[]` when any row has a valid diameter; otherwise it falls back to legacy scalar `openingCount`/`openingDiameter`/`openingElevation`.

**Why:** backward compatibility — old elements only have the scalar fields.
**How to apply:** when migrating legacy → `openings[]` in the form (`generic-element-form.tsx` useFieldArray sync effect), seed BOTH diameter AND elevation from the legacy scalars, or a normal edit/save silently collapses elevation to 0.

# Shear nib = collar around each penetration (NOT an internal ledge/end corbel)
A real shear nib is a concrete collar/haunch wrapping each pipe opening. `hasNib` therefore requires openings present. This must be expressed identically across ALL of:
1. 3D viewer (`element-overview.tsx`) — torus collar + nib steel collar rings per opening
2. production drawing (`geometry.ts`) — collar ring around each circular opening; `buildPanel` keeps the legacy end-corbel rect ONLY when there are no circular openings. `pipe_headwall` routes through `buildPanel` (not BOX/CIRCULAR).
3. steel gen (`engineering.ts` `addShearNib`/`addOpenings`) — per-opening collar rings; returns early if openings empty
4. concrete volume (`routes/elements.ts` `nibCollarVolume`) — per collar ≈ π·(openingDia + nibW)·nibW·nibH (rectangular-section torus), added for circular + box/headwall
5. validation (`validateDesign`) — nib-set-but-no-openings is an error; opening clash checks iterate per opening

**Why:** the five surfaces drifted before; a collar shown in 3D/drawing but missing from volume/steel is the classic inconsistency bug.
**How to apply:** any change to nib or opening geometry must be mirrored in all five, keeping zone prefixes "OPENING"/"SHEAR NIB" (3D toggles + validateDesign hasZone depend on them).
