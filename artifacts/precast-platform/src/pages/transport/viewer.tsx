import { useRef, useState, useEffect, useCallback, useMemo } from "react";
import { useParams, Link } from "wouter";
import {
  useGetTransportPlan, useUpdateTransportPlan, useAutoArrangeTransportPlan,
  useListAllElements, getGetTransportPlanQueryKey, getListAllElementsQueryKey,
} from "@workspace/api-client-react";
import type { ElementWithProject } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip, TooltipContent, TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  ArrowLeft, Wand2, Save, Download, RotateCw, FlipHorizontal2,
  Layers, Minus, Plus, Trash2, Eye, EyeOff, LayoutGrid, Maximize2,
  ChevronDown, Package, AlertTriangle,
} from "lucide-react";
import { TrailerViewer3D, type TrailerViewer3DRef, type PlacedElement, type ViewPreset } from "@/components/transport/trailer-viewer-3d";
import { TransportChecksPanel } from "@/components/transport/transport-checks-panel";
import { Skeleton } from "@/components/ui/skeleton";

const ELEMENT_COLORS = [
  "#3b82f6", "#10b981", "#f59e0b", "#8b5cf6", "#ef4444",
  "#06b6d4", "#ec4899", "#84cc16", "#f97316", "#6366f1",
  "#0ea5e9", "#14b8a6", "#a855f7", "#fb923c", "#e11d48",
];

type TrailerConfig = {
  trailerLength: number;
  trailerWidth: number;
  deckHeight: number;
  maxPayload: number;
  numAxles: number;
  trailerName?: string;
  maxTransportHeight?: number;
  maxTransportWidth?: number;
  frontOverhang?: number;
  rearOverhang?: number;
};

type DragState = {
  id: string;
  offsetX: number;
  offsetZ: number;
  eLen: number;
  eWid: number;
};

function extractShapeParams(el: ElementWithProject): PlacedElement["shape"] | undefined {
  const d = (el.dimensions as Record<string, number | undefined>) ?? {};
  const toM = (v?: number) => (v == null ? undefined : v / 1000);
  switch (el.elementType) {
    case "cone_section": {
      const top = d.topDiameter;
      const base = d.externalDiameter;
      if (top != null && base != null && base > 0) {
        const ratio = top / base;
        if (ratio > 0 && ratio <= 1) return { taperRatio: ratio };
      }
      return undefined;
    }
    case "u_drain": {
      const wt = toM(d.wallThickness);
      return wt != null && wt > 0 ? { wallThickness: wt } : undefined;
    }
    case "double_tee": {
      const ft = toM(d.thickness);
      return ft != null && ft > 0 ? { flangeThickness: ft } : undefined;
    }
    default:
      return undefined;
  }
}

