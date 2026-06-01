---
name: Frontend patterns — wouter + shadcn Select
description: Key runtime patterns for the precast-platform React frontend.
---
## Router
App uses `wouter` (not react-router-dom). Navigation pattern:
```ts
const [, setLocation] = useLocation();
setLocation("/path");
```
For links use `<Link href="/path">` from wouter.

## Projects hook
`useListProjects()` from `@workspace/api-client-react` — returns data directly (not `data.data`).
```ts
const { data: projects = [] } = useListProjects();
```

## shadcn Select
`<SelectItem value="">` is a runtime error — shadcn forbids empty string values.
Use a sentinel like `"none"` and check `value !== "none"` before using the value.

**Why:** shadcn Select uses the value prop as a key internally; empty string clears the selection and triggers a runtime error overlay in development.
