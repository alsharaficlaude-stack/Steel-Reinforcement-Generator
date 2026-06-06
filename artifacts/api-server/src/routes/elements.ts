import { Router, type IRouter } from "express";
import { eq, and, sql } from "drizzle-orm";
import { db, elementsTable, projectsTable, reinforcementTable, liftingDesignsTable, embeddedItemsTable } from "@workspace/db";
import {
  ListElementsParams,
  CreateElementParams,
  CreateElementBody,
  CreateStandaloneElementBody,
  GetElementParams,
  UpdateElementParams,
  UpdateElementBody,
  DeleteElementParams,
  GetMaterialTakeoffParams,
} from "@workspace/api-zod";
import { STEEL_UNIT_WEIGHT, calcBar, suggestReinforcement, getOpenings } from "../utils/engineering.js";

const router: IRouter = Router();

// Order-independent stringify so dimension comparison is stable regardless of
// JSON key ordering between the stored value and the incoming payload.
function stableStringify(value: unknown): string {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const obj = value as Record<string, unknown>;
    return (
      "{" +
      Object.keys(obj)
        .sort()
        .map((k) => JSON.stringify(k) + ":" + stableStringify(obj[k]))
        .join(",") +
      "}"
    );
  }
  return JSON.stringify(value);
}

// Extra concrete volume of the shear-nib blocks (haunches) that locally thicken
// the wall around each pipe penetration. Each block face (in the wall plane) is
// nibWidth (wide) × nibHeight (tall) — the overall block dimensions — with the
// pipe bore through it; the block projects one wall thickness out past the wall
// face. The added concrete per opening is the projecting haunch minus the pipe
// bore through it:  [nibWidth·nibHeight − π·(dia/2)²] · wallThickness.
// Returns 0 when no opening carries a sized nib.
function nibCollarVolume(dims: Record<string, unknown>, wallThickness: number): number {
  let v = 0;
  for (const o of getOpenings(dims)) {
    const nibW = o.nibWidth / 1000;
    const nibH = o.nibHeight / 1000;
    const dia = o.diameter / 1000;
    if (nibW <= 0 || nibH <= 0 || dia <= 0) continue;
    v += Math.max(0, nibW * nibH - Math.PI * (dia / 2) ** 2) * wallThickness;
  }
  return v;
}

