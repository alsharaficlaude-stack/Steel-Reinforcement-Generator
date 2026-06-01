import { useState, useCallback, useRef } from "react";
import { useLocation } from "wouter";
import { useListProjects } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import {
  Upload, FileImage, FileScan, AlertTriangle, CheckCircle2,
  Loader2, Brain, ArrowRight, RotateCcw, ChevronRight, Info
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

interface ExtractedBar {
  barType: string;
  barMark?: string;
  diameter: number;
  quantity: number;
  shapeCode?: string;
  lengthA?: number;
  spacing?: number;
  confidence: number;
}

interface ExtractedEmbeddedItem {
  itemType: string;
  description?: string;
  quantity: number;
  confidence: number;
}

interface AnalysisResult {
  aiAnalyzed: boolean;
  fileName: string;
  fileType: string;
  elementType: string | null;
  elementName: string | null;
  drawingNumber: string | null;
  concreteGrade: string | null;
  cover: number | null;
  dimensions: Record<string, number> | null;
  reinforcementBars: ExtractedBar[];
  embeddedItems: ExtractedEmbeddedItem[];
  overallConfidence: number;
  missingFields: string[];
  rawText: string | null;
}

// ─── Confidence badge ─────────────────────────────────────────────────────────

function ConfidenceBadge({ value }: { value: number }) {
  if (value >= 0.85) return <Badge className="bg-emerald-600 text-white text-xs">High {Math.round(value * 100)}%</Badge>;
  if (value >= 0.60) return <Badge className="bg-amber-500 text-white text-xs">Med {Math.round(value * 100)}%</Badge>;
  return <Badge className="bg-red-600 text-white text-xs">Low {Math.round(value * 100)}%</Badge>;
}

// ─── ELEMENT_TYPES ─────────────────────────────────────────────────────────────

const ELEMENT_TYPES = [
  { id: "beam", label: "Beam" }, { id: "column", label: "Column" },
  { id: "slab", label: "Slab" }, { id: "hollow_core_slab", label: "Hollow Core Slab" },
  { id: "double_tee", label: "Double Tee" }, { id: "wall_panel", label: "Wall Panel" },
  { id: "sandwich_panel", label: "Sandwich Panel" }, { id: "staircase", label: "Staircase" },
  { id: "pile", label: "Pile" }, { id: "pipe", label: "Pipe" },
  { id: "jacking_pipe", label: "Jacking Pipe" }, { id: "box_culvert", label: "Box Culvert" },
  { id: "manhole_ring", label: "Manhole Ring" }, { id: "manhole_base", label: "Manhole Base" },
  { id: "u_drain", label: "U-Drain" }, { id: "l_wall", label: "L-Wall" },
  { id: "tunnel_segment", label: "Tunnel Segment" }, { id: "custom", label: "Custom" },
];

const CONCRETE_GRADES = [
  "C25/30", "C28/35", "C30/37", "C32/40", "C35/45", "C40/50",
  "C45/55", "C50/60", "C55/67", "C60/75",
];

// ─── Upload Phase ─────────────────────────────────────────────────────────────

function UploadPhase({ onUploaded }: { onUploaded: (r: AnalysisResult) => void }) {
  const [dragging, setDragging] = useState(false);
  const [analysing, setAnalysing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const analyse = useCallback(async (file: File) => {
    const allowed = ["image/png", "image/jpeg", "image/jpg", "image/tiff", "application/pdf"];
    if (!allowed.includes(file.type)) {
      toast({ title: "Unsupported format", description: "Upload PNG, JPG, TIFF or PDF.", variant: "destructive" });
      return;
    }
    setAnalysing(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const resp = await fetch(`${import.meta.env.BASE_URL}api/drawing-recognition/analyse`, {
        method: "POST",
        body: fd,
      });
      if (!resp.ok) throw new Error(await resp.text());
      const result: AnalysisResult = await resp.json();
      onUploaded(result);
    } catch (err) {
      toast({ title: "Analysis failed", description: String(err), variant: "destructive" });
    } finally {
      setAnalysing(false);
    }
  }, [onUploaded, toast]);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) analyse(file);
  }, [analyse]);

  const onFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) analyse(file);
  }, [analyse]);

  return (
    <div className="max-w-2xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-bold">AI Drawing Recognition</h1>
        <p className="text-muted-foreground mt-1">
          Upload an engineering drawing — the AI extracts element type, dimensions, reinforcement, and embedded items automatically.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Brain className="w-5 h-5 text-primary" />
            Upload Drawing
          </CardTitle>
          <CardDescription>Supports PNG, JPG, TIFF (vision AI) and PDF (text extraction). DWG/DXF not yet supported.</CardDescription>
        </CardHeader>
        <CardContent>
          <div
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            onClick={() => !analysing && inputRef.current?.click()}
            className={cn(
              "border-2 border-dashed rounded-lg p-16 text-center cursor-pointer transition-colors select-none",
              dragging ? "border-primary bg-primary/5" : "border-border hover:border-primary/50 hover:bg-accent/20",
              analysing && "pointer-events-none opacity-60"
            )}
          >
            {analysing ? (
              <div className="flex flex-col items-center gap-4">
                <Loader2 className="w-12 h-12 text-primary animate-spin" />
                <p className="font-medium text-lg">Analysing drawing…</p>
                <p className="text-sm text-muted-foreground">Extracting dimensions, reinforcement, and embedded items</p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-4">
                <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
                  <Upload className="w-8 h-8 text-primary" />
                </div>
                <div>
                  <p className="font-medium text-lg">Drop your drawing here</p>
                  <p className="text-sm text-muted-foreground mt-1">or click to browse files</p>
                </div>
                <div className="flex gap-2 mt-2">
                  {["PNG", "JPG", "TIFF", "PDF"].map(f => (
                    <Badge key={f} variant="outline" className="text-xs">{f}</Badge>
                  ))}
                </div>
              </div>
            )}
            <input ref={inputRef} type="file" accept=".png,.jpg,.jpeg,.tiff,.pdf" className="hidden" onChange={onFileChange} />
          </div>
        </CardContent>
      </Card>

      <Card className="border-dashed">
        <CardContent className="pt-6">
          <div className="flex gap-3">
            <Info className="w-5 h-5 text-muted-foreground shrink-0 mt-0.5" />
            <div className="text-sm text-muted-foreground space-y-1">
              <p><strong className="text-foreground">With OpenAI key (OPENAI_API_KEY):</strong> GPT-4o vision reads the drawing directly — highest accuracy for images.</p>
              <p><strong className="text-foreground">Without key / PDF:</strong> Rule-based text extraction — works well for text-heavy PDFs and standardised drawing formats.</p>
              <p>All extracted values are editable before creating the element.</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ─── Review Phase ─────────────────────────────────────────────────────────────

function ReviewPhase({
  result,
  onReset,
}: {
  result: AnalysisResult;
  onReset: () => void;
}) {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { data: projects = [] } = useListProjects();

  const [projectId, setProjectId] = useState<string>("");
  const [elementName, setElementName] = useState(result.elementName ?? "");
  const [elementType, setElementType] = useState(result.elementType ?? "");
  const [drawingNumber, setDrawingNumber] = useState(result.drawingNumber ?? "");
  const [concreteGrade, setConcreteGrade] = useState(result.concreteGrade ?? "");
  const [cover, setCover] = useState(String(result.cover ?? ""));
  const [dims, setDims] = useState<Record<string, string>>(() => {
    const d: Record<string, string> = {};
    if (result.dimensions) {
      for (const [k, v] of Object.entries(result.dimensions)) d[k] = String(v);
    } else {
      d.length = ""; d.width = ""; d.height = "";
    }
    return d;
  });
  const [bars, setBars] = useState<ExtractedBar[]>(result.reinforcementBars);
  const [embItems, setEmbItems] = useState<ExtractedEmbeddedItem[]>(result.embeddedItems);
  const [submitting, setSubmitting] = useState(false);

  const missingNow: string[] = [];
  if (!projectId) missingNow.push("project");
  if (!elementName.trim()) missingNow.push("elementName");
  if (!elementType) missingNow.push("elementType");
  if (!concreteGrade) missingNow.push("concreteGrade");
  if (!cover) missingNow.push("cover");
  if (!dims.length || !dims.width) missingNow.push("dimensions");

  const handleApprove = async () => {
    if (missingNow.length > 0) {
      toast({ title: "Missing required fields", description: missingNow.join(", "), variant: "destructive" });
      return;
    }
    setSubmitting(true);
    try {
      const numDims: Record<string, number> = {};
      for (const [k, v] of Object.entries(dims)) {
        if (v) numDims[k] = parseFloat(v);
      }
      const resp = await fetch(`${import.meta.env.BASE_URL}api/drawing-recognition/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: parseInt(projectId),
          elementName: elementName.trim(),
          elementType,
          drawingNumber: drawingNumber || null,
          concreteGrade,
          cover: parseFloat(cover),
          dimensions: numDims,
          reinforcementBars: bars,
          embeddedItems: embItems,
        }),
      });
      if (!resp.ok) throw new Error(await resp.text());
      const { elementId, message } = await resp.json() as { elementId: number; message: string };
      toast({ title: "Element created", description: message });
      setLocation(`/elements/${elementId}`);
    } catch (err) {
      toast({ title: "Failed to create element", description: String(err), variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold">Review Extracted Data</h1>
          <div className="flex items-center gap-3 mt-1">
            <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <FileImage className="w-4 h-4" />
              <span>{result.fileName}</span>
            </div>
            {result.aiAnalyzed ? (
              <Badge className="bg-violet-600 text-white text-xs flex items-center gap-1">
                <Brain className="w-3 h-3" /> GPT-4o Vision
              </Badge>
            ) : (
              <Badge variant="secondary" className="text-xs flex items-center gap-1">
                <FileScan className="w-3 h-3" /> Rule-based
              </Badge>
            )}
            <ConfidenceBadge value={result.overallConfidence} />
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={onReset}>
          <RotateCcw className="w-4 h-4 mr-2" /> New drawing
        </Button>
      </div>

      {/* Missing fields banner */}
      {missingNow.length > 0 && (
        <div className="flex gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-medium text-amber-300">Fields need your input</p>
            <p className="text-muted-foreground mt-0.5">{missingNow.join(", ")} — fill these in before approving.</p>
          </div>
        </div>
      )}

      {/* Project selector */}
      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-base">Target Project</CardTitle></CardHeader>
        <CardContent>
          <Select value={projectId} onValueChange={setProjectId}>
            <SelectTrigger className={cn(!projectId && "border-amber-500")}>
              <SelectValue placeholder="Select project…" />
            </SelectTrigger>
            <SelectContent>
              {projects.map(p => (
                <SelectItem key={p.id} value={String(p.id)}>{p.name}</SelectItem>
              ))}
              {projects.length === 0 && (
                <SelectItem value="" disabled>No projects — create one first</SelectItem>
              )}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* Element details */}
      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-base">Element Details</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label>Element Name <span className="text-red-400">*</span></Label>
            <Input value={elementName} onChange={e => setElementName(e.target.value)}
              placeholder="e.g. B-01" className={cn(!elementName && "border-amber-500")} />
          </div>
          <div className="space-y-1.5">
            <Label>Drawing Number</Label>
            <Input value={drawingNumber} onChange={e => setDrawingNumber(e.target.value)} placeholder="e.g. DRG-001" />
          </div>
          <div className="space-y-1.5">
            <Label>Element Type <span className="text-red-400">*</span></Label>
            <Select value={elementType} onValueChange={setElementType}>
              <SelectTrigger className={cn(!elementType && "border-amber-500")}>
                <SelectValue placeholder="Select type…" />
              </SelectTrigger>
              <SelectContent>
                {ELEMENT_TYPES.map(t => <SelectItem key={t.id} value={t.id}>{t.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Concrete Grade <span className="text-red-400">*</span></Label>
            <Select value={concreteGrade} onValueChange={setConcreteGrade}>
              <SelectTrigger className={cn(!concreteGrade && "border-amber-500")}>
                <SelectValue placeholder="Select grade…" />
              </SelectTrigger>
              <SelectContent>
                {CONCRETE_GRADES.map(g => <SelectItem key={g} value={g}>{g}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Cover (mm) <span className="text-red-400">*</span></Label>
            <Input type="number" value={cover} onChange={e => setCover(e.target.value)}
              placeholder="40" className={cn(!cover && "border-amber-500")} />
          </div>
        </CardContent>
      </Card>

      {/* Dimensions */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center justify-between">
            Dimensions (mm)
            {result.dimensions ? (
              <ConfidenceBadge value={result.overallConfidence} />
            ) : (
              <Badge className="bg-amber-500 text-white text-xs">Not extracted</Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-3 gap-4">
          {Object.keys(dims).map(key => (
            <div key={key} className="space-y-1.5">
              <Label className="capitalize">{key}</Label>
              <Input
                type="number"
                value={dims[key]}
                onChange={e => setDims(d => ({ ...d, [key]: e.target.value }))}
                placeholder="mm"
                className={cn((!dims[key]) && "border-amber-500")}
              />
            </div>
          ))}
          <div className="space-y-1.5">
            <Label className="text-muted-foreground text-xs">Add field</Label>
            <Button variant="outline" size="sm" onClick={() => {
              const k = prompt("Field name (e.g. depth, flange_width):");
              if (k && !dims[k]) setDims(d => ({ ...d, [k]: "" }));
            }}>+ field</Button>
          </div>
        </CardContent>
      </Card>

      {/* Reinforcement bars */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center justify-between">
            Reinforcement Bars
            <Badge variant="secondary">{bars.length} bars</Badge>
          </CardTitle>
          <CardDescription>Extracted from drawing. Edit or remove as needed.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {bars.length === 0 && (
            <p className="text-sm text-muted-foreground py-4 text-center">No bars extracted — they will be auto-generated on element creation.</p>
          )}
          {bars.map((bar, i) => (
            <div key={i} className="flex items-center gap-3 p-3 rounded-md bg-accent/30 border border-border">
              <div className="flex-1 grid grid-cols-4 gap-3">
                <div className="space-y-0.5">
                  <p className="text-xs text-muted-foreground">Type</p>
                  <Select value={bar.barType} onValueChange={v => setBars(bs => bs.map((b, j) => j === i ? { ...b, barType: v } : b))}>
                    <SelectTrigger className="h-7 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {["main", "stirrup", "distribution", "link", "circular", "mesh"].map(t => (
                        <SelectItem key={t} value={t}>{t}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-0.5">
                  <p className="text-xs text-muted-foreground">Dia (mm)</p>
                  <Input className="h-7 text-xs" type="number" value={bar.diameter}
                    onChange={e => setBars(bs => bs.map((b, j) => j === i ? { ...b, diameter: parseFloat(e.target.value) } : b))} />
                </div>
                <div className="space-y-0.5">
                  <p className="text-xs text-muted-foreground">Qty</p>
                  <Input className="h-7 text-xs" type="number" value={bar.quantity}
                    onChange={e => setBars(bs => bs.map((b, j) => j === i ? { ...b, quantity: parseInt(e.target.value) } : b))} />
                </div>
                <div className="space-y-0.5">
                  <p className="text-xs text-muted-foreground">Confidence</p>
                  <div className="flex items-center h-7"><ConfidenceBadge value={bar.confidence} /></div>
                </div>
              </div>
              <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-destructive shrink-0"
                onClick={() => setBars(bs => bs.filter((_, j) => j !== i))}>✕</Button>
            </div>
          ))}
          <Button variant="outline" size="sm" onClick={() =>
            setBars(bs => [...bs, { barType: "main", diameter: 16, quantity: 4, confidence: 1.0 }])
          }>+ Add bar</Button>
        </CardContent>
      </Card>

      {/* Embedded items */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center justify-between">
            Embedded Items
            <Badge variant="secondary">{embItems.length} items</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {embItems.length === 0 && (
            <p className="text-sm text-muted-foreground py-2 text-center">No embedded items extracted.</p>
          )}
          {embItems.map((item, i) => (
            <div key={i} className="flex items-center gap-3 p-3 rounded-md bg-accent/30 border border-border">
              <div className="flex-1 grid grid-cols-3 gap-3">
                <div className="space-y-0.5">
                  <p className="text-xs text-muted-foreground">Type</p>
                  <Select value={item.itemType} onValueChange={v => setEmbItems(es => es.map((e, j) => j === i ? { ...e, itemType: v } : e))}>
                    <SelectTrigger className="h-7 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {["ferrule", "lifting_anchor", "threaded_insert", "cast_in_plate", "loop_tie", "other"].map(t => (
                        <SelectItem key={t} value={t}>{t.replace(/_/g, " ")}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-0.5">
                  <p className="text-xs text-muted-foreground">Qty</p>
                  <Input className="h-7 text-xs" type="number" value={item.quantity}
                    onChange={e => setEmbItems(es => es.map((em, j) => j === i ? { ...em, quantity: parseInt(e.target.value) } : em))} />
                </div>
                <div className="space-y-0.5">
                  <p className="text-xs text-muted-foreground">Confidence</p>
                  <div className="flex items-center h-7"><ConfidenceBadge value={item.confidence} /></div>
                </div>
              </div>
              <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-destructive shrink-0"
                onClick={() => setEmbItems(es => es.filter((_, j) => j !== i))}>✕</Button>
            </div>
          ))}
          <Button variant="outline" size="sm" onClick={() =>
            setEmbItems(es => [...es, { itemType: "ferrule", description: "", quantity: 4, confidence: 1.0 }])
          }>+ Add item</Button>
        </CardContent>
      </Card>

      {/* Approve */}
      <div className="flex justify-end gap-3 pb-8">
        <Button variant="outline" onClick={onReset}>Cancel</Button>
        <Button
          onClick={handleApprove}
          disabled={submitting || missingNow.length > 0}
          className="flex items-center gap-2"
        >
          {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
          {submitting ? "Creating element…" : "Approve & Create Element"}
          {!submitting && <ChevronRight className="w-4 h-4" />}
        </Button>
      </div>
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function DrawingRecognition() {
  const [result, setResult] = useState<AnalysisResult | null>(null);

  if (result) {
    return <ReviewPhase result={result} onReset={() => setResult(null)} />;
  }
  return <UploadPhase onUploaded={setResult} />;
}
