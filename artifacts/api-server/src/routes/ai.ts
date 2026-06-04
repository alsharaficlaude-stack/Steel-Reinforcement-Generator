import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, elementsTable, reinforcementTable } from "@workspace/db";
import { AiParseElementBody, AiSuggestReinforcementBody, AiValidateDesignBody } from "@workspace/api-zod";
import { suggestReinforcement, calcBar, validateDesign } from "../utils/engineering.js";

const router: IRouter = Router();

function parseElementFromText(prompt: string): {
  elementType: string;
  elementName: string;
  dimensions: Record<string, unknown>;
  concreteGrade: string;
  cover: number;
  confidence: number;
  explanation: string;
} {
  const p = prompt.toLowerCase();

  let elementType = "custom";
  let elementName = "New Element";
  const dimensions: Record<string, unknown> = {};
  let concreteGrade = "C35/45";
  let cover = 40;
  let confidence = 0.7;

  if (p.includes("jacking pipe") || p.includes("jack pipe")) {
    elementType = "jacking_pipe"; elementName = "Jacking Pipe";
  } else if (p.includes("headwall") || p.includes("head wall")) {
    elementType = "pipe_headwall"; elementName = "Pipe Headwall";
  } else if (p.includes("rectangular utility") || p.includes("utility chamber")) {
    elementType = "rectangular_utility_chamber"; elementName = "Rectangular Utility Chamber";
  } else if (p.includes("box culvert") || p.includes("culvert")) {
    elementType = "box_culvert"; elementName = "Box Culvert";
  } else if (p.includes("pipe")) {
    elementType = "pipe"; elementName = "Pipe";
  } else if (p.includes("catch pit") || p.includes("catchpit") || p.includes("gully")) {
    elementType = "catch_pit"; elementName = "Catch Pit";
  } else if (p.includes("cone") || p.includes("reducer") || p.includes("taper")) {
    elementType = "cone_section"; elementName = "Cone Section";
  } else if (p.includes("manhole base") || p.includes("base unit")) {
    elementType = "manhole_base"; elementName = "Manhole Base";
  } else if (p.includes("manhole ring") || p.includes("manhole")) {
    elementType = "manhole_ring"; elementName = "Manhole Ring";
  } else if (p.includes("chamber")) {
    elementType = "chamber"; elementName = "Chamber";
  } else if (p.includes("tunnel segment") || p.includes("segment")) {
    elementType = "tunnel_segment"; elementName = "Tunnel Segment";
  } else if (p.includes("u-drain") || p.includes("u drain") || p.includes("udrain")) {
    elementType = "u_drain"; elementName = "U-Drain";
  } else if (p.includes("l-wall") || p.includes("l wall") || p.includes("retaining")) {
    elementType = "l_wall"; elementName = "L-Wall";
  } else if (p.includes("beam")) {
    elementType = "beam"; elementName = "Beam";
  } else if (p.includes("column")) {
    elementType = "column"; elementName = "Column";
  } else if (p.includes("hollow core") || p.includes("hollowcore")) {
    elementType = "hollow_core_slab"; elementName = "Hollow Core Slab";
  } else if (p.includes("double tee") || p.includes("double-tee")) {
    elementType = "double_tee"; elementName = "Double Tee";
  } else if (p.includes("wall panel") || p.includes("sandwich panel")) {
    elementType = p.includes("sandwich") ? "sandwich_panel" : "wall_panel";
    elementName = p.includes("sandwich") ? "Sandwich Panel" : "Wall Panel";
  } else if (p.includes("slab")) {
    elementType = "slab"; elementName = "Slab";
  } else if (p.includes("pile")) {
    elementType = "pile"; elementName = "Pile";
  } else if (p.includes("staircase") || p.includes("stair")) {
    elementType = "staircase"; elementName = "Staircase";
  }

  const idMatch = prompt.match(/(?:internal\s*(?:diameter)?|I\.?D\.?|id)\s*[=:of]?\s*(\d+(?:\.\d+)?)\s*mm?/i);
  const odMatch = prompt.match(/(?:external\s*(?:diameter)?|outer\s*(?:diameter)?|O\.?D\.?|od)\s*[=:of]?\s*(\d+(?:\.\d+)?)\s*mm?/i);
  const lenMatch = prompt.match(/(?:length|len)\s*[=:of]?\s*(\d+(?:\.\d+)?)\s*mm?/i);
  const widthMatch = prompt.match(/(?:width|w)\s*[=:of]?\s*(\d+(?:\.\d+)?)\s*mm?/i);
  const heightMatch = prompt.match(/(?:height|h)\s*[=:of]?\s*(\d+(?:\.\d+)?)\s*mm?/i);
  const thickMatch = prompt.match(/(?:thickness|wall\s*thickness|thk)\s*[=:of]?\s*(\d+(?:\.\d+)?)\s*mm?/i);
  const gradeMatch = prompt.match(/C\s*(\d+)\s*\/?\s*(\d+)?/i);
  const coverMatch = prompt.match(/cover\s*[=:of]?\s*(\d+(?:\.\d+)?)\s*mm?/i);

  if (idMatch) dimensions.internalDiameter = parseFloat(idMatch[1]);
  if (odMatch) dimensions.externalDiameter = parseFloat(odMatch[1]);
  if (lenMatch) dimensions.length = parseFloat(lenMatch[1]);
  if (widthMatch) dimensions.width = parseFloat(widthMatch[1]);
  if (heightMatch) dimensions.height = parseFloat(heightMatch[1]);
  if (thickMatch) { dimensions.wallThickness = parseFloat(thickMatch[1]); dimensions.thickness = parseFloat(thickMatch[1]); }
  if (gradeMatch) concreteGrade = `C${gradeMatch[1]}${gradeMatch[2] ? "/" + gradeMatch[2] : ""}`;
  if (coverMatch) cover = parseFloat(coverMatch[1]);

  if (dimensions.internalDiameter && dimensions.externalDiameter && !dimensions.wallThickness) {
    dimensions.wallThickness = ((dimensions.externalDiameter as number) - (dimensions.internalDiameter as number)) / 2;
  }

  if (Object.keys(dimensions).length > 0) confidence = 0.85;
  if (idMatch && odMatch && lenMatch) confidence = 0.95;

  const explanation = `Detected element type: ${elementType}. Extracted dimensions: ${Object.entries(dimensions).map(([k, v]) => `${k}=${v}mm`).join(", ")}.`;

  return { elementType, elementName, dimensions, concreteGrade, cover, confidence, explanation };
}