function calcConcreteDimensions(dims: Record<string, unknown>, elementType: string) {
  let volume = 0;
  let surfaceArea = 0;
  const L = Number(dims.length ?? 0) / 1000;
  const W = Number(dims.width ?? 0) / 1000;
  const H = Number(dims.height ?? 0) / 1000;
  const T = Number(dims.thickness ?? 0) / 1000;
  const ID = Number(dims.internalDiameter ?? 0) / 1000;
  const OD = Number(dims.externalDiameter ?? 0) / 1000;
  const WT = Number(dims.wallThickness ?? 0) / 1000;
  const IW = Number(dims.internalWidth ?? 0) / 1000;
  const IH2 = Number(dims.internalHeight ?? 0) / 1000;
  const TST = Number(dims.topSlabThickness ?? 0) / 1000;
  const BST = Number(dims.bottomSlabThickness ?? 0) / 1000;

  if (["pipe", "jacking_pipe", "pile"].includes(elementType)) {
    const rOuter = OD / 2;
    const rInner = ID / 2;
    volume = Math.PI * (rOuter ** 2 - rInner ** 2) * L;
    surfaceArea = Math.PI * OD * L + 2 * Math.PI * (rOuter ** 2 - rInner ** 2);
  } else if (elementType === "cone_section") {
    // Tapered reducer: constant-thickness wall as a conical frustum shell.
    const rOuterBase = OD / 2;
    const rInnerBase = ID / 2;
    const t = rOuterBase - rInnerBase;
    const h = H || L || 0.6;
    // No taper unless an explicit top diameter is given (defaults to OD → cylinder).
    const topDia = Number(dims.topDiameter ?? dims.externalDiameter ?? OD * 1000) / 1000;
    const rOuterTop = Math.max(t, topDia / 2);
    const rInnerTop = Math.max(0, rOuterTop - t);
    const frustum = (r1: number, r2: number) => (Math.PI * h / 3) * (r1 ** 2 + r1 * r2 + r2 ** 2);
    volume = Math.max(0, frustum(rOuterBase, rOuterTop) - frustum(rInnerBase, rInnerTop));
    const slant = Math.sqrt(h ** 2 + (rOuterBase - rOuterTop) ** 2);
    surfaceArea = Math.PI * (rOuterBase + rOuterTop) * slant + Math.PI * (rInnerBase + rInnerTop) * slant;
  } else if (["manhole_ring", "manhole_base", "catch_pit", "chamber"].includes(elementType)) {
    const rOuter = OD / 2;
    const rInner = ID / 2;
    const h = H || L || 0.3;
    volume = Math.PI * (rOuter ** 2 - rInner ** 2) * h;
    surfaceArea = Math.PI * OD * h + Math.PI * ID * h + 2 * Math.PI * (rOuter ** 2 - rInner ** 2);
    // Integral base slab for base-bearing circular elements.
    if (["manhole_base", "catch_pit", "chamber"].includes(elementType)) {
      const baseT = Number(dims.baseThickness ?? 200) / 1000;
      volume += Math.PI * rOuter ** 2 * baseT;
      surfaceArea += Math.PI * rOuter ** 2;
    }
    // Subtract pipe-penetration openings cut radially through the wall, each at
    // its own diameter.
    const wallT = rOuter - rInner;
    for (const o of getOpenings(dims)) {
      const dia = o.diameter / 1000;
      volume = Math.max(0, volume - Math.PI * (dia / 2) ** 2 * wallT);
    }
    volume += nibCollarVolume(dims, wallT);
  } else if (["box_culvert", "rectangular_utility_chamber", "pipe_headwall"].includes(elementType)) {
    const iw = IW || W || 1;
    const ih = IH2 || H || 1;
    const wt = WT || T || 0.15;
    const tst = TST || (elementType === "box_culvert" ? 0.2 : 0);
    const bst = BST || (Number(dims.baseThickness ?? 0) / 1000) || 0.2;
    const l = L || 1;
    const OW = iw + 2 * wt;
    const OH = ih + tst + bst;
    volume = (OW * OH - iw * ih) * l;
    surfaceArea = 2 * (OW * l + OH * l + OW * OH);
    for (const o of getOpenings(dims)) {
      const dia = o.diameter / 1000;
      volume = Math.max(0, volume - Math.PI * (dia / 2) ** 2 * wt);
    }
    volume += nibCollarVolume(dims, wt);
  } else if (["wall_panel", "sandwich_panel"].includes(elementType)) {
    const w = W || L || 1;
    const h = H || 1;
    const t = T || WT || 0.2;
    volume = w * h * t;
    surfaceArea = 2 * (w * h + w * t + h * t);
  } else {
    const w = W || T || 0.3;
    const h = H || T || 0.3;
    const l = L || 1;
    volume = w * h * l;
    surfaceArea = 2 * (w * h + w * l + h * l);
  }
  return { volume, surfaceArea };
}

function formatElement(el: typeof elementsTable.$inferSelect) {
  return {
    ...el,
    dimensions: el.dimensions as Record<string, unknown>,
    createdAt: el.createdAt.toISOString(),
    updatedAt: el.updatedAt.toISOString(),
  };
}

router.get("/projects/:projectId/elements", async (req, res): Promise<void> => {
  const params = ListElementsParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const elements = await db
    .select()
    .from(elementsTable)
    .where(eq(elementsTable.projectId, params.data.projectId))
    .orderBy(sql`${elementsTable.createdAt} desc`);
  res.json(elements.map(formatElement));
});

