import { Router } from "express";
import multer from "multer";
import { createRequire } from "module";
const _require = createRequire(import.meta.url);
// eslint-disable-next-line @typescript-eslint/no-require-imports
const pdfParse = _require("pdf-parse") as (b: Buffer) => Promise<{ text: string }>;
import { db } from "@workspace/db";
import {
  elementsTable,
  reinforcementTable,
  embeddedItemsTable,
} from "@workspace/db";
import { eq } from "drizzle-orm";

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ["image/png", "image/jpeg", "image/jpg", "image/tiff", "application/pdf"];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported file type: ${file.mimetype}`));
    }
  },
});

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

// ─── Rule-based extractor (no API key required) ───────────────────────────────

function ruleBasedExtract(text: string, fileName: string) {
  const t = text.toUpperCase();

  // Element type
  const TYPE_PATTERNS: [string, string][] = [
    ["BEAM", "beam"], ["COLUMN", "column"], ["SLAB", "slab"],
    ["HOLLOW CORE", "hollow_core_slab"], ["DOUBLE TEE", "double_tee"],
    ["WALL PANEL", "wall_panel"], ["SANDWICH", "sandwich_panel"],
    ["STAIRCASE", "staircase"], ["PILE", "pile"], ["PIPE", "pipe"],
    ["JACKING", "jacking_pipe"], ["BOX CULVERT", "box_culvert"],
    ["MANHOLE RING", "manhole_ring"], ["MANHOLE BASE", "manhole_base"],
    ["U-DRAIN", "u_drain"], ["L-WALL", "l_wall"],
    ["TUNNEL SEGMENT", "tunnel_segment"],
  ];
  let elementType: string | null = null;
  for (const [pattern, type] of TYPE_PATTERNS) {
    if (t.includes(pattern)) { elementType = type; break; }
  }

  // Drawing number
  const drawingNumMatch = text.match(/(?:DWG|DRAWING|DRG)[.\s#-]*([A-Z0-9-/]+)/i)
    ?? text.match(/([A-Z]{1,4}-\d{3,6}(?:-[A-Z0-9]+)?)/);
  const drawingNumber = drawingNumMatch?.[1] ?? null;

  // Concrete grade
  const gradeMatch = text.match(/C\s?(\d{2,3})\s*\/\s*(\d{2,3})/i)
    ?? text.match(/(?:GRADE|GRADE:?)\s*(C?\d{2,3})/i);
  const concreteGrade = gradeMatch ? `C${gradeMatch[1]}/${gradeMatch[2] ?? parseInt(gradeMatch[1]) + 5}` : null;

  // Cover
  const coverMatch = text.match(/(?:COVER|CLR|NOMINAL COVER)[:\s=]+(\d+)\s*(?:mm)?/i)
    ?? text.match(/(\d+)\s*mm\s+COVER/i);
  const cover = coverMatch ? parseInt(coverMatch[1]) : null;

  // Dimensions (mm values)
  const numPairs = [...text.matchAll(/(\d{3,5})\s*(?:×|x|X|by)\s*(\d{3,5})(?:\s*(?:×|x|X|by)\s*(\d{3,5}))?/g)];
  let dimensions: Record<string, number> | null = null;
  if (numPairs.length > 0) {
    const [, a, b, c] = numPairs[0];
    if (c) {
      dimensions = { length: parseInt(c), width: parseInt(a), height: parseInt(b) };
    } else {
      dimensions = { length: 3000, width: parseInt(a), height: parseInt(b) };
    }
  }

  // Bars — patterns like "16T12", "H16@200", "R10-200", "8Y20"
  const barPattern = /(\d+)\s*[THYRBM]\s*(\d+)\s*(?:@|-)(\d+)/gi;
  const barPattern2 = /(\d+)\s*[THYRBM]\s*(\d+)/gi;
  const bars: Array<{
    barType: string; diameter: number; quantity: number;
    spacing?: number; confidence: number; barMark?: string;
  }> = [];

  const markPattern = /BAR\s+MARK[:\s]+([A-Z0-9]+)/gi;
  const marks: string[] = [];
  let mp;
  while ((mp = markPattern.exec(text)) !== null) marks.push(mp[1]);

  let m;
  while ((m = barPattern.exec(text)) !== null) {
    bars.push({
      barType: bars.length === 0 ? "main" : "stirrup",
      diameter: parseInt(m[2]),
      quantity: parseInt(m[1]),
      spacing: parseInt(m[3]),
      confidence: 0.75,
      barMark: marks[bars.length],
    });
  }
  if (bars.length === 0) {
    while ((m = barPattern2.exec(text)) !== null) {
      bars.push({
        barType: bars.length === 0 ? "main" : "distribution",
        diameter: parseInt(m[2]),
        quantity: parseInt(m[1]),
        confidence: 0.55,
        barMark: marks[bars.length],
      });
    }
  }

  // Embedded items — look for keywords
  const embedded: Array<{ itemType: string; description: string; quantity: number; confidence: number }> = [];
  const ITEM_PATTERNS: [RegExp, string, string][] = [
    [/(\d+)\s*(?:NO|NR|No|NOS)?\.?\s*FERRULE/gi, "ferrule", "Ferrule"],
    [/(\d+)\s*(?:NO|NR|No|NOS)?\.?\s*LIFTING\s*ANCHOR/gi, "lifting_anchor", "Lifting anchor"],
    [/(\d+)\s*(?:NO|NR|No|NOS)?\.?\s*THREADED\s*INSERT/gi, "threaded_insert", "Threaded insert"],
    [/(\d+)\s*(?:NO|NR|No|NOS)?\.?\s*CAST.IN\s*PLATE/gi, "cast_in_plate", "Cast-in plate"],
    [/(\d+)\s*(?:NO|NR|No|NOS)?\.?\s*LOOP\s*TIE/gi, "loop_tie", "Loop tie"],
  ];
  for (const [re, type, desc] of ITEM_PATTERNS) {
    let em;
    while ((em = re.exec(text)) !== null) {
      embedded.push({ itemType: type, description: desc, quantity: parseInt(em[1]), confidence: 0.7 });
    }
  }

  // Missing fields
  const missingFields: string[] = [];
  if (!elementType) missingFields.push("elementType");
  if (!concreteGrade) missingFields.push("concreteGrade");
  if (cover === null) missingFields.push("cover");
  if (!dimensions) missingFields.push("dimensions");

  const confidence = 1 - (missingFields.length / 4) * 0.4 - (bars.length === 0 ? 0.1 : 0);

  return {
    elementType,
    elementName: null as string | null,
    drawingNumber,
    concreteGrade,
    cover,
    dimensions,
    reinforcementBars: bars,
    embeddedItems: embedded,
    overallConfidence: Math.max(0.1, Math.min(0.99, confidence)),
    missingFields,
    rawText: text.slice(0, 500) || null,
  };
}

// ─── GPT-4o vision extractor ──────────────────────────────────────────────────

async function gptVisionExtract(
  buffer: Buffer,
  mimeType: string,
  fileName: string
) {
  const { default: OpenAI } = await import("openai");
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

  const base64 = buffer.toString("base64");
  const dataUrl = `data:${mimeType};base64,${base64}`;

  const systemPrompt = `You are an expert precast concrete structural engineer.
