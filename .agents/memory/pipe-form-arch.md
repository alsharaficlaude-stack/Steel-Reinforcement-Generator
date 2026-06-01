---
name: Pipe element form architecture
description: How the comprehensive pipe/jacking_pipe form is structured and wired up
---

When `elementType === "pipe" || "jacking_pipe"`, `new.tsx` renders `PipeElementForm` instead of the generic 3-field grid. The pipe form manages its own `useForm` and calls back `onSubmit(dimensions, meta)` to the parent, which then calls `createElement.mutate`.

All pipe-specific data (pipeType, pipeStandard, pipeClass, wallType, cage details, jointType, liftPoints, etc.) is stored flat in the `dimensions` JSONB column — no schema migration needed.

**Why:** Pipes require 30+ fields across 6 engineering sections; the generic approach would be unusable. JSONB flexibility means we can extend pipe fields without touching OpenAPI or DB schema.

**How to apply:** If extending pipe form fields, add them to `pipeSchema` in `pipe-element-form.tsx` and include them in the `dimensions` object built in `handleSubmit`. The `suggestPipeReinforcement()` function in `engineering.ts` reads cage fields (`c1CircumDia`, `c1LongQty`, etc.) and `cageCount` from dims.

**Key files:**
- `artifacts/precast-platform/src/components/elements/pipe-element-form.tsx`
- `artifacts/precast-platform/src/pages/elements/new.tsx` (isPipeType branch)
- `artifacts/api-server/src/utils/engineering.ts` (suggestPipeReinforcement)
