import { Router } from "express";
import multer from "multer";
import { createRequire } from "module";
const _require = createRequire(import.meta.url);
// eslint-disable-next-line @typescript-eslint/no-require-imports
const pdfParse = _require("pdf-parse") as (b: Buffer) => Promise<{ text: string }>;
import { db } from "@workspace/db";
import { elementsTable, reinforcementTable, embeddedItemsTable } from "@workspace/db";
import { calcBar } from "../utils/engineering.js";

const router = Router();

// ─── File upload — accept supported + unsupported (handle unsupported in route) ──

const UNSUPPORTED_EXTENSIONS = [".dwg", ".dxf", ".ifc", ".rvt"];
const SUPPORTED_MIMES = [
  "image/png", "image/jpeg", "image/jpg", "image/tiff",
  "image/gif", "application/pdf",
  // Allow unknown/octet-stream so DWG/DXF/IFC pass through with a graceful 422
  "application/octet-stream", "application/acad", "application/x-dwg",
  "application/x-dxf", "model/vnd.dwg",
];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = ("." + file.originalname.split(".").pop()!.toLowerCase()) as string;
    if (UNSUPPORTED_EXTENSIONS.includes(ext)) { cb(null, true); return; }
    if (SUPPORTED_MIMES.includes(file.mimetype) || file.mimetype.startsWith("image/")) {
      cb(null, true);
    } else {
      cb(null, true); // pass through; route returns 422 for truly unsupported types
    }
  },
});

// ─── Types ────────────────────────────────────────────────────────────────────

interface ExtractedBar {
  barType: string;
  barMark: string;
  diameter: number;
  quantity: number;
  shapeCode?: string;
  dimensionA?: number;
  dimensionB?: number;
  dimensionC?: number;
  spacing?: number;
  bendingLength?: number;
  location?: string;
  grade?: string;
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

// ─── Rule-based extractor ────────────────────────────────────────────────────

function ruleBasedExtract(text: string, fileName: string): AnalysisPayload {
  const t = text.toUpperCase();

  // Element type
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
  // Check filename too
  const nameUpper = fileName.toUpperCase();
  let elementType: string | null = null;
  for (const [pattern, type] of TYPE_PATTERNS) {
    if (t.includes(pattern) || nameUpper.includes(pattern)) { elementType = type; break; }
  }
  const elementTypeConfidence = elementType ? 0.75 : 0.0;

  // Element name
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
  const concreteGrade = gradeMatch ? `C${gradeMatch[1]}/${gradeMatch[2] ?? (parseInt(gradeMatch[1]) + 5)}` : null;
  const concreteGradeConfidence = concreteGrade ? 0.80 : 0.0;

  // Cover
  const coverMatch = text.match(/(?:COVER|CLR|NOMINAL COVER)[:\s=]+(\d+)\s*(?:mm)?/i)
    ?? text.match(/(\d+)\s*mm\s+COVER/i);
  const cover = coverMatch ? parseInt(coverMatch[1]) : null;
  const coverConfidence = cover !== null ? 0.80 : 0.0;

  // Exposure class
  const exposureMatch = text.match(/(?:EXPOSURE|XC|XD|XS|XF|XA)\s*([A-Z0-9]+)/i);
  const exposureClass = exposureMatch ? exposureMatch[0].trim() : null;
  const exposureClassConfidence = exposureClass ? 0.70 : 0.0;

  // Dimensions (mm values)
  const numPairs = [...text.matchAll(/(\d{3,5})\s*(?:×|x|X|by)\s*(\d{3,5})(?:\s*(?:×|x|X|by)\s*(\d{3,5}))?/g)];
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

  // Bars — patterns like "16T12", "H16@200", "R10-200", "8Y20"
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

  // Lifting anchors from text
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

  // Missing fields
  const missingFields: string[] = [];
  if (!elementType) missingFields.push("elementType");
  if (!concreteGrade) missingFields.push("concreteGrade");
  if (cover === null) missingFields.push("cover");
  if (!dimensions) missingFields.push("dimensions");

  // Recommended actions
  const recommendedActions: string[] = missingFields.map(f => `Please provide ${f} manually`);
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
    rawText: text.slice(0, 500) || null,
  };
}

// ─── GPT-4o vision / text extractor ──────────────────────────────────────────

