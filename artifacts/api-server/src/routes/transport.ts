import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, transportPlansTable } from "@workspace/db";
import {
  CreateTransportPlanBody,
  GetTransportPlanParams,
  UpdateTransportPlanParams,
  UpdateTransportPlanBody,
  DeleteTransportPlanParams,
  GetTransportChecksParams,
  AutoArrangeTransportPlanParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

type TrailerConfig = {
  trailerLength: number;
  trailerWidth: number;
  deckHeight: number;
  maxPayload: number;
  numAxles: number;
  trailerName?: string;
  frontOverhang?: number;
  rearOverhang?: number;
  maxTransportHeight?: number;
  maxTransportWidth?: number;
};

type PlacedElementDims = { length: number; width: number; height: number; weightTonnes: number };

type PlacedElementShape = {
  taperRatio?: number;
  wallThickness?: number;
  flangeThickness?: number;
};

type PlacedElement = {
  id: string;
  elementId: number;
  elementName: string;
  elementType: string;
  dims: PlacedElementDims;
  shape?: PlacedElementShape;
  x: number;
  y: number;
  z: number;
  rotationDeg: number;
  flipped: boolean;
  label?: string;
  color?: string;
};

type Warning = { level: "warning" | "error"; code: string; message: string };

function effectiveDims(el: PlacedElement) {
  const rotated = el.rotationDeg === 90 || el.rotationDeg === 270;
  return {
    length: rotated ? el.dims.width : el.dims.length,
    width: rotated ? el.dims.length : el.dims.width,
  };
}

export function calcTransportChecks(trailer: TrailerConfig, placements: PlacedElement[]) {
  const maxH = trailer.maxTransportHeight ?? 4.5;
  const maxW = trailer.maxTransportWidth ?? 2.55;

  if (placements.length === 0) {
    return {
      totalWeightTonnes: 0,
      cgX: trailer.trailerLength / 2,
      cgY: trailer.trailerWidth / 2,
      frontAxleLoadTonnes: 0,
      rearAxleLoadTonnes: 0,
      trailerUtilizationPct: 0,
      transportWidthM: 0,
      transportHeightM: trailer.deckHeight,
      transportLengthM: 0,
      warnings: [] as Warning[],
      safeForTransport: true,
    };
  }

  let totalWeight = 0;
  let weightedX = 0;
  let weightedY = 0;
  let maxExtentX = 0;
  let maxExtentY = 0;
  let maxLoadHeight = 0;
  let totalFootprint = 0;
  const warnings: Warning[] = [];

  for (const el of placements) {
    const ed = effectiveDims(el);
    const cx = el.x + ed.length / 2;
    const cy = el.y + ed.width / 2;
    const w = el.dims.weightTonnes;
    totalWeight += w;
    weightedX += cx * w;
    weightedY += cy * w;
    maxExtentX = Math.max(maxExtentX, el.x + ed.length);
    maxExtentY = Math.max(maxExtentY, el.y + ed.width);
    maxLoadHeight = Math.max(maxLoadHeight, el.z + el.dims.height);
    totalFootprint += ed.length * ed.width;
  }

  const cgX = totalWeight > 0 ? weightedX / totalWeight : trailer.trailerLength / 2;
  const cgY = totalWeight > 0 ? weightedY / totalWeight : trailer.trailerWidth / 2;
  const rearAxleLoad = totalWeight > 0 ? (cgX / trailer.trailerLength) * totalWeight : 0;
  const frontAxleLoad = totalWeight - rearAxleLoad;
  const trailerArea = trailer.trailerLength * trailer.trailerWidth;
  const utilizationPct = trailerArea > 0 ? Math.min(100, Math.round((totalFootprint / trailerArea) * 100)) : 0;
  const transportWidth = maxExtentY;
  const transportHeight = trailer.deckHeight + maxLoadHeight;
  const transportLength = maxExtentX;

  if (totalWeight > trailer.maxPayload) {
    warnings.push({ level: "error", code: "OVERWEIGHT", message: `Total load ${totalWeight.toFixed(1)}t exceeds capacity ${trailer.maxPayload}t` });
  }
  if (transportWidth > maxW) {
    warnings.push({ level: "error", code: "OVER_WIDTH", message: `Transport width ${transportWidth.toFixed(2)}m exceeds ${maxW}m road limit` });
  }
  if (transportHeight > maxH) {
    warnings.push({ level: "error", code: "OVER_HEIGHT", message: `Transport height ${transportHeight.toFixed(2)}m exceeds ${maxH}m road limit` });
  }
  const overhang = (trailer.frontOverhang ?? 0) + (trailer.rearOverhang ?? 0);
  if (transportLength > trailer.trailerLength + overhang + 0.001) {
    warnings.push({ level: "error", code: "OVER_LENGTH", message: `Load extends ${transportLength.toFixed(2)}m beyond trailer + overhang allowance` });
  }
  const cgXFrac = trailer.trailerLength > 0 ? cgX / trailer.trailerLength : 0.5;
  if (cgXFrac < 0.3 || cgXFrac > 0.7) {
    warnings.push({ level: "warning", code: "CG_LONGITUDINAL", message: `Longitudinal CG at ${cgX.toFixed(2)}m from front — outside middle 40% of trailer` });
  }
  const cgYOffset = Math.abs(cgY - trailer.trailerWidth / 2);
  if (cgYOffset > trailer.trailerWidth * 0.12) {
    warnings.push({ level: "warning", code: "CG_LATERAL", message: `Lateral CG offset ${cgYOffset.toFixed(2)}m from centreline` });
  }

  let overlapReported = false;
  for (let i = 0; i < placements.length && !overlapReported; i++) {
    for (let j = i + 1; j < placements.length; j++) {
      const a = placements[i];
      const b = placements[j];
      const ea = effectiveDims(a);
      const eb = effectiveDims(b);
      if (Math.abs(a.z - b.z) < 0.05) {
        const ox = a.x < b.x + eb.length - 0.02 && a.x + ea.length > b.x + 0.02;
        const oy = a.y < b.y + eb.width - 0.02 && a.y + ea.width > b.y + 0.02;
        if (ox && oy) {
          warnings.push({ level: "error", code: "OVERLAP", message: `"${a.elementName}" overlaps with "${b.elementName}"` });
          overlapReported = true;
          break;
        }
      }
    }
  }

  return {
    totalWeightTonnes: Math.round(totalWeight * 100) / 100,
    cgX: Math.round(cgX * 100) / 100,
    cgY: Math.round(cgY * 100) / 100,
    frontAxleLoadTonnes: Math.round(frontAxleLoad * 100) / 100,
    rearAxleLoadTonnes: Math.round(rearAxleLoad * 100) / 100,
    trailerUtilizationPct: utilizationPct,
    transportWidthM: Math.round(transportWidth * 100) / 100,
    transportHeightM: Math.round(transportHeight * 100) / 100,
    transportLengthM: Math.round(transportLength * 100) / 100,
    warnings,
    safeForTransport: warnings.filter((w) => w.level === "error").length === 0,
  };
}

function autoArrange(placements: PlacedElement[], trailer: TrailerConfig): PlacedElement[] {
  const GAP = 0.05;
  const sorted = [...placements].sort((a, b) => b.dims.length * b.dims.width - a.dims.length * a.dims.width);
  const result: PlacedElement[] = [];
  let curX = 0;
  let curY = 0;
  let rowLen = 0;

  for (const el of sorted) {
    let elen = el.dims.length;
    let ewid = el.dims.width;
    let rot = 0;

    if (curY + ewid > trailer.trailerWidth + 0.001) {
      if (curY + elen <= trailer.trailerWidth + 0.001) {
        elen = el.dims.width;
        ewid = el.dims.length;
        rot = 90;
      } else {
        curX += rowLen + GAP;
        curY = 0;
        rowLen = 0;
        elen = el.dims.length;
        ewid = el.dims.width;
        rot = 0;
        if (ewid > trailer.trailerWidth + 0.001) {
          elen = el.dims.width;
          ewid = el.dims.length;
          rot = 90;
        }
      }
    }

    if (curX + elen > trailer.trailerLength + 0.001) continue;

    result.push({ ...el, x: Math.round(curX * 1000) / 1000, y: Math.round(curY * 1000) / 1000, z: 0, rotationDeg: rot });
    curY += ewid + GAP;
    rowLen = Math.max(rowLen, elen);
  }
  return result;
}

router.get("/transport/plans", async (req, res): Promise<void> => {
  const plans = await db.select().from(transportPlansTable).orderBy(transportPlansTable.updatedAt);
  res.json(plans);
});

router.post("/transport/plans", async (req, res): Promise<void> => {
  const parsed = CreateTransportPlanBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const [plan] = await db.insert(transportPlansTable).values({
    name: parsed.data.name,
    projectId: parsed.data.projectId ?? null,
    trailerConfig: parsed.data.trailerConfig as object,
    placements: (parsed.data.placements ?? []) as object[],
    notes: parsed.data.notes ?? null,
  }).returning();
  res.status(201).json(plan);
});

router.get("/transport/plans/:planId", async (req, res): Promise<void> => {
  const params = GetTransportPlanParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }
  const [plan] = await db.select().from(transportPlansTable).where(eq(transportPlansTable.id, params.data.planId));
  if (!plan) { res.status(404).json({ error: "Not found" }); return; }
  res.json(plan);
});

