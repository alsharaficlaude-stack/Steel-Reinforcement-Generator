---
name: Transport Module Design
description: Key design decisions for the Trailer Loading and Transportation Planning module
---

## Coordinate System

Placement coords (stored in DB):
- `x`: metres from trailer **front** edge (0=front, trailerLength=rear)
- `y`: metres from trailer **left** edge (0=left, trailerWidth=right)
- `z`: height above deck in metres (0=on deck, positive=stacked)

Three.js scene mapping (trailer centred at origin):
- `threeX = placement.y + effectiveWidth/2 - trailerWidth/2` (across width)
- `threeY = deckHeight + placement.z + dims.height/2` (up)
- `threeZ = placement.x + effectiveLength/2 - trailerLength/2` (along length)

effectiveDims: rotationDeg=90/270 → swap length and width.

**Why:** Three.js Z is "depth/forward" matching trailer length, X is "horizontal" matching trailer width.

## Drag-and-Drop Pattern

Uses DOM-level `pointermove`/`pointerup` listeners added via a `DragHandler` R3F sub-component:
1. ElementMesh `onPointerDown` → set `dragging` state (id + offsets)
2. `DragHandler` (inside Canvas) uses `useEffect` to attach listeners to `gl.domElement` when `dragging !== null`
3. Handler calls `raycaster.setFromCamera(new THREE.Vector2(nx, ny), camera)` then `raycaster.ray.intersectPlane(deckPlane, target)`
4. Converts intersection back to placement coords, snaps to 0.05m grid, clamps to trailer bounds
5. `window.addEventListener("pointerup", ...)` catches release even if pointer leaves canvas
6. OrbitControls `enabled={!dragging}` to prevent orbit conflict

**Why:** DOM-level listeners sidestep R3F event bubbling issues; pointer capture happens automatically at the OS/browser level.

## Transport Checks (client + server)

Checks run client-side in `transport-checks-panel.tsx` (live, no network) and also server-side at `/api/transport/plans/:planId/checks`.

Key checks: overweight, over-width, over-height, over-length (with overhang), longitudinal CG outside middle 40%, lateral CG offset > 12% of width, AABB overlap detection.

Axle loads: simplified moment equation — rear = totalWeight × cgX / trailerLength.

## Auto-Arrange Algorithm

Server-side (`transport.ts`): sort by footprint area descending, pack in rows (currentX + rowLength, currentY advances per element). If element doesn't fit in remaining width, try rotating 90°. If still too wide, start a new row. Skip elements that exceed trailer length.

## Element Dims Extraction

`extractDims(element)` in `viewer.tsx` maps element types to (length, width, height, weightTonnes). Dimensions stored in DB as mm → divide by 1000 for metres. `totalWeight` stored in kg → divide by 1000 for tonnes.

## Full-Screen Viewer Layout

Uses `-m-8 h-[calc(100vh-64px)]` on the root div to escape the `container mx-auto p-8 max-w-7xl` wrapper applied by AppLayout. This gives a true full-screen experience without changing AppLayout.
