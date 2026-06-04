---
name: Circular precast element engineering rules
description: Volume/validation conventions for circular precast elements (cone_section frustum, validateDesign lap & distribution).
---

# cone_section volume = frustum shell, taper is opt-in

`calcConcreteDimensions` models `cone_section` as a conical-frustum shell (constant
wall thickness), not a straight annular cylinder. The taper is driven by an optional
free-form `topDiameter` dimension.

**Rule:** when `topDiameter` is absent, default it to `externalDiameter` (→ degenerates
to a cylinder), NOT to `internalDiameter`.

**Why:** defaulting to `internalDiameter` invents an unintended taper whenever the user
leaves `topDiameter` blank, silently underestimating concrete volume/weight. A cone with
no stated taper must match the equivalent OD/ID cylinder volume.

**How to apply:** any new tapered element type should follow the same opt-in pattern —
no taper unless an explicit top dimension is supplied.

# validateDesign rule coverage

`validateDesign(elementType, dims, cover, bars)` must derive checks from the *actual
generated bars*, not just the dims hints:
- Lap = 50×dia compliance: warn when `lapLength(ringDia)` exceeds half the ring
  circumference (π·ID) — ring too small for a proper lap.
- Even circumferential distribution: implied pitch = π·refDia/quantity (inner uses ID,
  outer uses OD); warn when it exceeds MAX_RING_SPACING.
- Opening clash: use the largest actually-generated WALL VERTICAL bar diameter for the
  lap allowance, falling back to `dims.verticalBarDia` only when no such bars exist.

**Why:** auto-selected bar diameters can exceed the dims hint, so dims-only checks are
non-conservative.