Analyse the supplied engineering drawing image and extract all available information.
Return ONLY valid JSON with this exact structure:
{
  "elementType": "beam|column|slab|hollow_core_slab|double_tee|wall_panel|sandwich_panel|staircase|pile|pipe|jacking_pipe|box_culvert|manhole_ring|manhole_base|u_drain|l_wall|tunnel_segment|custom|null",
  "elementName": "string or null",
  "drawingNumber": "string or null",
  "concreteGrade": "e.g. C40/50 or null",
  "cover": number_in_mm_or_null,
  "dimensions": {"length": mm, "width": mm, "height": mm} or null,
  "reinforcementBars": [
    {"barType":"main|stirrup|distribution|link|circular|mesh","barMark":"A1","diameter":16,"quantity":4,"shapeCode":"00","lengthA":5800,"spacing":200,"confidence":0.9}
  ],
  "embeddedItems": [
    {"itemType":"ferrule|lifting_anchor|threaded_insert|cast_in_plate|loop_tie|other","description":"text","quantity":2,"confidence":0.8}
  ],
  "overallConfidence": 0.0_to_1.0,
  "missingFields": ["list of field names not found"]
}`;

  const response = await client.chat.completions.create({
    model: "gpt-4o",
    max_tokens: 2000,
    messages: [
      { role: "system", content: systemPrompt },
      {
        role: "user",
        content: [
          { type: "text", text: `Analyse this engineering drawing: ${fileName}` },
          { type: "image_url", image_url: { url: dataUrl, detail: "high" } },
        ],
      },
    ],
    response_format: { type: "json_object" },
  });

  const raw = response.choices[0]?.message?.content ?? "{}";
  return JSON.parse(raw) as ReturnType<typeof ruleBasedExtract>;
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
    let extracted: ReturnType<typeof ruleBasedExtract>;
    let aiAnalyzed = false;

    try {
      if (process.env.OPENAI_API_KEY && mimetype.startsWith("image/")) {
        extracted = await gptVisionExtract(buffer, mimetype, originalname);
        aiAnalyzed = true;
      } else if (mimetype === "application/pdf") {
        let pdfText = "";
        try {
          const data = await pdfParse(buffer);
          pdfText = data.text;
        } catch {
          // Not a valid PDF binary; fall back to reading as UTF-8 text
          pdfText = buffer.toString("utf-8");
        }
        extracted = ruleBasedExtract(pdfText, originalname);
      } else {
        // Image but no API key — extract nothing meaningful from binary,
        // return empty scaffolding so the engineer fills in manually
        extracted = ruleBasedExtract("", originalname);
      }

      res.json({
        aiAnalyzed,
        fileName: originalname,
        fileType: mimetype,
        ...extracted,
      });
    } catch (err: unknown) {
      req.log.error({ err }, "drawing analysis failed");
      res.status(500).json({ error: "Analysis failed", detail: String(err) });
    }
  }
);

// ─── POST /drawing-recognition/approve ───────────────────────────────────────

router.post("/drawing-recognition/approve", async (req, res) => {
  const {
    projectId,
    elementName,
    elementType,
    drawingNumber,
    concreteGrade,
    cover,
    dimensions,
    reinforcementBars = [],
    embeddedItems = [],
  } = req.body as {
    projectId: number;
    elementName: string;
    elementType: string;
    drawingNumber?: string;
    concreteGrade: string;
    cover: number;
    dimensions: Record<string, number>;
    reinforcementBars: Array<Record<string, unknown>>;
    embeddedItems: Array<Record<string, unknown>>;
  };

  const concreteVolume = computeConcreteVolume(dimensions, elementType);
  const totalWeight = concreteVolume * 2400;

  const [element] = await db
    .insert(elementsTable)
    .values({
      projectId,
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

  // Insert reinforcement bars
  let reinforcementCount = 0;
  if (reinforcementBars.length > 0) {
    const barRows = reinforcementBars.map((b, idx) => ({
      elementId: element.id,
      barType: (b.barType as string) ?? "main",
      barMark: (b.barMark as string) || String.fromCharCode(65 + idx),
      diameter: Number(b.diameter),
      quantity: Number(b.quantity),
      shapeCode: (b.shapeCode as string) ?? "00",
      dimensionA: b.lengthA !== undefined ? Number(b.lengthA) : null,
      dimensionB: b.lengthB !== undefined ? Number(b.lengthB) : null,
      dimensionC: b.lengthC !== undefined ? Number(b.lengthC) : null,
      spacing: b.spacing !== undefined ? Number(b.spacing) : null,
    }));
    const inserted = await db.insert(reinforcementTable).values(barRows).returning();
    reinforcementCount = inserted.length;
  }

  // Insert embedded items
  let embeddedItemCount = 0;
  if (embeddedItems.length > 0) {
    const embRows = embeddedItems.map((e) => ({
      elementId: element.id,
      itemType: (e.itemType as string) ?? "other",
      description: (e.description as string) ?? null,
      quantity: Number(e.quantity),
    }));
    const inserted = await db.insert(embeddedItemsTable).values(embRows).returning();
    embeddedItemCount = inserted.length;
  }

  res.status(201).json({
    elementId: element.id,
    reinforcementCount,
    embeddedItemCount,
    message: `Element "${elementName}" created with ${reinforcementCount} bars and ${embeddedItemCount} embedded items.`,
  });
});

export default router;
