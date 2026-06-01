# PrecastOS — AI-Powered Precast Engineering Platform

A professional web-based engineering platform for precast concrete manufacturers, consultants, and structural engineers. Automatically generates Bar Bending Schedules, production drawings, 3D reinforcement models, lifting designs, and engineering reports for all precast element types.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080)
- `pnpm --filter @workspace/precast-platform run dev` — run the frontend (port 25511)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React + Vite, Tailwind CSS, shadcn/ui, React Three Fiber (3D viewer)
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `lib/api-spec/openapi.yaml` — single source of truth for all API contracts
- `lib/db/src/schema/` — Drizzle table definitions (projects, elements, reinforcement, lifting, embedded_items)
- `artifacts/api-server/src/routes/` — Express route handlers (dashboard, projects, elements, reinforcement, bbs, lifting, embedded-items, ai)
- `artifacts/precast-platform/src/` — React frontend
- `lib/api-client-react/src/generated/` — generated React Query hooks
- `lib/api-zod/src/generated/` — generated Zod validation schemas

## Architecture decisions

- Contract-first OpenAPI: all endpoints defined in `openapi.yaml` before implementation; codegen produces typed hooks and Zod schemas
- BBS calculations performed server-side per BS8666 shape code formulas (cut length, bend allowances, unit weight)
- Material takeoff is computed on-demand from element dimensions + reinforcement records; not stored
- AI element parsing uses rule-based NLP (no API key required) — extracts dimensions from natural language descriptions
- 3D viewer uses React Three Fiber with lazy-loaded concrete geometry and reinforcement cages

## Product

- 18 supported precast element types (beam, column, slab, hollow core slab, double tee, wall panel, sandwich panel, staircase, pile, pipe, jacking pipe, box culvert, manhole ring, manhole base, U-drain, L-wall, tunnel segment, custom)
- Bar Bending Schedule generation per BS8666 with shape code sketches
- Lifting design calculations (anchor loads, sling forces, safety checks)
- 3D reinforcement viewer (rotate, pan, zoom, concrete toggle)
- AI assistant — natural language to element specification
- Embedded item tracking (ferrules, lifting anchors, threaded inserts, etc.)

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- After changing `openapi.yaml`, always run `pnpm --filter @workspace/api-spec run codegen` before touching route or frontend code
- `pnpm --filter @workspace/db run push` must be run after any schema changes
- BBS shape code calculations are in `artifacts/api-server/src/routes/bbs.ts` and `reinforcement.ts`
- Three.js packages (`@react-three/fiber`, `@react-three/drei`, `three`) are in `artifacts/precast-platform/package.json` as regular dependencies

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