router.post("/projects/:projectId/elements", async (req, res): Promise<void> => {
  const params = CreateElementParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = CreateElementBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const dims = (parsed.data.dimensions ?? {}) as Record<string, unknown>;
  const { volume, surfaceArea: _ } = calcConcreteDimensions(dims, parsed.data.elementType);
  const concreteWeight = volume * 2400;

  const [element] = await db
    .insert(elementsTable)
    .values({
      ...parsed.data,
      projectId: params.data.projectId,
      concreteVolume: volume,
      totalWeight: concreteWeight,
    })
    .returning();

  // Auto-generate reinforcement from element geometry
  const cover = parsed.data.cover ?? 40;
  const suggestedBars = suggestReinforcement(parsed.data.elementType, dims, cover);

  if (suggestedBars.length > 0) {
    const barInserts = suggestedBars.map((bar) => {
      const calcs = calcBar(bar);
      return { ...bar, elementId: element.id, isAuto: true, ...calcs };
    });
    await db.insert(reinforcementTable).values(barInserts);
  }

  res.status(201).json(formatElement(element));
});

router.post("/elements", async (req, res): Promise<void> => {
  const parsed = CreateStandaloneElementBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const dims = (parsed.data.dimensions ?? {}) as Record<string, unknown>;
  const { volume } = calcConcreteDimensions(dims, parsed.data.elementType);
  const concreteWeight = volume * 2400;

  const [element] = await db
    .insert(elementsTable)
    .values({
      ...parsed.data,
      projectId: null,
      concreteVolume: volume,
      totalWeight: concreteWeight,
    })
    .returning();

  // Auto-generate reinforcement from element geometry (same as project create).
  const cover = parsed.data.cover ?? 40;
  const suggestedBars = suggestReinforcement(parsed.data.elementType, dims, cover);

  if (suggestedBars.length > 0) {
    const barInserts = suggestedBars.map((bar) => {
      const calcs = calcBar(bar);
      return { ...bar, elementId: element.id, isAuto: true, ...calcs };
    });
    await db.insert(reinforcementTable).values(barInserts);
  }

  res.status(201).json(formatElement(element));
});

router.get("/elements", async (_req, res): Promise<void> => {
  const rows = await db
    .select({ element: elementsTable, projectName: projectsTable.name })
    .from(elementsTable)
    .leftJoin(projectsTable, eq(elementsTable.projectId, projectsTable.id))
    .orderBy(sql`${elementsTable.createdAt} desc`);
  res.json(
    rows.map(({ element, projectName }) => ({
      ...formatElement(element),
      projectName: projectName ?? null,
    })),
  );
});

router.get("/elements/:elementId", async (req, res): Promise<void> => {
  const params = GetElementParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [element] = await db.select().from(elementsTable).where(eq(elementsTable.id, params.data.elementId));
  if (!element) {
    res.status(404).json({ error: "Element not found" });
    return;
  }
  res.json(formatElement(element));
});

router.patch("/elements/:elementId", async (req, res): Promise<void> => {
  const params = UpdateElementParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateElementBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [existing] = await db
    .select()
    .from(elementsTable)
    .where(eq(elementsTable.id, params.data.elementId));
  if (!existing) {
    res.status(404).json({ error: "Element not found" });
    return;
  }

  // Only treat dimensions as "changed" when the incoming values actually differ
  // from what's stored, so metadata-only saves don't needlessly recompute or
  // wipe auto-suggested reinforcement.
  const dimsChanged =
    parsed.data.dimensions !== undefined &&
    stableStringify(existing.dimensions ?? {}) !==
      stableStringify(parsed.data.dimensions ?? {});
  const updateValues: Record<string, unknown> = { ...parsed.data };

  if (dimsChanged) {
    const dims = (parsed.data.dimensions ?? {}) as Record<string, unknown>;
    const { volume } = calcConcreteDimensions(dims, existing.elementType);
    updateValues.concreteVolume = volume;
    updateValues.totalWeight = volume * 2400;
  }

  const [element] = await db
    .update(elementsTable)
    .set(updateValues)
    .where(eq(elementsTable.id, params.data.elementId))
    .returning();

  // Regenerate auto-suggested reinforcement when geometry input changes so the
  // BBS and 3D viewer reflect the updated dimensions (e.g. cage count / standard).
  // Only auto-generated bars are replaced — manually added bars are preserved.
  if (dimsChanged) {
    await db
      .delete(reinforcementTable)
      .where(
        and(
          eq(reinforcementTable.elementId, element.id),
          eq(reinforcementTable.isAuto, true),
        ),
      );
    const dims = (element.dimensions ?? {}) as Record<string, unknown>;
    const cover = element.cover ?? 40;
    const suggestedBars = suggestReinforcement(element.elementType, dims, cover);
    if (suggestedBars.length > 0) {
      const barInserts = suggestedBars.map((bar) => {
        const calcs = calcBar(bar);
        return { ...bar, elementId: element.id, isAuto: true, ...calcs };
      });
      await db.insert(reinforcementTable).values(barInserts);
    }
  }

  res.json(formatElement(element));
});