function extractDims(el: ElementWithProject): { length: number; width: number; height: number; weightTonnes: number } {
  const d = (el.dimensions as Record<string, number | undefined>) ?? {};
  const wt = (el.totalWeight ?? 0) / 1000;
  // Forms persist canonical long keys (length, width, height, externalDiameter,
  // internalWidth, wallThickness, …); older records may still hold short keys.
  // Prefer the long key, fall back to legacy short keys.
  const pick = (...keys: string[]): number | undefined => {
    for (const k of keys) {
      const v = d[k];
      if (v != null) {
        const n = Number(v);
        if (Number.isFinite(n) && n > 0) return n;
      }
    }
    return undefined;
  };
  const mm = (v: number | undefined, fb: number) => (v ?? fb) / 1000;
  switch (el.elementType) {
    case "beam":
      return { length: mm(pick("length", "L"), 6000), width: mm(pick("width", "B"), 400), height: mm(pick("height", "depth", "D"), 600), weightTonnes: wt };
    case "column":
      return { length: mm(pick("length", "height", "L", "H"), 5000), width: mm(pick("width", "B"), 400), height: mm(pick("depth", "thickness", "D", "B"), 400), weightTonnes: wt };
    case "slab":
    case "hollow_core_slab":
      return { length: mm(pick("length", "L"), 5000), width: mm(pick("width", "W"), 2400), height: mm(pick("thickness", "height", "D"), 300), weightTonnes: wt };
    case "double_tee":
      return { length: mm(pick("length", "L"), 5000), width: mm(pick("width", "W"), 2400), height: mm(pick("height", "depth", "thickness", "D"), 600), weightTonnes: wt };
    case "wall_panel":
    case "sandwich_panel":
      return { length: mm(pick("width", "length", "L"), 4000), width: mm(pick("thickness", "t", "T", "t1"), 200), height: mm(pick("height", "H"), 3000), weightTonnes: wt };
    case "staircase":
      return { length: mm(pick("length", "L"), 4000), width: mm(pick("width", "W"), 1200), height: mm(pick("height", "thickness", "H"), 1800), weightTonnes: wt };
    case "pile":
      return { length: mm(pick("length", "L"), 8000), width: mm(pick("externalDiameter", "outerDiameter", "D"), 400), height: mm(pick("externalDiameter", "outerDiameter", "D"), 400), weightTonnes: wt };
    case "pipe":
    case "jacking_pipe": {
      const od = pick("externalDiameter", "outerDiameter", "od", "OD", "D");
      return { length: mm(pick("length", "effectiveLength", "L"), 2500), width: mm(od, 600), height: mm(od, 600), weightTonnes: wt };
    }
    case "box_culvert":
    case "rectangular_utility_chamber": {
      const wallT = pick("wallThickness") ?? 0;
      const iw = pick("internalWidth", "W");
      const ih = pick("internalHeight", "H");
      const ow = iw != null ? iw + 2 * wallT : undefined;
      const top = pick("topSlabThickness") ?? 0;
      const bot = pick("bottomSlabThickness", "baseThickness") ?? 0;
      const oh = ih != null ? ih + top + bot : undefined;
      return { length: mm(pick("length", "L"), 1000), width: mm(ow, 1200), height: mm(oh, 900), weightTonnes: wt };
    }
    case "manhole_ring":
    case "cone_section": {
      const od = pick("externalDiameter", "outerDiameter", "D");
      return { length: mm(od, 1200), width: mm(od, 1200), height: mm(pick("height", "H"), 500), weightTonnes: wt };
    }
    case "manhole_base":
    case "catch_pit":
    case "chamber": {
      const od = pick("externalDiameter", "outerDiameter", "D");
      const base = pick("baseThickness") ?? 0;
      const h = pick("height", "H");
      return { length: mm(od, 1200), width: mm(od, 1200), height: mm(h != null ? h + base : undefined, 500), weightTonnes: wt };
    }
    case "pipe_headwall":
      return { length: mm(pick("length", "width", "L", "W"), 1500), width: mm(pick("wallThickness", "thickness"), 250), height: mm(pick("height", "H"), 1500), weightTonnes: wt };
    case "u_drain":
      return { length: mm(pick("length", "L"), 1000), width: mm(pick("internalWidth", "width", "W", "B"), 600), height: mm(pick("internalHeight", "height", "H"), 500), weightTonnes: wt };
    case "l_wall":
      return { length: mm(pick("length", "L"), 1500), width: mm(pick("width", "B"), 500), height: mm(pick("height", "H"), 1200), weightTonnes: wt };
    case "tunnel_segment":
      return { length: mm(pick("width", "W", "arcLength"), 1500), width: mm(pick("height", "B", "H"), 1200), height: mm(pick("thickness", "t", "D"), 300), weightTonnes: wt };
    default:
      return { length: mm(pick("length", "L"), 4000), width: mm(pick("width", "B", "W"), 600), height: mm(pick("height", "D", "H"), 600), weightTonnes: wt };
  }
}

