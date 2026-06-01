---
name: Settings singleton table
description: How platform-wide settings (company branding + engineering defaults) are stored and prefilled
---

Platform settings live in a single-row `settings` table keyed at `id=1` (company name/logo as base64 data URL, default standard/concrete grade/cover/steel grade).

**Rule:** the read/write path must create the row atomically — `INSERT ... onConflictDoNothing({ target: id })` then re-select. Do NOT do `SELECT then conditional INSERT`.
**Why:** concurrent first-time GET/PUT can both miss the row and race to insert id=1, causing a PK conflict / 500.
**How to apply:** any new singleton-config table should reuse this ensure-then-select pattern.

**Form prefill convention:** new-entity forms (project, element, pipe) prefill engineering defaults from settings via a `useEffect` guarded by `form.formState.isDirty` / `getFieldState(...).isDirty`, so user edits are never clobbered. Pipe form cover is domain-driven (auto-set from pipe standard/class), so only concrete grade is plumbed there, not cover.
