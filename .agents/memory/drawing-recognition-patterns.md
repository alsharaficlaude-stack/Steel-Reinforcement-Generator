---
name: Drawing recognition route patterns
description: Pitfalls found while implementing the multer + DWG/DXF/IFC flow in the drawing-recognition route.
---
## Rule
The multer `fileFilter` must pass ALL extensions through (including .dwg/.dxf/.ifc/.rvt). The route handler checks the extension explicitly and returns a 422 with a friendly message. Rejecting in the fileFilter causes a generic 500 rather than a structured JSON error.

## PDF parse
Use `pdf-parse@1.1.1` (not v2.x which needs DOM APIs). Import via `createRequire(import.meta.url)`. Empty PDF text → 422 "Scanned PDF detected".

**Why:** multer errors bypass Express error handling middleware and the route cannot return a structured JSON body if the file was rejected at filter time.

**How to apply:** Always `cb(null, true)` in fileFilter, then check extensions/mimetypes inside the route body.