export default function TransportViewer() {
  const { planId: planIdStr } = useParams<{ planId: string }>();
  const planId = Number(planIdStr);
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const viewerRef = useRef<TrailerViewer3DRef>(null);

  const { data: plan, isLoading } = useGetTransportPlan(planId, {
    query: { queryKey: getGetTransportPlanQueryKey(planId) },
  });

  const updatePlan = useUpdateTransportPlan();
  const autoArrange = useAutoArrangeTransportPlan();

  const [placements, setPlacements] = useState<PlacedElement[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [viewPreset, setViewPreset] = useState<ViewPreset>("iso");
  const [isDirty, setIsDirty] = useState(false);
  const [dragging, setDragging] = useState<DragState | null>(null);
  const [replicateOpen, setReplicateOpen] = useState(false);
  const [replicateQty, setReplicateQty] = useState(2);
  const [colorIndex, setColorIndex] = useState(0);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (plan) {
      setPlacements((plan.placements as PlacedElement[]) ?? []);
      setIsDirty(false);
    }
  }, [plan]);

  const trailer = useMemo(() => plan?.trailerConfig as TrailerConfig | undefined, [plan]);

  const { data: elements } = useListAllElements({
    query: { queryKey: getListAllElementsQueryKey() },
  });
  const [paletteSearch, setPaletteSearch] = useState("");

  const filteredElements = useMemo(() => {
    if (!elements) return [];
    const q = paletteSearch.trim().toLowerCase();
    if (!q) return elements;
    return elements.filter((el) =>
      el.name.toLowerCase().includes(q) ||
      el.elementType.toLowerCase().includes(q) ||
      (el.projectName ?? "").toLowerCase().includes(q)
    );
  }, [elements, paletteSearch]);

  const save = useCallback((pts: PlacedElement[]) => {
    if (!plan || !trailer) return;
    updatePlan.mutate({
      planId: plan.id,
      data: { name: plan.name, trailerConfig: trailer, placements: pts, notes: plan.notes ?? undefined },
    }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetTransportPlanQueryKey(planId) });
        setIsDirty(false);
      },
    });
  }, [plan, trailer, updatePlan, queryClient, planId]);

  const scheduleSave = useCallback((pts: PlacedElement[]) => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => save(pts), 1500);
  }, [save]);

  const handleMove = useCallback((id: string, x: number, y: number) => {
    setPlacements((prev) => {
      const next = prev.map((p) => p.id === id ? { ...p, x, y } : p);
      return next;
    });
  }, []);

  const handleDragEnd = useCallback(() => {
    setDragging(null);
    setPlacements((prev) => {
      setIsDirty(true);
      scheduleSave(prev);
      return prev;
    });
  }, [scheduleSave]);

  const addElement = useCallback((el: ElementWithProject) => {
    if (!trailer) return;
    const dims = extractDims(el);
    const shape = extractShapeParams(el);
    const ci = colorIndex % ELEMENT_COLORS.length;
    const newEl: PlacedElement = {
      id: crypto.randomUUID(),
      elementId: el.id,
      elementName: el.name,
      elementType: el.elementType,
      dims,
      ...(shape ? { shape } : {}),
      x: 0, y: 0, z: 0,
      rotationDeg: 0,
      flipped: false,
      color: ELEMENT_COLORS[ci],
    };
    setColorIndex((c) => c + 1);
    setPlacements((prev) => {
      const next = [...prev, newEl];
      setIsDirty(true);
      scheduleSave(next);
      return next;
    });
    setSelectedId(newEl.id);
    toast({ title: "Element added", description: `${el.name} placed at origin — drag to position` });
  }, [trailer, colorIndex, scheduleSave, toast]);

  const selectedEl = useMemo(() => placements.find((p) => p.id === selectedId) ?? null, [placements, selectedId]);

  const updateSelected = useCallback((updates: Partial<PlacedElement>) => {
    if (!selectedId) return;
    setPlacements((prev) => {
      const next = prev.map((p) => p.id === selectedId ? { ...p, ...updates } : p);
      setIsDirty(true);
      scheduleSave(next);
      return next;
    });
  }, [selectedId, scheduleSave]);

  const removeSelected = useCallback(() => {
    if (!selectedId) return;
    setPlacements((prev) => {
      const next = prev.filter((p) => p.id !== selectedId);
      setIsDirty(true);
      scheduleSave(next);
      return next;
    });
    setSelectedId(null);
  }, [selectedId, scheduleSave]);

  const handleReplicate = useCallback(() => {
    if (!selectedEl || !trailer) return;
    const { eLen, eWid } = (() => {
      const rotated = selectedEl.rotationDeg === 90 || selectedEl.rotationDeg === 270;
      return { eLen: rotated ? selectedEl.dims.width : selectedEl.dims.length, eWid: rotated ? selectedEl.dims.length : selectedEl.dims.width };
    })();
    const copies: PlacedElement[] = [];
    for (let i = 1; i <= replicateQty; i++) {
      const nx = selectedEl.x + (eLen + 0.05) * i;
      if (nx + eLen > trailer.trailerLength + 0.01) break;
      copies.push({ ...selectedEl, id: crypto.randomUUID(), x: nx });
    }
    if (copies.length === 0) {
      toast({ title: "Cannot replicate", description: "Not enough space on trailer", variant: "destructive" });
      return;
    }
    setPlacements((prev) => {
      const next = [...prev, ...copies];
      setIsDirty(true);
      scheduleSave(next);
      return next;
    });
    setReplicateOpen(false);
    toast({ title: `Replicated ×${copies.length}`, description: `${copies.length} copies placed` });
  }, [selectedEl, trailer, replicateQty, scheduleSave, toast]);

  const handleAutoArrange = useCallback(() => {
    autoArrange.mutate({ planId }, {
      onSuccess: (result) => {
        setPlacements(result.placements as PlacedElement[]);
        setIsDirty(false);
        queryClient.invalidateQueries({ queryKey: getGetTransportPlanQueryKey(planId) });
        toast({ title: "Auto-arranged", description: result.message });
      },
    });
  }, [autoArrange, planId, queryClient, toast]);

  const handleExport = useCallback((format: string) => {
    if (format === "gltf") {
      viewerRef.current?.exportGLTF(`${plan?.name ?? "transport"}.gltf`);
    } else {
      toast({ title: `${format.toUpperCase()} export`, description: "Coming soon — export to this format is under development" });
    }
  }, [plan, toast]);

  if (isLoading || !plan || !trailer) {
    return (
      <div className="-m-8 h-[calc(100vh-64px)] flex flex-col overflow-hidden bg-background">
        <div className="h-14 border-b border-border flex items-center px-4 gap-3">
          <Skeleton className="w-32 h-8" />
          <Skeleton className="w-64 h-8" />
        </div>
        <div className="flex-1 flex items-center justify-center">
          <div className="text-muted-foreground">Loading transport plan…</div>
        </div>
      </div>
    );
  }

  return (
    <div className="-m-8 h-[calc(100vh-64px)] flex flex-col overflow-hidden bg-background">
      {/* Toolbar */}
      <div className="h-14 border-b border-border flex items-center gap-2 px-3 bg-card flex-shrink-0">
        <Link href="/transport">
          <Button variant="ghost" size="sm" className="gap-1.5">
            <ArrowLeft className="w-4 h-4" />
            Plans
          </Button>
        </Link>
        <Separator orientation="vertical" className="h-6" />
        <span className="font-semibold text-sm flex-1 min-w-0 truncate">{plan.name}</span>
        <span className="text-xs text-muted-foreground hidden md:block">
          {trailer.trailerLength}m × {trailer.trailerWidth}m · {trailer.maxPayload}t
        </span>
        {isDirty && (
          <Badge variant="outline" className="text-amber-400 border-amber-500/30 text-xs gap-1">
            <AlertTriangle className="w-3 h-3" />
            Unsaved
          </Badge>
        )}

        <Separator orientation="vertical" className="h-6" />

        {/* View presets */}
        <div className="flex gap-1">
          {(["iso", "top", "side", "front"] as ViewPreset[]).map((v) => (
            <Tooltip key={v}>
              <TooltipTrigger asChild>
                <Button
                  variant={viewPreset === v ? "secondary" : "ghost"}
                  size="sm"
                  className="h-8 px-2.5 text-xs"
                  onClick={() => setViewPreset(v)}
                >
                  {v === "iso" ? "3D" : v.charAt(0).toUpperCase() + v.slice(1)}
                </Button>
              </TooltipTrigger>
              <TooltipContent>{v.charAt(0).toUpperCase() + v.slice(1)} view</TooltipContent>
            </Tooltip>
          ))}
        </div>

        <Separator orientation="vertical" className="h-6" />

        <Button size="sm" variant="outline" className="gap-1.5 h-8" onClick={handleAutoArrange} disabled={autoArrange.isPending || placements.length === 0}>
          <Wand2 className="w-3.5 h-3.5" />
          Auto Arrange
        </Button>

        <Button size="sm" variant="outline" className="gap-1.5 h-8" onClick={() => save(placements)} disabled={!isDirty || updatePlan.isPending}>
          <Save className="w-3.5 h-3.5" />
          Save
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" variant="outline" className="gap-1.5 h-8">
              <Download className="w-3.5 h-3.5" />
              Export
              <ChevronDown className="w-3 h-3" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => handleExport("gltf")}>Export as GLTF</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => handleExport("ifc")}>Export as IFC</DropdownMenuItem>
            <DropdownMenuItem onClick={() => handleExport("dxf")}>Export as DXF</DropdownMenuItem>
            <DropdownMenuItem onClick={() => handleExport("dwg")}>Export as DWG</DropdownMenuItem>
            <DropdownMenuItem onClick={() => handleExport("obj")}>Export as OBJ</DropdownMenuItem>
            <DropdownMenuItem onClick={() => handleExport("step")}>Export as STEP</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Main content */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left panel — element palette */}
        <div className="w-64 flex-shrink-0 border-r border-border flex flex-col bg-card overflow-hidden">
          <div className="px-3 py-2.5 border-b border-border space-y-2">
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Element Palette</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {filteredElements.length} of {elements?.length ?? 0} elements · {placements.length} placed
              </p>
            </div>
            <Input
              placeholder="Search name, type or project…"
              className="h-7 text-xs"
              value={paletteSearch}
              onChange={(e) => setPaletteSearch(e.target.value)}
            />
          </div>
          <ScrollArea className="flex-1">
            <div className="p-2 space-y-1.5">
              {!elements?.length ? (
                <div className="text-xs text-muted-foreground p-3 text-center rounded-md border border-dashed border-border">
                  No elements yet — create elements to load them here
                </div>
              ) : !filteredElements.length ? (
                <div className="text-xs text-muted-foreground p-3 text-center">No elements match your search</div>
              ) : (
                filteredElements.map((el) => {
                  const dims = extractDims(el);
                  return (
                    <div key={el.id} className="flex items-start gap-2 p-2 rounded-md hover:bg-accent/50 transition-colors group">
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium truncate">{el.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {dims.length.toFixed(2)}×{dims.width.toFixed(2)}×{dims.height.toFixed(2)}m · {dims.weightTonnes.toFixed(1)}t
                        </p>
                        <p className="text-[10px] text-muted-foreground/70 truncate mt-0.5">
                          {el.projectName ?? "Standalone"}
                        </p>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
                        onClick={() => addElement(el)}
                        title="Add to trailer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  );
                })
              )}
            </div>
          </ScrollArea>

          <div className="px-3 py-2.5 border-t border-border">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1.5">Placed</p>
            <ScrollArea className="max-h-40">
              <div className="space-y-1">
                {placements.map((p) => (
                  <div
                    key={p.id}
                    className={`flex items-center gap-2 px-2 py-1.5 rounded-md cursor-pointer text-xs transition-colors ${selectedId === p.id ? "bg-primary/10 text-primary" : "hover:bg-accent/50"}`}
                    onClick={() => setSelectedId(p.id)}
                  >
                    <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: p.color ?? "#3b82f6" }} />
                    <span className="truncate flex-1">{p.elementName}</span>
                  </div>
                ))}
                {placements.length === 0 && (
                  <p className="text-xs text-muted-foreground text-center py-2">No elements placed</p>
                )}
              </div>
            </ScrollArea>
          </div>
        </div>

        {/* 3D Canvas */}
        <div className="flex-1 relative overflow-hidden">
          <TrailerViewer3D
            ref={viewerRef}
            trailer={trailer}
            placements={placements}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onMove={handleMove}
            viewPreset={viewPreset}
            dragging={dragging}
            onDragStart={setDragging}
            onDragEndInternal={handleDragEnd}
          />
          {/* Trailer dimension overlay */}
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-3 bg-black/50 backdrop-blur-sm px-3 py-1.5 rounded-full text-xs text-white/70 pointer-events-none">
            <span>{trailer.trailerLength}m L × {trailer.trailerWidth}m W · deck +{trailer.deckHeight}m</span>
            {trailer.trailerName && <span className="opacity-50">|</span>}
            {trailer.trailerName && <span>{trailer.trailerName}</span>}
          </div>
          {/* Drag hint */}
          {placements.length > 0 && !dragging && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-black/40 backdrop-blur-sm px-3 py-1 rounded-full text-xs text-white/50 pointer-events-none">
              Click to select · Drag to move · Scroll to zoom
            </div>
          )}
        </div>

        {/* Right panel — selected controls + checks */}
        <div className="w-72 flex-shrink-0 border-l border-border flex flex-col bg-card overflow-hidden">
          {/* Selected element controls */}
          <div className="px-3 py-2.5 border-b border-border">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
              {selectedEl ? selectedEl.elementName : "No Selection"}
            </p>
            {selectedEl ? (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-xs text-muted-foreground">X (m from front)</Label>
                    <Input
                      type="number"
                      step="0.05"
                      className="h-7 text-xs mt-0.5"
                      value={selectedEl.x.toFixed(2)}
                      onChange={(e) => updateSelected({ x: Math.max(0, parseFloat(e.target.value) || 0) })}
                    />
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Y (m from left)</Label>
                    <Input
                      type="number"
                      step="0.05"
                      className="h-7 text-xs mt-0.5"
                      value={selectedEl.y.toFixed(2)}
                      onChange={(e) => updateSelected({ y: Math.max(0, parseFloat(e.target.value) || 0) })}
                    />
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Z (stack height)</Label>
                    <Input
                      type="number"
                      step="0.05"
                      className="h-7 text-xs mt-0.5"
                      value={selectedEl.z.toFixed(2)}
                      onChange={(e) => updateSelected({ z: Math.max(0, parseFloat(e.target.value) || 0) })}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button variant="outline" size="sm" className="h-7" onClick={() => updateSelected({ rotationDeg: (selectedEl.rotationDeg + 90) % 360 })}>
                        <RotateCw className="w-3.5 h-3.5" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Rotate 90°</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button variant="outline" size="sm" className="h-7" onClick={() => updateSelected({ flipped: !selectedEl.flipped })}>
                        <FlipHorizontal2 className="w-3.5 h-3.5" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Flip</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button variant="outline" size="sm" className="h-7 text-destructive hover:text-destructive" onClick={removeSelected}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Remove from trailer</TooltipContent>
                  </Tooltip>
                </div>

                <div className="flex gap-1.5">
                  <Button variant="outline" size="sm" className="flex-1 h-7 text-xs gap-1" onClick={() => setReplicateOpen(true)}>
                    <Layers className="w-3.5 h-3.5" />
                    Replicate
                  </Button>
                </div>

                <div className="text-xs text-muted-foreground space-y-0.5 border rounded-md px-2 py-1.5">
                  <div className="flex justify-between"><span>L×W×H</span><span className="font-mono">{selectedEl.dims.length.toFixed(2)}×{selectedEl.dims.width.toFixed(2)}×{selectedEl.dims.height.toFixed(2)}m</span></div>
                  <div className="flex justify-between"><span>Weight</span><span className="font-mono">{selectedEl.dims.weightTonnes.toFixed(2)}t</span></div>
                  <div className="flex justify-between"><span>Rotation</span><span className="font-mono">{selectedEl.rotationDeg}°</span></div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">Click an element to select it</p>
            )}
          </div>

          {/* Transport Checks */}
          <ScrollArea className="flex-1">
            <div className="p-3">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3 flex items-center gap-1.5">
                <Package className="w-3.5 h-3.5" />
                Transport Checks
              </p>
              <TransportChecksPanel trailer={trailer} placements={placements} />
            </div>
          </ScrollArea>
        </div>
      </div>

      {/* Replicate dialog */}
      <Dialog open={replicateOpen} onOpenChange={setReplicateOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Replicate Element</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-sm text-muted-foreground">
              Creates copies of <strong>{selectedEl?.elementName}</strong> placed consecutively along the trailer length.
            </p>
            <div>
              <Label>Number of copies</Label>
              <div className="flex items-center gap-2 mt-1.5">
                <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setReplicateQty((q) => Math.max(1, q - 1))}>
                  <Minus className="w-3.5 h-3.5" />
                </Button>
                <Input
                  type="number"
                  min="1"
                  max="50"
                  className="h-8 text-center w-20"
                  value={replicateQty}
                  onChange={(e) => setReplicateQty(Math.max(1, parseInt(e.target.value) || 1))}
                />
                <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setReplicateQty((q) => Math.min(50, q + 1))}>
                  <Plus className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReplicateOpen(false)}>Cancel</Button>
            <Button onClick={handleReplicate}>Replicate ×{replicateQty}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
