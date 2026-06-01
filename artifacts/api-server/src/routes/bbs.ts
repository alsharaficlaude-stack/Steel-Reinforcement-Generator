import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, elementsTable, reinforcementTable } from "@workspace/db";
import { GetBBSParams, GenerateBBSParams } from "@workspace/api-zod";

const router: IRouter = Router();

const STEEL_UNIT_WEIGHT: Record<number, number> = {
  6: 0.222, 8: 0.395, 10: 0.617, 12: 0.888, 16: 1.579, 20: 2.466,
  25: 3.854, 32: 6.313, 40: 9.865,
};

function calcBar(bar: typeof reinforcementTable.$inferSelect) {
  const A = bar.dimensionA ?? 0;
  const B = bar.dimensionB ?? 0;
  const C = bar.dimensionC ?? 0;
  const D = bar.dimensionD ?? 0;
  const code = String(bar.shapeCode).padStart(2, "0");
  const d = bar.diameter;
  let cutLength = bar.cutLength ?? 0;

  if (!cutLength) {
    if (code === "00" || code === "01") cutLength = A;
    else if (code === "11") cutLength = A + B + 16 * d;
    else if (code === "21") cutLength = A + B + C + 16 * d;
    else if (code === "25" || code === "26") cutLength = A + 2 * B + 16 * d;
    else if (code === "32" || code === "33") cutLength = 2 * (A + B) + 24 * d;
    else if (code === "41" || code === "51") cutLength = A + B + C + D + 24 * d;
    else if (code === "60" || code === "98" || code === "99") cutLength = Math.PI * A;
    else cutLength = A + B + C + D;
  }

  const unitWeight = STEEL_UNIT_WEIGHT[d] ?? (d ** 2 * 0.00617);
  const qty = bar.quantity ?? 1;
  const totalLengthM = (cutLength / 1000) * qty;
  const totalWeight = totalLengthM * unitWeight;

  return {
    cutLength: Number(cutLength.toFixed(1)),
    totalLength: Number(totalLengthM.toFixed(3)),
    unitWeight: Number(unitWeight.toFixed(4)),
    totalWeight: Number(totalWeight.toFixed(3)),
    dimensionA: A || null,
    dimensionB: B || null,
    dimensionC: C || null,
    dimensionD: D || null,
  };
}

function buildBBS(element: typeof elementsTable.$inferSelect, bars: typeof reinforcementTable.$inferSelect[]) {
  const steelByDiameterMap = new Map<number, { totalLength: number; totalWeight: number; barCount: number }>();
  let totalWeight = 0;
  let totalLength = 0;

  const rows = bars.map((bar) => {
    const calcs = calcBar(bar);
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
    };
  });

  return {
    elementId: element.id,
    elementName: element.name,
    standard: "BS8666",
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
  res.json(buildBBS(element, bars));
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
  res.json(buildBBS(element, bars));
});

export default router;