router.put("/transport/plans/:planId", async (req, res): Promise<void> => {
  const params = UpdateTransportPlanParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }
  const parsed = UpdateTransportPlanBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const [plan] = await db
    .update(transportPlansTable)
    .set({
      name: parsed.data.name,
      projectId: parsed.data.projectId ?? null,
      trailerConfig: parsed.data.trailerConfig as object,
      placements: (parsed.data.placements ?? []) as object[],
      notes: parsed.data.notes ?? null,
    })
    .where(eq(transportPlansTable.id, params.data.planId))
    .returning();
  if (!plan) { res.status(404).json({ error: "Not found" }); return; }
  res.json(plan);
});

router.delete("/transport/plans/:planId", async (req, res): Promise<void> => {
  const params = DeleteTransportPlanParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }
  await db.delete(transportPlansTable).where(eq(transportPlansTable.id, params.data.planId));
  res.sendStatus(204);
});

router.get("/transport/plans/:planId/checks", async (req, res): Promise<void> => {
  const params = GetTransportChecksParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }
  const [plan] = await db.select().from(transportPlansTable).where(eq(transportPlansTable.id, params.data.planId));
  if (!plan) { res.status(404).json({ error: "Not found" }); return; }
  const checks = calcTransportChecks(plan.trailerConfig as TrailerConfig, (plan.placements as PlacedElement[]) ?? []);
  res.json(checks);
});

router.post("/transport/plans/:planId/auto-arrange", async (req, res): Promise<void> => {
  const params = AutoArrangeTransportPlanParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }
  const [plan] = await db.select().from(transportPlansTable).where(eq(transportPlansTable.id, params.data.planId));
  if (!plan) { res.status(404).json({ error: "Not found" }); return; }
  const trailer = plan.trailerConfig as TrailerConfig;
  const placements = (plan.placements as PlacedElement[]) ?? [];
  const arranged = autoArrange(placements, trailer);
  await db.update(transportPlansTable).set({ placements: arranged as object[] }).where(eq(transportPlansTable.id, params.data.planId));
  const trailerArea = trailer.trailerLength * trailer.trailerWidth;
  const footprint = arranged.reduce((s, el) => { const ed = effectiveDims(el); return s + ed.length * ed.width; }, 0);
  const utilizationPct = trailerArea > 0 ? Math.round((footprint / trailerArea) * 100) : 0;
  const skipped = placements.length - arranged.length;
  res.json({
    placements: arranged,
    utilizationPct,
    message: `Auto-arranged ${arranged.length} element(s).${skipped > 0 ? ` ${skipped} element(s) could not fit.` : " All elements placed."}`,
  });
});

export default router;
