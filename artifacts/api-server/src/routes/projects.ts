import { Router, type IRouter } from "express";
import { eq, inArray, sql } from "drizzle-orm";
import { db, projectsTable, elementsTable, reinforcementTable, liftingDesignsTable, embeddedItemsTable } from "@workspace/db";
import {
  CreateProjectBody,
  GetProjectParams,
  UpdateProjectParams,
  UpdateProjectBody,
  DeleteProjectParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

async function withElementCount(project: typeof projectsTable.$inferSelect) {
  const [row] = await db
    .select({ cnt: sql<number>`count(*)::int` })
    .from(elementsTable)
    .where(eq(elementsTable.projectId, project.id));
  return {
    ...project,
    elementCount: row?.cnt ?? 0,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
  };
}

router.get("/projects", async (_req, res): Promise<void> => {
  const projects = await db.select().from(projectsTable).orderBy(sql`${projectsTable.createdAt} desc`);
  const counts = await db
    .select({ projectId: elementsTable.projectId, cnt: sql<number>`count(*)::int` })
    .from(elementsTable)
    .groupBy(elementsTable.projectId);
  const countMap = new Map(counts.map((r) => [r.projectId, r.cnt]));
  res.json(
    projects.map((p) => ({
      ...p,
      elementCount: countMap.get(p.id) ?? 0,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
    }))
  );
});

router.post("/projects", async (req, res): Promise<void> => {
  const parsed = CreateProjectBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [project] = await db.insert(projectsTable).values(parsed.data).returning();
  res.status(201).json(await withElementCount(project));
});

router.get("/projects/:projectId", async (req, res): Promise<void> => {
  const params = GetProjectParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [project] = await db.select().from(projectsTable).where(eq(projectsTable.id, params.data.projectId));
  if (!project) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  res.json(await withElementCount(project));
});

router.patch("/projects/:projectId", async (req, res): Promise<void> => {
  const params = UpdateProjectParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateProjectBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [project] = await db
    .update(projectsTable)
    .set(parsed.data)
    .where(eq(projectsTable.id, params.data.projectId))
    .returning();
  if (!project) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  res.json(await withElementCount(project));
});

router.delete("/projects/:projectId", async (req, res): Promise<void> => {
  const params = DeleteProjectParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const projectElements = await db
    .select({ id: elementsTable.id })
    .from(elementsTable)
    .where(eq(elementsTable.projectId, params.data.projectId));
  if (projectElements.length > 0) {
    const elementIds = projectElements.map((e) => e.id);
    await db.delete(reinforcementTable).where(inArray(reinforcementTable.elementId, elementIds));
    await db.delete(liftingDesignsTable).where(inArray(liftingDesignsTable.elementId, elementIds));
    await db.delete(embeddedItemsTable).where(inArray(embeddedItemsTable.elementId, elementIds));
    await db.delete(elementsTable).where(eq(elementsTable.projectId, params.data.projectId));
  }
  const [deleted] = await db.delete(projectsTable).where(eq(projectsTable.id, params.data.projectId)).returning();
  if (!deleted) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  res.sendStatus(204);
});

export default router;