async function gptExtract(
  content: { type: "image"; buffer: Buffer; mimeType: string } | { type: "text"; text: string },
  fileName: string
): Promise<AnalysisPayload> {
  const { default: OpenAI } = await import("openai");
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

  const systemPrompt = `You are an expert precast concrete structural engineer.
Analyse the supplied engineering drawing and extract all available information.
Return ONLY valid JSON with this exact structure (all values in mm for lengths, kN for forces):
{
  "elementType": "beam|column|slab|hollow_core_slab|double_tee|wall_panel|sandwich_panel|staircase|pile|pipe|jacking_pipe|box_culvert|manhole_ring|manhole_base|u_drain|l_wall|tunnel_segment|custom|null",
  "elementTypeConfidence": 0.0_to_1.0,
  "elementName": "string or null",
  "drawingNumber": "string or null",
  "concreteGrade": "e.g. C40/50 or null",
  "concreteGradeConfidence": 0.0_to_1.0,
  "cover": number_mm_or_null,
  "coverConfidence": 0.0_to_1.0,
  "exposureClass": "e.g. XC3/XD1 or null",
  "exposureClassConfidence": 0.0_to_1.0,
  "dimensions": {"length": mm, "width": mm, "height": mm} or null,
  "dimensionConfidence": {"length": 0.9, "width": 0.8, "height": 0.7} or null,
  "reinforcementBars": [
    {"barType":"main|stirrup|distribution|link|circular|mesh","barMark":"A","diameter":16,"quantity":4,"shapeCode":"00","dimensionA":5800,"spacing":null,"bendingLength":null,"location":"bottom","grade":"B500B","confidence":0.9}
  ],
  "liftingAnchors": [
    {"anchorType":"Cast-in Lifting Anchor","capacity":5.0,"quantity":4,"confidence":0.85}
  ],
  "embeddedItems": [
    {"itemType":"ferrule|threaded_insert|cast_in_plate|loop_tie|other","description":"M16 Ferrule","quantity":4,"confidence":0.8}
  ],
  "drawingNotes": "string or null",
  "overallConfidence": 0.0_to_1.0,
  "missingFields": ["cover", "exposureClass"],
  "recommendedActions": ["Please provide cover manually", "Verify lifting anchor capacity with supplier"]
}
Only include reinforcement entries where bars are actually detected. All confidence scores: 0 if absent, 1.0 if perfectly clear.`;

  const messages: Parameters<typeof client.chat.completions.create>[0]["messages"] =
    content.type === "image"
      ? [
          { role: "system", content: systemPrompt },
          {
            role: "user",
            content: [
              { type: "text", text: `Analyse this engineering drawing: ${fileName}` },
              {
                type: "image_url",
                image_url: {
                  url: `data:${content.mimeType};base64,${content.buffer.toString("base64")}`,
                  detail: "high",
                },
              },
            ],
          },
        ]
      : [
          { role: "system", content: systemPrompt },
          {
            role: "user",
            content: `Analyse this engineering drawing text extracted from PDF:\nFile: ${fileName}\n\n${content.text}`,
          },
        ];

  const response = await client.chat.completions.create({
    model: "gpt-4o",
    max_tokens: 2500,
    messages,
    response_format: { type: "json_object" },
  });

  const raw = response.choices[0]?.message?.content ?? "{}";
  const parsed = JSON.parse(raw) as Partial<AnalysisPayload>;

  // Normalise — fill in missing top-level keys with safe defaults
  return {
    elementType: parsed.elementType ?? null,
    elementTypeConfidence: parsed.elementTypeConfidence ?? 0,
    elementName: parsed.elementName ?? null,
    drawingNumber: parsed.drawingNumber ?? null,
    concreteGrade: parsed.concreteGrade ?? null,
    concreteGradeConfidence: parsed.concreteGradeConfidence ?? 0,
    cover: parsed.cover ?? null,
    coverConfidence: parsed.coverConfidence ?? 0,
    exposureClass: parsed.exposureClass ?? null,
    exposureClassConfidence: parsed.exposureClassConfidence ?? 0,
    dimensions: parsed.dimensions ?? null,
    dimensionConfidence: parsed.dimensionConfidence ?? null,
    reinforcementBars: (parsed.reinforcementBars ?? []).map((b, i) => ({
      ...b,
      barMark: b.barMark || String.fromCharCode(65 + i),
    })),
    liftingAnchors: parsed.liftingAnchors ?? [],
    embeddedItems: (parsed.embeddedItems ?? []).map(e => ({
      ...e,
      description: e.description || e.itemType,
    })),
    drawingNotes: parsed.drawingNotes ?? null,
    overallConfidence: parsed.overallConfidence ?? 0,
    missingFields: parsed.missingFields ?? [],
    recommendedActions: parsed.recommendedActions ?? [],
    rawText: null,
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
    const ext = ("." + originalname.split(".").pop()!.toLowerCase()) as string;

    // Graceful 422 for unsupported formats
    if (UNSUPPORTED_EXTENSIONS.includes(ext)) {
      res.status(422).json({
        error: "DWG/DXF/IFC formats are not yet supported. Please export to PDF or image (PNG/JPG/TIFF).",
      });
      return;
    }

    const isImage = mimetype.startsWith("image/");
    const isPdf = mimetype === "application/pdf" || ext === ".pdf";

    if (!isImage && !isPdf) {
      res.status(422).json({
        error: `Unsupported file type: ${mimetype}. Upload PNG, JPG, TIFF, or PDF.`,
      });
      return;
    }

    let payload: AnalysisPayload;
    let aiAnalyzed = false;

    try {
      if (isImage && process.env.OPENAI_API_KEY) {
        // GPT-4o vision
        payload = await gptExtract({ type: "image", buffer, mimeType: mimetype }, originalname);
        aiAnalyzed = true;
      } else if (isPdf) {
        let pdfText = "";
        try {
          const data = await pdfParse(buffer);
          pdfText = data.text ?? "";
        } catch {
          pdfText = buffer.toString("utf-8");
        }

        if (!pdfText.trim()) {
          res.status(422).json({
            error: "Scanned PDF detected — please upload the drawing as an image (PNG or JPEG) for AI analysis.",
          });
          return;
        }

        if (process.env.OPENAI_API_KEY) {
          payload = await gptExtract({ type: "text", text: pdfText.slice(0, 8000) }, originalname);
          aiAnalyzed = true;
        } else {
          payload = ruleBasedExtract(pdfText, originalname);
        }
      } else {
        // Image without API key — empty scaffold
        payload = ruleBasedExtract("", originalname);
      }

      res.json({ aiAnalyzed, fileName: originalname, fileType: mimetype, ...payload });
    } catch (err: unknown) {
      req.log.error({ err }, "drawing analysis failed");
      res.status(500).json({ error: "Analysis failed", detail: String(err) });
    }
  }
);

