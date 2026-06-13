import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, elementsTable, reinforcementTable, projectsTable, settingsTable } from "@workspace/db";
import { GetBBSParams, GenerateBBSParams } from "@workspace/api-zod";
import { calcBar as calcBarStd, getStandard, STEEL_UNIT_WEIGHT } from "../utils/engineering.js";

const router: IRouter = Router();

/**
 * Resolve the detailing standard for an element: prefer its project's
 * `concreteStandard`, then the global default in settings, then BS8666.
 */
async function resolveStandard(element: typeof elementsTable.$inferSelect): Promise<string> {
  if (element.projectId != null) {
    const [project] = await db.select().from(projectsTable).where(eq(projectsTable.id, element.projectId));
    if (project?.concreteStandard) return project.concreteStandard;
  }
  const [s] = await db.select().from(settingsTable).limit(1);
  return s?.defaultStandard ?? "BS8666";
}

function calcBar(bar: typeof reinforcementTable.$inferSelect, standardKey: string) {
  const A = bar.dimensionA ?? 0;
  const B = bar.dimensionB ?? 0;
  const C = bar.dimensionC ?? 0;
  const D = bar.dimensionD ?? 0;
  const d = bar.diameter;
  const qty = bar.quantity ?? 1;

  // Recompute per BS8666 from dimensions; fall back to any stored cut length
  // (e.g. a manually entered value) when dimensions are unavailable.
  const calc = calcBarStd({
    diameter: d,
    quantity: qty,
    shapeCode: bar.shapeCode,
    dimensionA: A,
    dimensionB: B,
    dimensionC: C,
    dimensionD: D,
  }, standardKey);

  const dims = { dimensionA: A || null, dimensionB: B || null, dimensionC: C || null, dimensionD: D || null };

  // Dimension A is required to compute any shape. When it is present, trust the
  // BS8666 recompute in full — its cut length is scheduled to the 25mm increment
  // while length/weight retain the precise centre-line value.
  if (A > 0) {
    return {
      cutLength: calc.cutLength,
      totalLength: calc.totalLength,
      unitWeight: calc.unitWeight,
      totalWeight: calc.totalWeight,
      ...dims,
    };
  }

  // No usable dimensions: keep any manually-entered stored cut length so a
  // partially-specified bar's value isn't overwritten by the guard path.
  const stored = bar.cutLength ?? 0;
  const cutLength = stored > 0 ? stored : calc.cutLength;
  const unitWeight = STEEL_UNIT_WEIGHT[d] ?? (d ** 2 * 0.00617);
  const totalLengthM = (cutLength / 1000) * qty;
  const totalWeight = totalLengthM * unitWeight;

  return {
    cutLength: Number(cutLength.toFixed(1)),
    totalLength: Number(totalLengthM.toFixed(3)),
    unitWeight: Number(unitWeight.toFixed(4)),
    totalWeight: Number(totalWeight.toFixed(3)),
    ...dims,
  };
}

function buildBBS(element: typeof elementsTable.$inferSelect, bars: typeof reinforcementTable.$inferSelect[], standardKey: string) {
  const steelByDiameterMap = new Map<number, { totalLength: number; totalWeight: number; barCount: number }>();
  let totalWeight = 0;
  let totalLength = 0;

  const rows = bars.map((bar) => {
    const calcs = calcBar(bar, standardKey);
    totalWeight += calcs.totalWeight;
    totalLength += calcs.totalLength;

    const existing = steelByDiameterMap.get(bar.diameter) ?? { totalLength: 0, totalWeight: 0, barCount: 0 };
    steelByDiameterMap.set(bar.diameter, {
      totalLength: existing.totalLength + calcs.totalLength,
      totalWeight: existing.totalWeight + calcs.totalWeight,
      barCount: existing.barCount + (bar.quantity ?? 1),
    });

    return {
      barMark: bar.barMark,
      element: bar.zone ?? bar.barType ?? "MAIN",
      barType: bar.barType ?? "main",
      diameter: bar.diameter,
      shapeCode: bar.shapeCode,
      quantity: bar.quantity,
      noOfBars: bar.quantity,
      total: bar.quantity,
      cutLength: calcs.cutLength,
      dimensionA: calcs.dimensionA,
      dimensionB: calcs.dimensionB,
      dimensionC: calcs.dimensionC,
      dimensionD: calcs.dimensionD,
      totalLength: calcs.totalLength,
      unitWeight: calcs.unitWeight,
      totalWeight: calcs.totalWeight,
      remarks: bar.notes ?? null,
    };
  });

  return {
    elementId: element.id,
    elementName: element.name,
    standard: getStandard(standardKey).key,
    rows,
    summary: {
      totalWeight: Number(totalWeight.toFixed(2)),
      totalLength: Number(totalLength.toFixed(2)),
      byDiameter: Array.from(steelByDiameterMap.entries()).map(([diameter, data]) => ({
        diameter,
        totalLength: Number(data.totalLength.toFixed(2)),
        totalWeight: Number(data.totalWeight.toFixed(2)),
        barCount: data.barCount,
      })),
    },
    generatedAt: new Date().toISOString(),
  };
}

router.get("/elements/:elementId/bbs", async (req, res): Promise<void> => {
  const params = GetBBSParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [element] = await db.select().from(elementsTable).where(eq(elementsTable.id, params.data.elementId));
  if (!element) {
    res.status(404).json({ error: "Element not found" });
    return;
  }
  const bars = await db.select().from(reinforcementTable).where(eq(reinforcementTable.elementId, element.id)).orderBy(reinforcementTable.barMark);
  const standardKey = await resolveStandard(element);
  res.json(buildBBS(element, bars, standardKey));
});

router.post("/elements/:elementId/bbs/generate", async (req, res): Promise<void> => {
  const params = GenerateBBSParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [element] = await db.select().from(elementsTable).where(eq(elementsTable.id, params.data.elementId));
  if (!element) {
    res.status(404).json({ error: "Element not found" });
    return;
  }
  const bars = await db.select().from(reinforcementTable).where(eq(reinforcementTable.elementId, element.id)).orderBy(reinforcementTable.barMark);
  const standardKey = await resolveStandard(element);
  res.json(buildBBS(element, bars, standardKey));
});

export default router;
