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
import { calcBar } from "../utils/engineering.js";

const router: IRouter = Router();

function formatBar(bar: typeof reinforcementTable.$inferSelect) {
  return {
    ...bar,
    isAuto: undefined,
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
    .values({ ...parsed.data, elementId: params.data.elementId, isAuto: false, ...calcs })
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
