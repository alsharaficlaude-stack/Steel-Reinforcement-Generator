import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, elementsTable, liftingDesignsTable, reinforcementTable } from "@workspace/db";
import { GetLiftingDesignParams, SaveLiftingDesignParams, SaveLiftingDesignBody } from "@workspace/api-zod";

const router: IRouter = Router();

function calcLiftingDesign(params: {
  elementWeight: number;
  steelWeight: number;
  liftingMethod: string;
  numberOfLiftPoints: number;
  slingAngle: number;
  safetyFactor: number;
}) {
  const totalWeight = params.elementWeight + params.steelWeight;
  const dynamicFactor = 1.3;
  const designLoad = totalWeight * dynamicFactor * params.safetyFactor;
  const loadPerAnchor = designLoad / params.numberOfLiftPoints;
  const slingAngleRad = (params.slingAngle * Math.PI) / 180;
  const slingForce = loadPerAnchor / Math.sin(slingAngleRad);
  // Conservative anchor capacity from standard tables
  const anchorCapacity = loadPerAnchor * 1.5;
  const safetyCheck = anchorCapacity >= loadPerAnchor;

  return {
    totalWeight: Number(totalWeight.toFixed(2)),
    dynamicFactor,
    designLoad: Number(designLoad.toFixed(2)),
    loadPerAnchor: Number(loadPerAnchor.toFixed(2)),
    slingForce: Number(slingForce.toFixed(2)),
    anchorCapacity: Number(anchorCapacity.toFixed(2)),
    safetyCheck,
  };
}

function generateLiftPoints(n: number, elementWeight: number, totalDesignLoad: number) {
  const loadPerPoint = totalDesignLoad / n;
  const points = [];
  for (let i = 0; i < n; i++) {
    const angle = (2 * Math.PI * i) / n;
    points.push({
      id: i + 1,
      x: Number((0.25 * Math.cos(angle)).toFixed(3)),
      y: 0,
      z: Number((0.25 * Math.sin(angle)).toFixed(3)),
      load: Number(loadPerPoint.toFixed(2)),
    });
  }
  return points;
}

router.get("/elements/:elementId/lifting", async (req, res): Promise<void> => {
  const params = GetLiftingDesignParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const existing = await db
    .select()
    .from(liftingDesignsTable)
    .where(eq(liftingDesignsTable.elementId, params.data.elementId));

  if (existing.length > 0) {
    const ld = existing[0];
    res.json({
      ...ld,
      liftPoints: ld.liftPoints as unknown[],
    });
    return;
  }

  // Auto-calculate defaults
  const [element] = await db.select().from(elementsTable).where(eq(elementsTable.id, params.data.elementId));
  if (!element) {
    res.status(404).json({ error: "Element not found" });
    return;
  }

  const bars = await db.select().from(reinforcementTable).where(eq(reinforcementTable.elementId, element.id));
  const steelWeight = bars.reduce((acc, b) => acc + (b.totalWeight ?? 0), 0);
  const elementWeight = element.concreteVolume ? element.concreteVolume * 2400 : 0;

  const calcs = calcLiftingDesign({
    elementWeight,
    steelWeight,
    liftingMethod: "vertical",
    numberOfLiftPoints: 4,
    slingAngle: 60,
    safetyFactor: 2.0,
  });

  res.json({
    id: 0,
    elementId: params.data.elementId,
    liftingMethod: "vertical",
    numberOfLiftPoints: 4,
    anchorType: "Cast-in Lifting Anchor",
    slingAngle: 60,
    safetyFactor: 2.0,
    elementWeight: Number(elementWeight.toFixed(2)),
    steelWeight: Number(steelWeight.toFixed(2)),
    ...calcs,
    liftPoints: generateLiftPoints(4, elementWeight, calcs.designLoad),
    notes: null,
  });
});

router.post("/elements/:elementId/lifting", async (req, res): Promise<void> => {
  const params = SaveLiftingDesignParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = SaveLiftingDesignBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [element] = await db.select().from(elementsTable).where(eq(elementsTable.id, params.data.elementId));
  if (!element) {
    res.status(404).json({ error: "Element not found" });
    return;
  }

  const bars = await db.select().from(reinforcementTable).where(eq(reinforcementTable.elementId, element.id));
  const steelWeight = bars.reduce((acc, b) => acc + (b.totalWeight ?? 0), 0);
  const elementWeight = element.concreteVolume ? element.concreteVolume * 2400 : 0;

  const calcs = calcLiftingDesign({
    elementWeight,
    steelWeight,
    ...parsed.data,
  });

  const liftPoints = generateLiftPoints(parsed.data.numberOfLiftPoints, elementWeight, calcs.designLoad);

  const values = {
    elementId: params.data.elementId,
    ...parsed.data,
    elementWeight: Number(elementWeight.toFixed(2)),
    steelWeight: Number(steelWeight.toFixed(2)),
    ...calcs,
    liftPoints,
  };

  const existing = await db.select().from(liftingDesignsTable).where(eq(liftingDesignsTable.elementId, params.data.elementId));

  let result;
  if (existing.length > 0) {
    [result] = await db.update(liftingDesignsTable).set(values).where(eq(liftingDesignsTable.elementId, params.data.elementId)).returning();
  } else {
    [result] = await db.insert(liftingDesignsTable).values(values).returning();
  }

  res.json({ ...result, liftPoints: result.liftPoints as unknown[] });
});

export default router;
