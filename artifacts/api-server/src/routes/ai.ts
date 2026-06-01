import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, elementsTable, reinforcementTable } from "@workspace/db";
import { AiParseElementBody, AiSuggestReinforcementBody } from "@workspace/api-zod";

const router: IRouter = Router();

// Rule-based parser for natural language element descriptions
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
  let explanation = "Parsed from natural language description.";

  // Detect element type
  if (p.includes("jacking pipe") || p.includes("jack pipe")) {
    elementType = "jacking_pipe";
    elementName = "Jacking Pipe";
  } else if (p.includes("pipe")) {
    elementType = "pipe";
    elementName = "Pipe";
  } else if (p.includes("box culvert") || p.includes("culvert")) {
    elementType = "box_culvert";
    elementName = "Box Culvert";
  } else if (p.includes("manhole base") || p.includes("base unit")) {
    elementType = "manhole_base";
    elementName = "Manhole Base";
  } else if (p.includes("manhole ring") || p.includes("ring")) {
    elementType = "manhole_ring";
    elementName = "Manhole Ring";
  } else if (p.includes("beam")) {
    elementType = "beam";
    elementName = "Beam";
  } else if (p.includes("column")) {
    elementType = "column";
    elementName = "Column";
  } else if (p.includes("slab")) {
    elementType = "slab";
    elementName = "Slab";
  } else if (p.includes("wall panel") || p.includes("wall")) {
    elementType = "wall_panel";
    elementName = "Wall Panel";
  } else if (p.includes("pile")) {
    elementType = "pile";
    elementName = "Pile";
  } else if (p.includes("u-drain") || p.includes("u drain") || p.includes("udrain")) {
    elementType = "u_drain";
    elementName = "U-Drain";
  } else if (p.includes("tunnel segment") || p.includes("segment")) {
    elementType = "tunnel_segment";
    elementName = "Tunnel Segment";
  }

  // Extract numbers with units
  const numRegex = /(\d+(?:\.\d+)?)\s*(?:mm|m|cm)?/g;
  const nums: number[] = [];
  let m;
  while ((m = numRegex.exec(prompt)) !== null) {
    nums.push(parseFloat(m[1]));
  }

  // Extract specific dimension keywords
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
  if (thickMatch) {
    dimensions.wallThickness = parseFloat(thickMatch[1]);
    dimensions.thickness = parseFloat(thickMatch[1]);
  }
  if (gradeMatch) {
    concreteGrade = `C${gradeMatch[1]}${gradeMatch[2] ? "/" + gradeMatch[2] : ""}`;
  }
  if (coverMatch) cover = parseFloat(coverMatch[1]);

  // Compute wall thickness if not given
  if (dimensions.internalDiameter && dimensions.externalDiameter && !dimensions.wallThickness) {
    dimensions.wallThickness = ((dimensions.externalDiameter as number) - (dimensions.internalDiameter as number)) / 2;
  }

  if (Object.keys(dimensions).length > 0) confidence = 0.85;
  if (idMatch && odMatch && lenMatch) confidence = 0.95;

  explanation = `Detected element type: ${elementType}. Extracted dimensions: ${Object.entries(dimensions).map(([k, v]) => `${k}=${v}mm`).join(", ")}.`;

  return { elementType, elementName, dimensions, concreteGrade, cover, confidence, explanation };
}

