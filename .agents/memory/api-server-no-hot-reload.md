---
name: api-server has no hot reload
description: Why server-code edits don't take effect until you restart the api-server workflow.
---

The `api-server` dev workflow runs a build-then-start command, not a watcher. Editing files under `artifacts/api-server/` (routes, utils) does NOT hot-reload — the running process keeps serving the previously built bundle.

**Why:** caused wasted debugging — curl tests returned stale behaviour (volume unchanged, new bars missing, even a 404 on a newly-added route) because the server was still running pre-edit code.

**How to apply:** after ANY edit to api-server source, restart the `artifacts/api-server: API Server` workflow before cur/browser testing. The frontend (Vite) DOES hot-reload, so this only applies to server code.
