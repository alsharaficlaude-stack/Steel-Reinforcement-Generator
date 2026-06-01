import { Router } from "express";
import multer from "multer";
import { createRequire } from "module";
import { ApproveDrawingBody } from "@workspace/api-zod";
const _require = createRequire(import.meta.url);
// eslint-disable-next-line @typescript-eslint/no-require-imports
const pdfParse = _require("pdf-parse") as (b: Buffer) => Promise<{ text: string }>;
import { db } from "@workspace/db";
import { elementsTable, reinforcementTable, embeddedItemsTable } from "@workspace/db";
import { calcBar } from "../utils/engineering.js";

const router = Router();

// ─── File upload ──────────────────────────────────────────────────────────────

const UNSUPPORTED_EXTENSIONS = [".dwg", ".dxf", ".ifc", ".rvt"];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req, _file, cb) => cb(null, true), // accept all; route handles 422
});

// ─── Types ────────────────────────────────────────────────────────────────────

interface ExtractedBar {
  barType: string;
  barMark: string;
  diameter: number;
  quantity: number;
  shapeCode?: string;
  dimensionA?: number;
  spacing?: number;
  confidence: number;
}

interface ExtractedLiftingAnchor {
  anchorType: string;
  capacity?: number;
  quantity: number;
  confidence: number;
}

interface ExtractedEmbeddedItem {
  itemType: string;
  description: string;
  quantity: number;
  confidence: number;
}