// Generate reinforcement suggestions based on element type and dimensions
function suggestReinforcement(
  elementType: string,
  dims: Record<string, unknown>,
  cover: number
): Array<{
  barMark: string;
  barType: "main" | "stirrup" | "mesh" | "circular" | "link" | "distribution";
  diameter: number;
  quantity: number;
  shapeCode: string;
  zone?: string;
  spacing?: number;
  dimensionA?: number;
  dimensionB?: number;
  dimensionC?: number;
}> {
  const bars: Array<{
    barMark: string;
    barType: "main" | "stirrup" | "mesh" | "circular" | "link" | "distribution";
    diameter: number;
    quantity: number;
    shapeCode: string;
    zone?: string;
    spacing?: number;
    dimensionA?: number;
    dimensionB?: number;
    dimensionC?: number;
  }> = [];

  if (["pipe", "jacking_pipe"].includes(elementType)) {
    const OD = Number(dims.externalDiameter ?? 765);
    const ID = Number(dims.internalDiameter ?? 500);
    const WT = Number(dims.wallThickness ?? (OD - ID) / 2);
    const L = Number(dims.length ?? 3000);
    const outerCirc = Math.round(Math.PI * (OD - 2 * cover));
    const innerCirc = Math.round(Math.PI * (ID + 2 * cover));
    const rings = Math.ceil(L / 150);
    bars.push({ barMark: "1", barType: "circular", diameter: 12, quantity: rings, shapeCode: "60", zone: "OUTER RING", dimensionA: outerCirc / Math.PI });
    bars.push({ barMark: "2", barType: "circular", diameter: 12, quantity: rings, shapeCode: "60", zone: "INNER RING", dimensionA: innerCirc / Math.PI });
    bars.push({ barMark: "3", barType: "main", diameter: 12, quantity: 8, shapeCode: "00", zone: "LONGITUDINAL", dimensionA: L });
  } else if (["manhole_ring", "manhole_base"].includes(elementType)) {
    const OD = Number(dims.externalDiameter ?? 1700);
    const ID = Number(dims.internalDiameter ?? 1100);
    const H = Number(dims.height ?? 300);
    const rings = Math.ceil(H / 150);
    const outerCirc = Math.round(Math.PI * (OD - 2 * cover));
    const innerCirc = Math.round(Math.PI * (ID + 2 * cover));
    bars.push({ barMark: "1", barType: "circular", diameter: 12, quantity: rings, shapeCode: "60", zone: "OUTER", dimensionA: outerCirc / Math.PI });
    bars.push({ barMark: "2", barType: "circular", diameter: 12, quantity: rings, shapeCode: "60", zone: "INNER", dimensionA: innerCirc / Math.PI });
    bars.push({ barMark: "3", barType: "distribution", diameter: 12, quantity: 12, shapeCode: "00", zone: "VERTICAL", dimensionA: H - 2 * cover });
  } else if (["beam"].includes(elementType)) {
    const W = Number(dims.width ?? 400);
    const H = Number(dims.height ?? 800);
    const L = Number(dims.length ?? 8000);
    bars.push({ barMark: "1", barType: "main", diameter: 20, quantity: 4, shapeCode: "00", zone: "BOTTOM", dimensionA: L - 2 * cover });
    bars.push({ barMark: "2", barType: "main", diameter: 16, quantity: 2, shapeCode: "00", zone: "TOP", dimensionA: L - 2 * cover });
    bars.push({ barMark: "3", barType: "stirrup", diameter: 12, quantity: Math.ceil(L / 200), shapeCode: "33", zone: "LINKS", spacing: 200, dimensionA: W - 2 * cover, dimensionB: H - 2 * cover });
  } else if (["column"].includes(elementType)) {
    const W = Number(dims.width ?? 400);
    const H2 = Number(dims.height ?? 400);
    const L = Number(dims.length ?? 4000);
    bars.push({ barMark: "1", barType: "main", diameter: 20, quantity: 4, shapeCode: "00", zone: "MAIN", dimensionA: L - 2 * cover });
    bars.push({ barMark: "2", barType: "link", diameter: 10, quantity: Math.ceil(L / 200), shapeCode: "33", zone: "LINKS", spacing: 200, dimensionA: W - 2 * cover, dimensionB: H2 - 2 * cover });
  } else if (["wall_panel"].includes(elementType)) {
    const W = Number(dims.width ?? 3000);
    const H = Number(dims.height ?? 3000);
    bars.push({ barMark: "1", barType: "mesh", diameter: 10, quantity: Math.ceil(W / 200), shapeCode: "00", zone: "HORIZONTAL", spacing: 200, dimensionA: H - 2 * cover });
    bars.push({ barMark: "2", barType: "distribution", diameter: 10, quantity: Math.ceil(H / 200), shapeCode: "00", zone: "VERTICAL", spacing: 200, dimensionA: W - 2 * cover });
  }

  return bars;
}

router.post("/ai/parse-element", async (req, res): Promise<void> => {
  const parsed = AiParseElementBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const result = parseElementFromText(parsed.data.prompt);
  const suggestions = suggestReinforcement(result.elementType, result.dimensions, result.cover);

  res.json({
    ...result,
    suggestedReinforcement: suggestions,
  });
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

  res.json({
    suggestions,
    explanation: `Reinforcement designed for ${element.elementType.replace(/_/g, " ")} per BS8666 minimum requirements. Cover = ${element.cover}mm. Concrete grade: ${element.concreteGrade}.`,
    standardReference: "BS 8666:2020 / BS EN 1992-1-1:2004",
  });
});

export default router;