router.delete("/elements/:elementId", async (req, res): Promise<void> => {
  const params = DeleteElementParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  await db.delete(reinforcementTable).where(eq(reinforcementTable.elementId, params.data.elementId));
  await db.delete(liftingDesignsTable).where(eq(liftingDesignsTable.elementId, params.data.elementId));
  await db.delete(embeddedItemsTable).where(eq(embeddedItemsTable.elementId, params.data.elementId));
  const [deleted] = await db.delete(elementsTable).where(eq(elementsTable.id, params.data.elementId)).returning();
  if (!deleted) {
    res.status(404).json({ error: "Element not found" });
    return;
  }
  res.sendStatus(204);
});

router.get("/elements/:elementId/material-takeoff", async (req, res): Promise<void> => {
  const params = GetMaterialTakeoffParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [element] = await db.select().from(elementsTable).where(eq(elementsTable.id, params.data.elementId));
  if (!element) {
    res.status(404).json({ error: "Element not found" });
    return;
  }

  const dims = (element.dimensions ?? {}) as Record<string, unknown>;
  const { volume, surfaceArea } = calcConcreteDimensions(dims, element.elementType);
  const concreteWeight = volume * 2400;

  const bars = await db.select().from(reinforcementTable).where(eq(reinforcementTable.elementId, element.id));

  const steelByDiameterMap = new Map<number, { totalLength: number; totalWeight: number; barCount: number }>();
  let totalSteelWeight = 0;
  let totalSteelLength = 0;

  for (const bar of bars) {
    const unitWeight = STEEL_UNIT_WEIGHT[bar.diameter] ?? (bar.diameter ** 2 * 0.00617);
    const len = bar.cutLength ?? 0;
    const qty = bar.quantity ?? 1;
    const tlen = (len / 1000) * qty;
    const tweight = tlen * unitWeight;
    totalSteelWeight += tweight;
    totalSteelLength += tlen;

    const existing = steelByDiameterMap.get(bar.diameter) ?? { totalLength: 0, totalWeight: 0, barCount: 0 };
    steelByDiameterMap.set(bar.diameter, {
      totalLength: existing.totalLength + tlen,
      totalWeight: existing.totalWeight + tweight,
      barCount: existing.barCount + qty,
    });
  }

  const shippingWeight = concreteWeight + totalSteelWeight;
  const L = Number((dims.length ?? 0)) / 1000;
  const W = Number((dims.width ?? dims.externalDiameter ?? 1)) / 1000;
  const H = Number((dims.height ?? dims.externalDiameter ?? 1)) / 1000;

  res.json({
    elementId: element.id,
    concreteVolume: Number(volume.toFixed(4)),
    concreteWeight: Number(concreteWeight.toFixed(2)),
    concreteSurfaceArea: Number(surfaceArea.toFixed(4)),
    totalSteelWeight: Number(totalSteelWeight.toFixed(2)),
    totalSteelLength: Number(totalSteelLength.toFixed(2)),
    shippingWeight: Number(shippingWeight.toFixed(2)),
    centreOfGravityX: Number((L / 2).toFixed(4)),
    centreOfGravityY: Number((W / 2).toFixed(4)),
    centreOfGravityZ: Number((H / 2).toFixed(4)),
    steelByDiameter: Array.from(steelByDiameterMap.entries()).map(([diameter, data]) => ({
      diameter,
      ...data,
      totalLength: Number(data.totalLength.toFixed(2)),
      totalWeight: Number(data.totalWeight.toFixed(2)),
    })),
  });
});

export default router;