interface AnalysisPayload {
  elementType: string | null;
  elementTypeConfidence: number;
  elementName: string | null;
  drawingNumber: string | null;
  concreteGrade: string | null;
  concreteGradeConfidence: number;
  cover: number | null;
  coverConfidence: number;
  exposureClass: string | null;
  exposureClassConfidence: number;
  dimensions: Record<string, number> | null;
  dimensionConfidence: Record<string, number> | null;
  reinforcementBars: ExtractedBar[];
  liftingAnchors: ExtractedLiftingAnchor[];
  embeddedItems: ExtractedEmbeddedItem[];
  drawingNotes: string | null;
  overallConfidence: number;
  missingFields: string[];
  recommendedActions: string[];
  rawText: string | null;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function computeConcreteVolume(dims: Record<string, number>, elementType: string): number {
  const l = (dims.length ?? 0) / 1000;
  const w = (dims.width ?? dims.diameter ?? 0) / 1000;
  const h = (dims.height ?? dims.depth ?? dims.thickness ?? 0) / 1000;
  if (elementType === "pipe" || elementType === "jacking_pipe") {
    const od = (dims.diameter ?? 500) / 1000;
    const id = (dims.internalDiameter ?? od * 0.7) / 1000;
    return Math.PI / 4 * (od * od - id * id) * l;
  }
  return l * w * h;
}

// ─── Rule-based extractor ─────────────────────────────────────────────────────

function ruleBasedExtract(text: string, fileName: string): AnalysisPayload {
  const t = text.toUpperCase();
  const nameUpper = fileName.toUpperCase();

  // Element type — check in order of specificity
  const TYPE_PATTERNS: [string, string][] = [
    ["HOLLOW CORE", "hollow_core_slab"], ["DOUBLE TEE", "double_tee"],
    ["WALL PANEL", "wall_panel"], ["SANDWICH", "sandwich_panel"],
    ["STAIRCASE", "staircase"], ["MANHOLE RING", "manhole_ring"],
    ["MANHOLE BASE", "manhole_base"], ["BOX CULVERT", "box_culvert"],
    ["U-DRAIN", "u_drain"], ["L-WALL", "l_wall"],
    ["TUNNEL SEGMENT", "tunnel_segment"], ["JACKING", "jacking_pipe"],
    ["BEAM", "beam"], ["COLUMN", "column"], ["SLAB", "slab"],
    ["PILE", "pile"], ["PIPE", "pipe"],
  ];
  let elementType: string | null = null;
  for (const [pattern, type] of TYPE_PATTERNS) {
    if (t.includes(pattern) || nameUpper.includes(pattern)) { elementType = type; break; }
  }
  const elementTypeConfidence = elementType ? 0.75 : 0.0;

  // Element name / mark
  const nameMatch = text.match(/(?:ELEMENT\s+NAME|MARK)[:\s]+([A-Z0-9-]+)/i)
    ?? text.match(/^([A-Z]{1,3}-\d{1,4})\b/im);
  const elementName = nameMatch?.[1] ?? null;

  // Drawing number
  const drawingNumMatch = text.match(/(?:DWG|DRAWING|DRG)[.\s#-]*([A-Z0-9-/]+)/i)
    ?? text.match(/([A-Z]{1,4}-\d{3,6}(?:-[A-Z0-9]+)?)/);
  const drawingNumber = drawingNumMatch?.[1] ?? null;

  // Concrete grade
  const gradeMatch = text.match(/C\s?(\d{2,3})\s*\/\s*(\d{2,3})/i)
    ?? text.match(/(?:GRADE|GRADE:?)\s*(C?\d{2,3})/i);
  const concreteGrade = gradeMatch
    ? `C${gradeMatch[1]}/${gradeMatch[2] ?? (parseInt(gradeMatch[1]) + 5)}`
    : null;
  const concreteGradeConfidence = concreteGrade ? 0.80 : 0.0;

  // Nominal cover
  const coverMatch = text.match(/(?:COVER|CLR|NOMINAL COVER)[:\s=]+(\d+)\s*(?:mm)?/i)
    ?? text.match(/(\d+)\s*mm\s+COVER/i);
  const cover = coverMatch ? parseInt(coverMatch[1]) : null;
  const coverConfidence = cover !== null ? 0.80 : 0.0;

  // Exposure class
  const exposureMatch = text.match(/\bX[CDSFA]\s*\d(?:\/X[CDSFA]\s*\d)*/i);
  const exposureClass = exposureMatch ? exposureMatch[0].trim().toUpperCase() : null;
  const exposureClassConfidence = exposureClass ? 0.70 : 0.0;

  // Dimensions — look for AxB or AxBxC patterns (mm values)
  const numPairs = [
    ...text.matchAll(/(\d{3,5})\s*(?:×|x|X|by)\s*(\d{3,5})(?:\s*(?:×|x|X|by)\s*(\d{3,5}))?/g),
  ];
  let dimensions: Record<string, number> | null = null;
  let dimensionConfidence: Record<string, number> | null = null;
  if (numPairs.length > 0) {
    const [, a, b, c] = numPairs[0];
    const conf = 0.70;
    if (c) {
      dimensions = { length: parseInt(c), width: parseInt(a), height: parseInt(b) };
      dimensionConfidence = { length: conf, width: conf, height: conf };
    } else {
      dimensions = { length: 3000, width: parseInt(a), height: parseInt(b) };
      dimensionConfidence = { length: 0.3, width: conf, height: conf };
    }
  }

  // Reinforcement bars — patterns like "4T20@200", "H16@200", "8Y12"
  const barPattern = /(\d+)\s*[THYRBM]\s*(\d+)\s*(?:@|-)(\d+)/gi;
  const barPattern2 = /(\d+)\s*[THYRBM]\s*(\d+)/gi;
  const bars: ExtractedBar[] = [];
  const markPattern = /BAR\s+MARK[:\s]+([A-Z0-9]+)/gi;
  const marks: string[] = [];
  let mp;
  while ((mp = markPattern.exec(text)) !== null) marks.push(mp[1]);

  let m;
  while ((m = barPattern.exec(text)) !== null) {
    bars.push({
      barType: bars.length === 0 ? "main" : "stirrup",
      barMark: marks[bars.length] || String.fromCharCode(65 + bars.length),
      diameter: parseInt(m[2]),
      quantity: parseInt(m[1]),
      shapeCode: "00",
      spacing: parseInt(m[3]),
      confidence: 0.75,
    });
  }
  if (bars.length === 0) {
    const seen = new Set<string>();
    while ((m = barPattern2.exec(text)) !== null) {
      const key = `${m[1]}-${m[2]}`;
      if (seen.has(key)) continue;
      seen.add(key);
      bars.push({
        barType: bars.length === 0 ? "main" : "distribution",
        barMark: marks[bars.length] || String.fromCharCode(65 + bars.length),
        diameter: parseInt(m[2]),
        quantity: parseInt(m[1]),
        shapeCode: "00",
        confidence: 0.55,
      });
    }
  }

  // Lifting anchors
  const anchors: ExtractedLiftingAnchor[] = [];
  const ANCHOR_PATTERNS: [RegExp, string][] = [
    [/(\d+)\s*(?:NO|NR|No|NOS)?\.?\s*LIFTING\s*ANCHOR/gi, "Lifting Anchor"],
    [/(\d+)\s*(?:NO|NR|No|NOS)?\.?\s*FERRULE\s*(?:LIFTING)?/gi, "Ferrule Lifting"],
    [/(\d+)\s*(?:NO|NR|No|NOS)?\.?\s*CAST-IN\s*LIFTING/gi, "Cast-in Lifting Anchor"],
  ];
  for (const [re, type] of ANCHOR_PATTERNS) {
    let an;
    while ((an = re.exec(text)) !== null) {
      anchors.push({ anchorType: type, quantity: parseInt(an[1]), confidence: 0.70 });
    }
  }

  // Embedded items
  const embedded: ExtractedEmbeddedItem[] = [];
  const ITEM_PATTERNS: [RegExp, string, string][] = [
    [/(\d+)\s*(?:NO|NR|No|NOS)?\.?\s*FERRULE(?!\s*LIFTING)/gi, "ferrule", "Ferrule"],
    [/(\d+)\s*(?:NO|NR|No|NOS)?\.?\s*THREADED\s*INSERT/gi, "threaded_insert", "Threaded Insert"],
    [/(\d+)\s*(?:NO|NR|No|NOS)?\.?\s*CAST.IN\s*PLATE/gi, "cast_in_plate", "Cast-in Plate"],
    [/(\d+)\s*(?:NO|NR|No|NOS)?\.?\s*LOOP\s*TIE/gi, "loop_tie", "Loop Tie"],
  ];
  for (const [re, type, desc] of ITEM_PATTERNS) {
    let em;
    while ((em = re.exec(text)) !== null) {
      embedded.push({ itemType: type, description: desc, quantity: parseInt(em[1]), confidence: 0.70 });
    }
  }

  // Missing fields + recommended actions
  const missingFields: string[] = [];
  if (!elementType) missingFields.push("elementType");
  if (!concreteGrade) missingFields.push("concreteGrade");
  if (cover === null) missingFields.push("cover");
  if (!dimensions) missingFields.push("dimensions");

  const recommendedActions: string[] = missingFields.map(
    (f) => `Please provide ${f} manually`
  );
  if (bars.length === 0) recommendedActions.push("No reinforcement bars detected — add bars manually");
  if (anchors.length === 0) recommendedActions.push("No lifting anchors detected — verify lifting requirements");

  const confidence = 1 - (missingFields.length / 4) * 0.4 - (bars.length === 0 ? 0.1 : 0);

  return {
    elementType,
    elementTypeConfidence,
    elementName,
    drawingNumber,
    concreteGrade,
    concreteGradeConfidence,
    cover,
    coverConfidence,
    exposureClass,
    exposureClassConfidence,
    dimensions,
    dimensionConfidence,
    reinforcementBars: bars,
    liftingAnchors: anchors,
    embeddedItems: embedded,
    drawingNotes: null,
    overallConfidence: Math.max(0.1, Math.min(0.99, confidence)),
    missingFields,
    recommendedActions,
    rawText: text ? text.slice(0, 1000) : null,
  };
}

// ─── POST /drawing-recognition/analyse ───────────────────────────────────────

router.post(
  "/drawing-recognition/analyse",
  upload.single("file"),
  async (req, res) => {
    if (!req.file) {
      res.status(400).json({ error: "No file uploaded" });
      return;
    }

    const { originalname, mimetype, buffer } = req.file;
    const ext = "." + originalname.split(".").pop()!.toLowerCase();

    // 422 for unsupported CAD formats
    if (UNSUPPORTED_EXTENSIONS.includes(ext)) {
      res.status(422).json({
        error:
          "DWG/DXF/IFC formats are not yet supported. Please export to PDF or image (PNG/JPG/TIFF).",
      });
      return;
    }

    const isImage = mimetype.startsWith("image/") || [".png", ".jpg", ".jpeg", ".tiff"].includes(ext);
    const isPdf = mimetype === "application/pdf" || ext === ".pdf";

    if (!isImage && !isPdf) {
      res.status(422).json({
        error: `Unsupported file type. Upload PNG, JPG, TIFF, or PDF.`,
      });
      return;
    }

    try {
      let payload: AnalysisPayload;

      if (isPdf) {
        let pdfText = "";
        try {
          const data = await pdfParse(buffer);
          pdfText = data.text ?? "";
        } catch {
          pdfText = buffer.toString("utf-8");
        }

        if (!pdfText.trim()) {
          res.status(422).json({
            error:
              "Scanned PDF detected — please upload the drawing as an image (PNG or JPEG) for text extraction.",
          });
          return;
        }

        payload = ruleBasedExtract(pdfText, originalname);
      } else {
        // Image — rule-based extraction on filename only (no OCR without API key)
        payload = ruleBasedExtract("", originalname);
        payload = {
          ...payload,
          drawingNotes:
            "Image analysis requires AI — rule-based extraction used filename only. " +
            "Please fill in the details below.",
          recommendedActions: [
            "No text could be extracted from the image automatically.",
            "Please fill in element type, dimensions, concrete grade, and cover manually.",
            ...payload.recommendedActions.filter((a) => !a.startsWith("No")),
          ],
        };
      }

      res.json({ aiAnalyzed: false, fileName: originalname, fileType: mimetype, ...payload });
    } catch (err: unknown) {
      req.log.error({ err }, "drawing analysis failed");
      res.status(500).json({ error: "Analysis failed", detail: String(err) });
    }
  }
);

// ─── POST /drawing-recognition/approve ───────────────────────────────────────

router.post("/drawing-recognition/approve", async (req, res) => {
  // Validate with generated Zod schema
  const parsed = ApproveDrawingBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body", details: parsed.error.flatten() });
    return;
  }

  const {
    projectId = null,
    elementName,
    elementType,
    drawingNumber = null,
    concreteGrade,
    cover,
    dimensions,
    reinforcementBars = [],
    liftingAnchors = [],
    embeddedItems = [],
  } = parsed.data;

  const dims = dimensions as Record<string, number>;
  const concreteVolume = computeConcreteVolume(dims, elementType);
  const totalWeight = concreteVolume * 2400;

  const [element] = await db
    .insert(elementsTable)
    .values({
      ...(projectId != null ? { projectId } : {}),
      name: elementName,
      elementType: elementType as never,
      drawingNumber: drawingNumber ?? null,
      concreteGrade,
      cover,
      dimensions: dims,
      concreteVolume,
      totalWeight,
    })
    .returning();

  // Reinforcement bars — skip confidence < 0.5, run calcBar
  let barsCreated = 0;
  const qualifiedBars = reinforcementBars.filter((b) => (b.confidence ?? 1) >= 0.5);
  if (qualifiedBars.length > 0) {
    const barRows = qualifiedBars.map((b, idx) => {
      const calcs = calcBar({
        diameter: Number(b.diameter),
        quantity: Number(b.quantity),
        shapeCode: b.shapeCode ?? "00",
        dimensionA: b.dimensionA ?? 0,
        dimensionB: b.dimensionB ?? 0,
        dimensionC: b.dimensionC ?? 0,
        dimensionD: 0,
      });
      return {
        elementId: element.id,
        barType: b.barType ?? "main",
        barMark: b.barMark || String.fromCharCode(65 + idx),
        diameter: Number(b.diameter),
        quantity: Number(b.quantity),
        shapeCode: b.shapeCode ?? "00",
        spacing: b.spacing ?? null,
        dimensionA: b.dimensionA ?? null,
        dimensionB: b.dimensionB ?? null,
        dimensionC: b.dimensionC ?? null,
        cutLength: calcs.cutLength || null,
        totalLength: calcs.totalLength || null,
        unitWeight: calcs.unitWeight || null,
        totalWeight: calcs.totalWeight || null,
      };
    });
    const inserted = await db.insert(reinforcementTable).values(barRows).returning();
    barsCreated = inserted.length;
  }

  // Lifting anchors → embedded items with itemType = 'lifting_anchor'
  let anchorsCreated = 0;
  const qualifiedAnchors = liftingAnchors.filter((a) => (a.confidence ?? 1) >= 0.5);
  if (qualifiedAnchors.length > 0) {
    const anchorRows = qualifiedAnchors.map((a) => ({
      elementId: element.id,
      itemType: "lifting_anchor",
      description: `${a.anchorType}${a.capacity ? ` (${a.capacity} kN)` : ""}`,
      quantity: Number(a.quantity),
    }));
    const inserted = await db.insert(embeddedItemsTable).values(anchorRows).returning();
    anchorsCreated = inserted.length;
  }

  // Embedded items
  let embeddedItemsCreated = 0;
  const qualifiedItems = embeddedItems.filter((e) => (e.confidence ?? 1) >= 0.5);
  if (qualifiedItems.length > 0) {
    const embRows = qualifiedItems.map((e) => ({
      elementId: element.id,
      itemType: e.itemType ?? "custom",
      description: e.description || e.itemType || "Embedded item",
      quantity: Number(e.quantity),
    }));
    const inserted = await db.insert(embeddedItemsTable).values(embRows).returning();
    embeddedItemsCreated = inserted.length;
  }

  res.status(201).json({
    elementId: element.id,
    barsCreated,
    anchorsCreated,
    embeddedItemsCreated,
    message: `Element "${elementName}" created with ${barsCreated} bars, ${anchorsCreated} lifting anchors, and ${embeddedItemsCreated} embedded items.`,
  });
});

export default router;