router.post("/ai/parse-element", async (req, res): Promise<void> => {
  const parsed = AiParseElementBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const result = parseElementFromText(parsed.data.prompt);
  const suggestions = suggestReinforcement(result.elementType, result.dimensions, result.cover);

  res.json({ ...result, suggestedReinforcement: suggestions });
});

router.post("/ai/suggest-reinforcement", async (req, res): Promise<void> => {
  const parsed = AiSuggestReinforcementBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [element] = await db.select().from(elementsTable).where(eq(elementsTable.id, parsed.data.elementId));
  if (!element) {
    res.status(404).json({ error: "Element not found" });
    return;
  }

  const dims = (element.dimensions ?? {}) as Record<string, unknown>;
  const suggestions = suggestReinforcement(element.elementType, dims, element.cover);

  // If regenerate flag set, delete existing and insert new bars
  if (parsed.data.regenerate) {
    await db.delete(reinforcementTable).where(eq(reinforcementTable.elementId, element.id));
    if (suggestions.length > 0) {
      const barInserts = suggestions.map((bar) => {
        const calcs = calcBar(bar);
        return { ...bar, elementId: element.id, ...calcs };
      });
      await db.insert(reinforcementTable).values(barInserts);
    }
  }

  res.json({
    suggestions,
    explanation: `Reinforcement designed for ${element.elementType.replace(/_/g, " ")} per BS8666. Cover = ${element.cover}mm. Grade: ${element.concreteGrade}.`,
    standardReference: "BS 8666:2020 / BS EN 1992-1-1:2004",
  });
});

router.post("/ai/validate-design", async (req, res): Promise<void> => {
  const parsed = AiValidateDesignBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [element] = await db.select().from(elementsTable).where(eq(elementsTable.id, parsed.data.elementId));
  if (!element) {
    res.status(404).json({ error: "Element not found" });
    return;
  }

  const dims = (element.dimensions ?? {}) as Record<string, unknown>;
  const bars = await db.select().from(reinforcementTable).where(eq(reinforcementTable.elementId, element.id));
  const { valid, warnings } = validateDesign(element.elementType, dims, element.cover, bars);

  res.json({
    elementId: element.id,
    valid,
    warnings,
    checkedAt: new Date().toISOString(),
  });
});

export default router;
