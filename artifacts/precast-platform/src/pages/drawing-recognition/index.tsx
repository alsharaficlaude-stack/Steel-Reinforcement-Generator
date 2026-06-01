import { useState, useRef, useCallback } from "react";
import { useLocation } from "wouter";
import { useListProjects } from "@workspace/api-client-react";
import {
  Upload, FileImage, FileText, ScanLine, ChevronLeft,
  AlertTriangle, CheckCircle, Loader2, X, RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ConfidenceBadge } from "@/components/drawing-recognition/confidence-badge";
import { DimensionEditor } from "@/components/drawing-recognition/dimension-editor";
import { ReinforcementTable, type EditableBar } from "@/components/drawing-recognition/reinforcement-table";
import { EmbeddedItemsTable, type EditableEmbeddedItem } from "@/components/drawing-recognition/embedded-items-table";
import { cn } from "@/lib/utils";

// ─── Types ────────────────────────────────────────────────────────────────────

interface ExtractedLiftingAnchor {
  anchorType: string;
  capacity?: number | null;
  quantity: number;
  confidence: number;
}

interface AnalysisResult {
  aiAnalyzed: boolean;
  fileName: string;
  fileType: string;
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
  reinforcementBars: EditableBar[];
  liftingAnchors: ExtractedLiftingAnchor[];
  embeddedItems: EditableEmbeddedItem[];
  drawingNotes: string | null;
  overallConfidence: number;
  missingFields: string[];
  recommendedActions: string[];
  rawText: string | null;
}

type Phase = "upload" | "analyzing" | "review";

const ELEMENT_TYPES = [
  "beam", "column", "slab", "hollow_core_slab", "double_tee", "wall_panel",
  "sandwich_panel", "staircase", "pile", "pipe", "jacking_pipe", "box_culvert",
  "manhole_ring", "manhole_base", "u_drain", "l_wall", "tunnel_segment", "custom",
];

const ANALYSIS_MESSAGES = [
  "Uploading drawing…",
  "Analysing drawing…",
  "Extracting dimensions…",
  "Reading reinforcement callouts…",
  "Generating report…",
];

const MISSING_FIELD_LABELS: Record<string, string> = {
  elementType: "Element Type",
  concreteGrade: "Concrete Grade",
  cover: "Nominal Cover (mm)",
  dimensions: "Dimensions",
  exposureClass: "Exposure Class",
};

// ─── Component ────────────────────────────────────────────────────────────────

