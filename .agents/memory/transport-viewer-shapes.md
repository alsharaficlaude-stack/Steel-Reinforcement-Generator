---
name: Transport viewer shapes & dimension keys
description: How the transport 3D silhouettes are sized/shaped, and the long-vs-short dimension-key convention
---

# Transport viewer geometry
The trailer 3D viewer renders a type-aware silhouette per element from two independent inputs:
1. **Bounding box (load math)** — `extractDims(el)` in `pages/transport/viewer.tsx` → `{length,width,height,weightTonnes}`. Drives placement, rotation, stacking, collision, CG and axle checks. Treat it as the load model; do not couple visual-only refinements to it.
2. **Shape params (visual only)** — `extractShapeParams(el)` → optional `shape` object consumed by `buildGeometry(...)` in `components/transport/trailer-viewer-3d.tsx`. Carries real proportions (taper/wall/flange) and clamps with a fixed-percentage fallback. `PlacedElement.shape` is also in `openapi.yaml` + server `transport.ts`.

**Why:** keeps the truck view readable/accurate without changing the load calculations.

# Dimension keys: forms persist LONG keys; read long-first
Element forms (`generic-element-form.tsx` `getRelevantFields`) persist canonical LONG keys (`length`, `width`, `height`, `thickness`, `externalDiameter`, `internalWidth`, `internalHeight`, `wallThickness`, `baseThickness`, `topSlabThickness`, …). Older records may still hold short keys (`L`,`B`,`D`,`W`,`H`,`t`). Any code reading element dimensions must prefer the long key and fall back to short. `extractDims` and `extractShapeParams` both do this via a `pick(...keys)` helper.

For chamber/box families, the silhouette wants OUTER dims computed from internals: box/rect chamber `outerWidth = internalWidth + 2*wallThickness`, `outerHeight = internalHeight + topSlab + bottom/baseThickness`; circular chambers (`manhole_ring/base`, `cone_section`, `catch_pit`, `chamber`) `length=width=externalDiameter`, `height = height(+baseThickness for base types)`.

**How to apply:** when reading element dimensions anywhere new, get the authoritative key per type from `getRelevantFields`, not from guessed short keys; compute outer dims for hollow chamber/box types rather than reading a single stored outer dim.