// ─── POST /drawing-recognition/approve ───────────────────────────────────────

router.post("/drawing-recognition/approve", async (req, res) => {
  const body = req.body as {
    projectId?: number | null;
    elementName: string;
    elementType: string;
    drawingNumber?: string | null;
    concreteGrade: string;
    cover: number;
    dimensions: Record<string, number>;
    reinforcementBars?: ExtractedBar[];
    liftingAnchors?: ExtractedLiftingAnchor[];
    embeddedItems?: ExtractedEmbeddedItem[];
  };

  // Basic validation
  if (!body.elementName || !body.elementType || !body.concreteGrade || !body.dimensions) {
    res.status(400).json({ error: "elementName, elementType, concreteGrade, and dimensions are required" });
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
  } = body;

  const concreteVolume = computeConcreteVolume(dimensions, elementType);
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
      dimensions,
      concreteVolume,
      totalWeight,
    })
    .returning();

  // Insert reinforcement bars — skip confidence < 0.5; use calcBar for cut lengths
  let barsCreated = 0;
  const qualifiedBars = reinforcementBars.filter(b => (b.confidence ?? 1) >= 0.5);
  if (qualifiedBars.length > 0) {
    const barRows = qualifiedBars.map((b, idx) => {
      const barCalcInput = {
        diameter: Number(b.diameter),
        quantity: Number(b.quantity),
        shapeCode: b.shapeCode ?? "00",
        dimensionA: b.dimensionA ?? b.bendingLength ?? 0,
        dimensionB: b.dimensionB ?? 0,
        dimensionC: b.dimensionC ?? 0,
        dimensionD: 0,
      };
      const calcs = calcBar(barCalcInput);
      return {
        elementId: element.id,
        barType: b.barType ?? "main",
        barMark: b.barMark || String.fromCharCode(65 + idx),
        diameter: Number(b.diameter),
        quantity: Number(b.quantity),
        shapeCode: b.shapeCode ?? "00",
        spacing: b.spacing ?? null,
        dimensionA: b.dimensionA ?? b.bendingLength ?? null,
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

  // Insert lifting anchors as embedded items with itemType = 'lifting_anchor'
  let anchorsCreated = 0;
  const qualifiedAnchors = liftingAnchors.filter(a => (a.confidence ?? 1) >= 0.5);
  if (qualifiedAnchors.length > 0) {
    const anchorRows = qualifiedAnchors.map(a => ({
      elementId: element.id,
      itemType: "lifting_anchor",
      description: `${a.anchorType}${a.capacity ? ` (${a.capacity} kN)` : ""}`,
      quantity: Number(a.quantity),
    }));
    const inserted = await db.insert(embeddedItemsTable).values(anchorRows).returning();
    anchorsCreated = inserted.length;
  }

  // Insert embedded items
  let embeddedItemsCreated = 0;
  const qualifiedItems = embeddedItems.filter(e => (e.confidence ?? 1) >= 0.5);
  if (qualifiedItems.length > 0) {
    const embRows = qualifiedItems.map(e => ({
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
