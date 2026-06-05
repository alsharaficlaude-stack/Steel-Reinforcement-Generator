---
name: Transport viewer shapes & dimension keys
description: How the transport 3D silhouettes are sized/shaped, and the extractDims key mismatch gotcha
---

# Transport viewer geometry

The trailer 3D viewer renders a type-aware silhouette per element. There are two independent inputs:

1. **Bounding box (load math)** — `extractDims(el)` in `pages/transport/viewer.tsx` returns `{length,width,height,weightTonnes}`. This drives placement, rotation, stacking, collision, CG and axle checks. Treat it as the load model; do not couple visual-only refinements to it.
2. **Shape params (visual only)** — `extractShapeParams(el)` returns an optional `shape` object stored on the placement and consumed by `buildGeometry(...sp)` in `components/transport/trailer-viewer-3d.tsx`. Carries real proportions: `taperRatio` (cone_section top/base), `wallThickness` (u_drain), `flangeThickness` (double_tee). Each branch clamps the value and falls back to the old fixed-percentage approximation when absent. PlacedElement.shape is also in `openapi.yaml` + server `transport.ts` type.

**Why:** keeps the truck view readable/accurate without changing the load calculations.

## Gotcha: extractDims reads stale short keys

`extractDims` switch reads short dimension keys (`d.L`, `d.B`, `d.D`, `d.W`, `d.H`, `d.t`) for many types, but the element forms (`components/elements/generic-element-form.tsx`, see `getRelevantFields`) actually persist **long** keys (`length`, `width`, `height`, `thickness`, `externalDiameter`, `internalWidth`, `wallThickness`, …). So cone_section, u_drain, l_wall, box_culvert and the chamber family fall back to default bounding-box sizes in the viewer — their on-trailer size and CG/axle math use placeholders, not real dimensions.

**How to apply:** when reading element dimensions anywhere new, get the authoritative key per type from `getRelevantFields` in `generic-element-form.tsx`, not from `extractDims`. `extractShapeParams` already uses the correct long keys.
