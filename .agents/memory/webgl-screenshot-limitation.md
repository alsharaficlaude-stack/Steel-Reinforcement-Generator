---
name: 3D viewers can't be screenshot-verified (no WebGL)
description: The screenshot tool's headless browser has no WebGL, so React Three Fiber / Three.js viewers render a fallback message instead of the scene.
---

# 3D (R3F/Three.js) viewers can't be visually verified via the screenshot tool

The app-preview screenshot tool runs in a headless browser **without WebGL**.
Any React Three Fiber / Three.js canvas will show its WebGL-unavailable fallback
(e.g. "3D viewer requires WebGL support") instead of the rendered scene.

**Why:** the precast-platform viewers (element 3D viewer, transport trailer
viewer) guard on a `canUseWebGL()` check and render a fallback div when WebGL is
missing — which is always the case under the screenshot tool.

**How to apply:** don't treat the WebGL fallback in a screenshot as a bug. To
verify 3D work, rely on: typecheck, the deterministic geometry math, and the
surrounding non-WebGL UI/data (e.g. transport checks panel: CG, axle loads,
transport L/W/H, utilization are computed server-side from bounding boxes and DO
render, so they confirm placements/data are intact).
