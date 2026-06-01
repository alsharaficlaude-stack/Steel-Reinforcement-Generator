import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, embeddedItemsTable } from "@workspace/db";
import {
  ListEmbeddedItemsParams,
  CreateEmbeddedItemParams,
  CreateEmbeddedItemBody,
  DeleteEmbeddedItemParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/elements/:elementId/embedded-items", async (req, res): Promise<void> => {
  const params = ListEmbeddedItemsParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const items = await db
    .select()
    .from(embeddedItemsTable)
    .where(eq(embeddedItemsTable.elementId, params.data.elementId));
  res.json(items.map((i) => ({ ...i, createdAt: undefined, updatedAt: undefined })));
});

router.post("/elements/:elementId/embedded-items", async (req, res): Promise<void> => {
  const params = CreateEmbeddedItemParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = CreateEmbeddedItemBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [item] = await db
    .insert(embeddedItemsTable)
    .values({ ...parsed.data, elementId: params.data.elementId })
    .returning();
  res.status(201).json({ ...item, createdAt: undefined, updatedAt: undefined });
});

router.delete("/embedded-items/:itemId", async (req, res): Promise<void> => {
  const params = DeleteEmbeddedItemParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [deleted] = await db.delete(embeddedItemsTable).where(eq(embeddedItemsTable.id, params.data.itemId)).returning();
  if (!deleted) {
    res.status(404).json({ error: "Item not found" });
    return;
  }
  res.sendStatus(204);
});

export default router;
