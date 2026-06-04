---
name: 3D viewer component toggles
description: How element-overview.tsx maps engine reinforcement zones to independent visibility groups.
---

# 3D viewer reinforcement-group toggles

`element-overview.tsx` exposes one independent visibility toggle per reinforcement
component group via a single `Vis` object: `concrete, main, rings, base, nib,
openings, lifting, embedded`. A `GROUPS` array (key/label/color) is the single
source for both the toggle panel and the legend — add a group there, not ad hoc.

**Bar-group → toggle mapping (keep consistent across every model):**
- verticals / longitudinal / `WALL * VERTICAL` / main bars → `vis.main` (orange)
- rings / links / stirrups / `WALL * RING` / circumferential / distribution → `vis.rings` (blue)
- `BASE *` zones → `vis.base` (green)
- `SHEAR NIB *` zones → `vis.nib` (violet)
- `OPENING *` zones → `vis.openings` (pink)
- `LIFTING *` zones → `vis.lifting` (yellow)

**Why:** each group must toggle *independently*; coupling two groups in one gate
(e.g. `vis.rings || vis.base`) is a review-blocking bug. Code review caught exactly
this in `LWallModel` — its base horizontal bars must gate on `vis.base` alone.

**How to apply:** when adding/editing any element model, gate every mesh by its
single owning group. Concrete shells/voids gate on `vis.concrete`. `RebarMesh`
takes `showA`/`showB` so a two-direction mat can route each direction to its
correct group (e.g. slab: showA=main, showB=rings; wall: showA=rings, showB=main).

**Element-type routing:** circular chamber family (chamber, catch_pit,
cone_section, manhole_ring, manhole_base) → `ChamberModel` (inner+outer cages,
base, nib, opening voids+trimmers, lifting). rectangular_utility_chamber →
`BoxChamberModel` (incl. side-wall opening voids+trimmers). pipe_headwall →
`HeadwallModel`. `DefaultModel` (plain box) is only for truly custom elements.

**Embedded items:** `EmbeddedMarkers` fetches via `useListEmbeddedItems` and draws
octahedron markers colored by `itemType`; positions are mm in element-local coords
scaled by `getScale`, falling back to a top ring when positionX/Y/Z are null.
