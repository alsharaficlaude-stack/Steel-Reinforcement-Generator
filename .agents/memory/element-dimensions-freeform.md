---
name: ElementDimensions free-form + reinforcement provenance
description: Why ElementDimensions is a free-form object, and how dimension edits interact with reinforcement
---

ElementDimensions in `lib/api-spec/openapi.yaml` is intentionally `type: object` + `additionalProperties: true` with NO `properties:` block.

**Why:** Dimensions are polymorphic — a beam has ~3 keys, a pipe has ~40 (wallType, cageCount, c1*/c2*/c3* cage params, pipeStandard, pipeClass, etc.). If you list `properties:`, orval generates a strict `zod.object({...})` WITHOUT passthrough even when `additionalProperties: true` is also set — so every unlisted key is silently stripped on create AND update. That made cageCount always default to 1, so double/triple cages never persisted and the 3D viewer/BBS only ever showed a single cage.

**How to apply:** Keep ElementDimensions free-form so it codegens to `zod.record(zod.string(), zod.unknown())` (passthrough). Do the same for any genuinely polymorphic JSON bag. After editing the spec, run `pnpm --filter @workspace/api-spec run codegen`.

**Reinforcement provenance:** The reinforcement table has an `isAuto` flag (default true; manual POST sets false). When an element's dimensions actually change, regeneration deletes ONLY `isAuto=true` bars and reinserts fresh suggestions — manual bars are preserved. Compare old vs new dims with an order-independent stringify so metadata-only saves don't trigger regeneration.

**Canonical dimension key names:** Because dimensions are free-form, any consumer (drawing geometry, 3D viewer, BBS) must read the EXACT key names the input form writes — there is no schema to validate against. The authoritative list of per-element-type keys lives in `artifacts/precast-platform/src/components/elements/generic-element-form.tsx` (Zod shape + field lists). Real gotchas: nibs are `shearNibWidth`/`shearNibHeight` (NOT `nibWidth`/`nibHeight`); vertical bar spacing is `verticalBarSpacing`. Guessing a plausible-but-wrong key silently renders nothing (num() returns 0 → feature invisible). Grep the form before reading a dimension key.