export default function DrawingRecognitionPage() {
  const [, setLocation] = useLocation();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const analysisTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [phase, setPhase] = useState<Phase>("upload");
  const [file, setFile] = useState<File | null>(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState<string | null>(null);
  const [msgIdx, setMsgIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [projectId, setProjectId] = useState<string>("none");

  // Editable state for review phase
  const [editType, setEditType] = useState("");
  const [editName, setEditName] = useState("");
  const [editGrade, setEditGrade] = useState("");
  const [editCover, setEditCover] = useState("");
  const [editExposure, setEditExposure] = useState("");
  const [editDims, setEditDims] = useState<Record<string, number>>({});
  const [editBars, setEditBars] = useState<EditableBar[]>([]);
  const [editAnchors, setEditAnchors] = useState<ExtractedLiftingAnchor[]>([]);
  const [editItems, setEditItems] = useState<EditableEmbeddedItem[]>([]);
  const [missingValues, setMissingValues] = useState<Record<string, string>>({});

  const [approving, setApproving] = useState(false);

  const { data: projects = [] } = useListProjects();

  // ─── File selection ──────────────────────────────────────────────────────

  const handleFileSelect = useCallback((selected: File) => {
    setFile(selected);
    setError(null);
    setFilePreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return selected.type.startsWith("image/") ? URL.createObjectURL(selected) : null;
    });
  }, []);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const dropped = e.dataTransfer.files[0];
    if (dropped) handleFileSelect(dropped);
  }, [handleFileSelect]);

  const onInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) handleFileSelect(f);
  };

  // ─── Upload & analyse ────────────────────────────────────────────────────

  const startAnalysis = async () => {
    if (!file) return;
    setError(null);
    setPhase("analyzing");
    setMsgIdx(0);
    setProgress(0);

    let tick = 0;
    analysisTimerRef.current = setInterval(() => {
      tick++;
      setProgress(Math.min(90, tick * 6));
      setMsgIdx(Math.min(ANALYSIS_MESSAGES.length - 1, Math.floor(tick / 3)));
    }, 600);

    try {
      const formData = new FormData();
      formData.append("file", file);
      if (projectId && projectId !== "none") formData.append("projectId", projectId);

      const resp = await fetch("/api/drawing-recognition/analyse", {
        method: "POST",
        body: formData,
      });

      if (analysisTimerRef.current) clearInterval(analysisTimerRef.current);

      if (!resp.ok) {
        const body = await resp.json().catch(() => ({ error: resp.statusText })) as { error: string };
        setError(body.error ?? "Analysis failed");
        setPhase("upload");
        return;
      }

      const data = await resp.json() as AnalysisResult;
      setProgress(100);

      setResult(data);
      setEditType(data.elementType ?? "");
      setEditName(data.elementName ?? "");
      setEditGrade(data.concreteGrade ?? "");
      setEditCover(data.cover !== null ? String(data.cover) : "");
      setEditExposure(data.exposureClass ?? "");
      setEditDims(data.dimensions ?? {});
      setEditBars(
        (data.reinforcementBars ?? []).map((b, i) => ({
          barMark: (b as unknown as Record<string, string>)["barMark"] || String.fromCharCode(65 + i),
          barType: b.barType ?? "main",
          shapeCode: (b as unknown as Record<string, string>)["shapeCode"] ?? "00",
          diameter: Number(b.diameter),
          quantity: Number(b.quantity),
          spacing: (b as unknown as Record<string, number | null>)["spacing"] ?? null,
          dimensionA: (b as unknown as Record<string, number | null>)["dimensionA"] ?? null,
          location: (b as unknown as Record<string, string>)["location"] ?? "",
          grade: (b as unknown as Record<string, string>)["grade"] ?? "B500B",
          confidence: Number(b.confidence),
        }))
      );
      setEditAnchors(data.liftingAnchors ?? []);
      setEditItems(
        (data.embeddedItems ?? []).map((e) => ({
          itemType: e.itemType ?? "",
          description: e.description ?? "",
          quantity: Number(e.quantity),
          confidence: Number(e.confidence),
        }))
      );
      setMissingValues({});

      setTimeout(() => setPhase("review"), 400);
    } catch (err) {
      if (analysisTimerRef.current) clearInterval(analysisTimerRef.current);
      setError(String(err));
      setPhase("upload");
    }
  };

  // ─── Approve ─────────────────────────────────────────────────────────────

  const canApprove =
    Boolean(editType || missingValues["elementType"]) &&
    Boolean(editName || missingValues["elementName"]) &&
    Boolean(editGrade || missingValues["concreteGrade"]) &&
    Boolean(editCover || missingValues["cover"]);

  const handleApprove = async () => {
    setApproving(true);
    try {
      const finalType = editType || missingValues["elementType"] || "custom";
      const finalName = editName || missingValues["elementName"] || "Unnamed Element";
      const finalGrade = editGrade || missingValues["concreteGrade"] || "C35/45";
      const finalCover = parseFloat(editCover || missingValues["cover"] || "40");
      const finalDims = Object.keys(editDims).length > 0 ? editDims : { length: 1000, width: 500, height: 300 };

      const body = {
        ...(projectId && projectId !== "none" ? { projectId: parseInt(projectId) } : {}),
        elementName: finalName,
        elementType: finalType,
        drawingNumber: result?.drawingNumber ?? null,
        concreteGrade: finalGrade,
        cover: finalCover,
        dimensions: finalDims,
        reinforcementBars: editBars,
        liftingAnchors: editAnchors,
        embeddedItems: editItems,
      };

      const resp = await fetch("/api/drawing-recognition/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!resp.ok) {
        const err = await resp.json().catch(() => ({ error: resp.statusText })) as { error: string };
        setError(err.error ?? "Approve failed");
        return;
      }

      const res = await resp.json() as { elementId: number };
      setLocation(`/elements/${res.elementId}`);
    } catch (err) {
      setError(String(err));
    } finally {
      setApproving(false);
    }
  };

  const resetUpload = () => {
    setPhase("upload");
    setFile(null);
    setResult(null);
    setError(null);
    setFilePreviewUrl((prev) => { if (prev) URL.revokeObjectURL(prev); return null; });
  };

  // ─── Render ──────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="border-b px-6 py-4 flex items-center gap-3 shrink-0">
        <ScanLine className="text-primary" size={22} />
        <div>
          <h1 className="text-lg font-semibold">AI Drawing Recognition</h1>
          <p className="text-xs text-muted-foreground">Upload an engineering drawing to extract element data automatically</p>
        </div>
        {phase === "review" && (
          <Button variant="ghost" size="sm" onClick={resetUpload} className="ml-auto gap-1.5">
            <ChevronLeft size={14} /> New upload
          </Button>
        )}
      </div>

      <div className="flex-1 overflow-auto p-6">
        {/* ── UPLOAD / ANALYZING PHASE ── */}
        {(phase === "upload" || phase === "analyzing") && (
          <div className="max-w-xl mx-auto space-y-6">
            {error && (
              <div className="flex items-start gap-2 p-3 rounded-md bg-destructive/10 text-destructive text-sm border border-destructive/20">
                <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Drop zone */}
            <div
              className={cn(
                "border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors",
                file ? "border-primary/50 bg-primary/5" : "border-muted-foreground/30 hover:border-primary/40 hover:bg-muted/30"
              )}
              onDragOver={(e) => e.preventDefault()}
              onDrop={onDrop}
              onClick={() => fileInputRef.current?.click()}
            >
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                accept=".png,.jpg,.jpeg,.tiff,.pdf,.dwg,.dxf,.ifc"
                onChange={onInputChange}
              />

              {file && filePreviewUrl ? (
                <img src={filePreviewUrl} alt="Preview" className="max-h-40 mx-auto rounded-md mb-3 object-contain" />
              ) : file ? (
                <div className="flex flex-col items-center gap-2 mb-3">
                  <FileText size={40} className="text-muted-foreground" />
                  <span className="text-sm font-medium">{file.name}</span>
                </div>
              ) : (
                <Upload size={40} className="text-muted-foreground mx-auto mb-3" />
              )}

              <p className="text-sm font-medium">
                {file ? file.name : "Drag & drop or click to upload"}
              </p>

              {!file && (
                <div className="flex flex-wrap justify-center gap-1.5 mt-2">
                  {["PNG", "JPG", "TIFF", "PDF", "DWG", "DXF", "IFC"].map((fmt) => (
                    <Badge key={fmt} variant="secondary" className="text-[10px] px-1.5 py-0">{fmt}</Badge>
                  ))}
                </div>
              )}

              {file && (
                <div className="flex items-center justify-center gap-2 mt-2">
                  <Badge variant="secondary" className="text-xs">
                    <FileImage size={11} className="mr-1" />
                    {(file.size / 1024).toFixed(0)} KB
                  </Badge>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    onClick={(e) => { e.stopPropagation(); resetUpload(); }}
                  >
                    <X size={12} />
                  </Button>
                </div>
              )}
            </div>

            {/* Optional project selector */}
            <div className="space-y-1.5">
              <Label className="text-sm text-muted-foreground">Associate with project (optional)</Label>
              <Select value={projectId} onValueChange={setProjectId}>
                <SelectTrigger>
                  <SelectValue placeholder="No project — standalone element" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No project — standalone element</SelectItem>
                  {projects.map((p) => (
                    <SelectItem key={p.id} value={String(p.id)}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Progress bar while analysing */}
            {phase === "analyzing" && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <Loader2 size={12} className="animate-spin" />
                    {ANALYSIS_MESSAGES[msgIdx]}
                  </span>
                  <span>{progress}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full transition-all duration-500"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            )}

            <Button
              className="w-full"
              disabled={!file || phase === "analyzing"}
              onClick={startAnalysis}
            >
              {phase === "analyzing" ? (
                <><Loader2 size={15} className="animate-spin mr-2" />Analysing…</>
              ) : (
                <><ScanLine size={15} className="mr-2" />Analyse Drawing</>
              )}
            </Button>
          </div>
        )}

        {/* ── REVIEW PHASE ── */}
        {phase === "review" && result && (
          <div className="space-y-4">
            {error && (
              <div className="flex items-start gap-2 p-3 rounded-md bg-destructive/10 text-destructive text-sm border border-destructive/20">
                <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Missing fields banner */}
            {result.missingFields.length > 0 && (
              <div className="rounded-md border border-orange-200 bg-orange-50 p-4 space-y-3">
                <div className="flex items-center gap-2 text-orange-700 font-medium text-sm">
                  <AlertTriangle size={15} />
                  The following information could not be extracted. Please provide these values:
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {result.missingFields.map((field) => (
                    <div key={field} className="space-y-1">
                      <Label className="text-xs text-orange-700">
                        {MISSING_FIELD_LABELS[field] ?? field}
                      </Label>
                      <Input
                        className="h-8 text-sm border-orange-300"
                        placeholder={`Enter ${MISSING_FIELD_LABELS[field] ?? field}`}
                        value={missingValues[field] ?? ""}
                        onChange={(e) => setMissingValues((p) => ({ ...p, [field]: e.target.value }))}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Two-column layout */}
            <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-4 items-start">

              {/* ── Left panel ── */}
              <div className="space-y-3">
                {/* Drawing preview */}
                <Card>
                  <CardContent className="p-3">
                    {filePreviewUrl ? (
                      <img
                        src={filePreviewUrl}
                        alt="Drawing"
                        className="w-full rounded object-contain max-h-60"
                      />
                    ) : result.rawText ? (
                      <div className="space-y-1">
                        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                          Extracted Text Preview
                        </p>
                        <pre className="text-xs text-muted-foreground whitespace-pre-wrap break-words bg-muted/40 rounded p-2 max-h-48 overflow-y-auto font-mono leading-relaxed">
                          {result.rawText}
                        </pre>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center py-8 text-muted-foreground gap-2">
                        <FileText size={36} />
                        <span className="text-xs">{result.fileName}</span>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Overall confidence */}
                <Card>
                  <CardContent className="p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">Overall Confidence</span>
                      <ConfidenceBadge confidence={result.overallConfidence} size="lg" />
                    </div>
                    <div className="h-2 rounded-full bg-muted overflow-hidden">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all",
                          result.overallConfidence >= 0.85 ? "bg-green-500" :
                          result.overallConfidence >= 0.60 ? "bg-yellow-500" : "bg-red-500"
                        )}
                        style={{ width: `${Math.round(result.overallConfidence * 100)}%` }}
                      />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {result.aiAnalyzed ? (
                        <span className="flex items-center gap-1">
                          <CheckCircle size={11} className="text-green-500" />
                          AI-analysed (GPT-4o)
                        </span>
                      ) : (
                        "Rule-based extraction"
                      )}
                    </p>
                  </CardContent>
                </Card>

                {/* Drawing notes */}
                {result.drawingNotes && (
                  <Card>
                    <CardHeader className="pb-1 pt-3 px-4">
                      <CardTitle className="text-sm">Drawing Notes</CardTitle>
                    </CardHeader>
                    <CardContent className="px-4 pb-4">
                      <p className="text-xs text-muted-foreground leading-relaxed">{result.drawingNotes}</p>
                    </CardContent>
                  </Card>
                )}

                {/* Recommended actions */}
                {result.recommendedActions.length > 0 && (
                  <Card>
                    <CardHeader className="pb-1 pt-3 px-4">
                      <CardTitle className="text-sm">Recommended Actions</CardTitle>
                    </CardHeader>
                    <CardContent className="px-4 pb-4">
                      <ul className="space-y-1.5">
                        {result.recommendedActions.map((action, i) => (
                          <li key={i} className="text-xs text-muted-foreground flex items-start gap-1.5">
                            <AlertTriangle size={11} className="mt-0.5 text-yellow-500 shrink-0" />
                            {action}
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                  </Card>
                )}
              </div>

              {/* ── Right panel — tabbed ── */}
              <Card>
                <CardContent className="p-4">
                  <Tabs defaultValue="overview">
                    <TabsList className="mb-4 h-9">
                      <TabsTrigger value="overview" className="text-xs">Overview</TabsTrigger>
                      <TabsTrigger value="dimensions" className="text-xs">Dimensions</TabsTrigger>
                      <TabsTrigger value="reinforcement" className="text-xs">
                        Reinforcement
                        {editBars.length > 0 && (
                          <Badge variant="secondary" className="ml-1.5 text-[10px] h-4 px-1">
                            {editBars.length}
                          </Badge>
                        )}
                      </TabsTrigger>
                      <TabsTrigger value="embedded" className="text-xs">
                        Embedded Items
                        {editItems.length > 0 && (
                          <Badge variant="secondary" className="ml-1.5 text-[10px] h-4 px-1">
                            {editItems.length}
                          </Badge>
                        )}
                      </TabsTrigger>
                    </TabsList>

                    {/* Overview tab */}
                    <TabsContent value="overview" className="space-y-4 mt-0">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {/* Element type */}
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <Label className="text-xs">Element Type</Label>
                            <ConfidenceBadge confidence={result.elementTypeConfidence} />
                          </div>
                          <Select value={editType} onValueChange={setEditType}>
                            <SelectTrigger className="h-9">
                              <SelectValue placeholder="Select type…" />
                            </SelectTrigger>
                            <SelectContent>
                              {ELEMENT_TYPES.map((t) => (
                                <SelectItem key={t} value={t}>
                                  {t.replace(/_/g, " ")}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        {/* Element name */}
                        <div className="space-y-1.5">
                          <Label className="text-xs">Element Name / Mark</Label>
                          <Input
                            className="h-9"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            placeholder="e.g. B1-001"
                          />
                        </div>

                        {/* Concrete grade */}
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <Label className="text-xs">Concrete Grade</Label>
                            <ConfidenceBadge confidence={result.concreteGradeConfidence} />
                          </div>
                          <Input
                            className="h-9"
                            value={editGrade}
                            onChange={(e) => setEditGrade(e.target.value)}
                            placeholder="e.g. C40/50"
                          />
                        </div>

                        {/* Cover */}
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <Label className="text-xs">Nominal Cover (mm)</Label>
                            <ConfidenceBadge confidence={result.coverConfidence} />
                          </div>
                          <Input
                            className="h-9"
                            type="number"
                            value={editCover}
                            onChange={(e) => setEditCover(e.target.value)}
                            placeholder="e.g. 40"
                          />
                        </div>

                        {/* Exposure class */}
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <Label className="text-xs">Exposure Class</Label>
                            <ConfidenceBadge confidence={result.exposureClassConfidence} />
                          </div>
                          <Input
                            className="h-9"
                            value={editExposure}
                            onChange={(e) => setEditExposure(e.target.value)}
                            placeholder="e.g. XC3/XD1"
                          />
                        </div>

                        {/* Drawing number (read-only if present) */}
                        {result.drawingNumber && (
                          <div className="space-y-1.5">
                            <Label className="text-xs">Drawing Number</Label>
                            <Input className="h-9 bg-muted/40" defaultValue={result.drawingNumber} readOnly />
                          </div>
                        )}
                      </div>

                      {/* Lifting anchors summary */}
                      {editAnchors.length > 0 && (
                        <div className="border rounded-md p-3 space-y-1.5">
                          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
                            Lifting Anchors
                          </p>
                          {editAnchors.map((a, i) => (
                            <div key={i} className="flex items-center justify-between text-xs">
                              <span className="text-foreground">
                                {a.quantity}× {a.anchorType}
                                {a.capacity ? ` (${a.capacity} kN)` : ""}
                              </span>
                              <ConfidenceBadge confidence={a.confidence} />
                            </div>
                          ))}
                        </div>
                      )}
                    </TabsContent>

                    {/* Dimensions tab */}
                    <TabsContent value="dimensions" className="mt-0">
                      <DimensionEditor
                        dimensions={editDims}
                        dimensionConfidence={result.dimensionConfidence}
                        onChange={setEditDims}
                      />
                    </TabsContent>

                    {/* Reinforcement tab */}
                    <TabsContent value="reinforcement" className="mt-0">
                      <ReinforcementTable bars={editBars} onChange={setEditBars} />
                    </TabsContent>

                    {/* Embedded items tab */}
                    <TabsContent value="embedded" className="mt-0">
                      <EmbeddedItemsTable items={editItems} onChange={setEditItems} />
                    </TabsContent>
                  </Tabs>
                </CardContent>
              </Card>
            </div>

            {/* Action bar */}
            <div className="flex items-center justify-between border-t pt-4">
              <Button variant="ghost" onClick={resetUpload} className="gap-2">
                <RefreshCw size={14} />
                Re-upload
              </Button>
              <Button
                disabled={!canApprove || approving}
                onClick={handleApprove}
                className="gap-2 min-w-[220px]"
              >
                {approving ? (
                  <><Loader2 size={14} className="animate-spin" />Creating element…</>
                ) : (
                  <><CheckCircle size={14} />Approve &amp; Create Element</>
                )}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
