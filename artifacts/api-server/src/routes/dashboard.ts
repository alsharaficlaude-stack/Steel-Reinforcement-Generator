import { Router, type IRouter } from "express";
import { db, projectsTable, elementsTable, reinforcementTable } from "@workspace/db";
import { sql, sum, count } from "drizzle-orm";

const router: IRouter = Router();

router.get("/dashboard/stats", async (req, res): Promise<void> => {
  const [projectCount] = await db.select({ count: count() }).from(projectsTable);
  const [elementCount] = await db.select({ count: count() }).from(elementsTable);

  const [steelAgg] = await db
    .select({ total: sum(reinforcementTable.totalWeight) })
    .from(reinforcementTable);

  const [concreteAgg] = await db
    .select({ total: sum(elementsTable.concreteVolume) })
    .from(elementsTable);

  const elementsByType = await db
    .select({
      elementType: elementsTable.elementType,
      count: count(),
    })
    .from(elementsTable)
    .groupBy(elementsTable.elementType);

  const recentProjects = await db
    .select()
    .from(projectsTable)
    .orderBy(sql`${projectsTable.createdAt} desc`)
    .limit(5);

  const elementCounts = await db
    .select({ projectId: elementsTable.projectId, cnt: count() })
    .from(elementsTable)
    .groupBy(elementsTable.projectId);

  const countMap = new Map(elementCounts.map((r) => [r.projectId, Number(r.cnt)]));

  const recentWithCounts = recentProjects.map((p) => ({
    ...p,
    elementCount: countMap.get(p.id) ?? 0,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  }));

  res.json({
    totalProjects: Number(projectCount.count),
    totalElements: Number(elementCount.count),
    totalSteelWeight: Number(steelAgg.total ?? 0),
    totalConcreteVolume: Number(concreteAgg.total ?? 0),
    elementsByType: elementsByType.map((e) => ({
      elementType: e.elementType,
      count: Number(e.count),
    })),
    recentProjects: recentWithCounts,
  });
});

export default router;
