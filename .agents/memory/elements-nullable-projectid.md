---
name: elementsTable projectId nullable
description: elementsTable.projectId was changed to nullable to support standalone elements (not associated with any project).
---
## Rule
`elementsTable.projectId` is `integer("project_id")` with no `.notNull()`. Elements can exist without a project (standalone elements).

**Why:** Standalone elements are a valid product concept — an element may be created and worked on without being tied to a project. Making projectId notNull forces callers to always provide a project.

**How to apply:** When inserting an element without a project, spread `...(projectId != null ? { projectId } : {})` — do NOT pass `projectId: null` as Drizzle's insert type after DB push may still require the value to match the column type. After the schema is nullable, Drizzle's inferred InsertElement.projectId becomes `number | undefined | null`.
