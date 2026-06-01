import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, reinforcementTable } from "@workspace/db";
import {
  ListReinforcementParams,
  CreateReinforcementBarParams,
  CreateReinforcementBarBody,
  UpdateReinforcementBarParams,
  UpdateReinforcementBarBody,
  DeleteReinforcementBarParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

const STEEL_UNIT_WEIGHT: Record<number, number> = {
  6: 0.222, 8: 0.395, 10: 0.617, 12: 0.888, 16: 1.579, 20: 2.466,
  25: 3.854, 32: 6.313, 40: 9.865,
};

function calcBar(data: {
  diameter: number;
  quantity: number;
  shapeCode: string;
  dimensionA?: number | null;
  dimensionB?: number | null;
  dimensionC?: number | null;
  dimensionD?: number | null;
  spacing?: number | null;
}) {
  const { diameter, quantity, shapeCode } = data;
  const A = data.dimensionA ?? 0;
  const B = data.dimensionB ?? 0;
  const C = data.dimensionC ?? 0;
  const D = data.dimensionD ?? 0;

  // Calculate cut length based on shape code (BS 8666 approximations)
  let cutLength = 0;
  const code = String(shapeCode).padStart(2, "0");

  if (code === "00" || code === "01") {
    cutLength = A;
  } else if (code === "11") {
    cutLength = A + B + 16 * diameter;
  } else if (code === "21") {
    cutLength = A + B + C + 16 * diameter;
  } else if (code === "25" || code === "26") {
    // U-bar / staple
    cutLength = A + 2 * B + 16 * diameter;
  } else if (code === "32" || code === "33") {
    // Rectangular closed link
    cutLength = 2 * (A + B) + 24 * diameter;
  } else if (code === "41" || code === "51") {
    cutLength = A + B + C + D + 24 * diameter;
  } else if (code === "60") {
    // Ring - circumference
    cutLength = Math.PI * A + 24 * diameter;
  } else if (code === "98" || code === "99") {
    // Circular ring
    cutLength = Math.PI * A;
  } else {
    // Default: sum all dims
    cutLength = A + B + C + D;
  }

  const unitWeight = STEEL_UNIT_WEIGHT[diameter] ?? (diameter ** 2 * 0.00617);
  const totalLengthM = (cutLength / 1000) * quantity;
  const totalWeight = totalLengthM * unitWeight;

  return {
    cutLength: Number(cutLength.toFixed(1)),
    totalLength: Number(totalLengthM.toFixed(3)),
    unitWeight: Number(unitWeight.toFixed(4)),
    totalWeight: Number(totalWeight.toFixed(3)),
  };
}

function formatBar(bar: typeof reinforcementTable.$inferSelect) {
  return {
    ...bar,
    createdAt: undefined,
    updatedAt: undefined,
  };
}

router.get("/elements/:elementId/reinforcement", async (req, res): Promise<void> => {
  const params = ListReinforcementParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const bars = await db
    .select()
    .from(reinforcementTable)
    .where(eq(reinforcementTable.elementId, params.data.elementId))
    .orderBy(reinforcementTable.barMark);
  res.json(bars.map(formatBar));
});

router.post("/elements/:elementId/reinforcement", async (req, res): Promise<void> => {
  const params = CreateReinforcementBarParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = CreateReinforcementBarBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const calcs = calcBar(parsed.data);
  const [bar] = await db
    .insert(reinforcementTable)
    .values({ ...parsed.data, elementId: params.data.elementId, ...calcs })
    .returning();
  res.status(201).json(formatBar(bar));
});

router.patch("/reinforcement/:barId", async (req, res): Promise<void> => {
  const params = UpdateReinforcementBarParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateReinforcementBarBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  // Get existing bar to recalc
  const [existing] = await db.select().from(reinforcementTable).where(eq(reinforcementTable.id, params.data.barId));
  if (!existing) {
    res.status(404).json({ error: "Bar not found" });
    return;
  }
  const merged = { ...existing, ...parsed.data };
  const calcs = calcBar(merged);
  const [bar] = await db
    .update(reinforcementTable)
    .set({ ...parsed.data, ...calcs })
    .where(eq(reinforcementTable.id, params.data.barId))
    .returning();
  res.json(formatBar(bar));
});

router.delete("/reinforcement/:barId", async (req, res): Promise<void> => {
  const params = DeleteReinforcementBarParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [deleted] = await db.delete(reinforcementTable).where(eq(reinforcementTable.id, params.data.barId)).returning();
  if (!deleted) {
    res.status(404).json({ error: "Bar not found" });
    return;
  }
  res.sendStatus(204);
});

export default router;
