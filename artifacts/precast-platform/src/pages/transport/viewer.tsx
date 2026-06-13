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
import { useToast } from "@/hooks/use-toast";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip, TooltipContent, TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  ArrowLeft, Wand2, Save, Download, RotateCw, FlipHorizontal2,
  Layers, Minus, Plus, Trash2, Maximize2,
  ChevronDown, AlertTriangle, Truck
} from "lucide-react";
import { TrailerViewer3D, type TrailerViewer3DRef, type PlacedElement, type ViewPreset } from "@/components/transport/trailer-viewer-3d";
import { TransportChecksPanel } from "@/components/transport/transport-checks-panel";
import { Skeleton } from "@/components/ui/skeleton";
import { motion } from "framer-motion";

const ELEMENT_COLORS = [
  "hsl(217 91% 60%)", "hsl(160 84% 39%)", "hsl(30 80% 55%)", "hsl(280 65% 60%)", "hsl(340 75% 55%)",
  "#0ea5e9", "#ec4899", "#84cc16", "#f97316", "#6366f1",
  "#10b981", "#8b5cf6", "#f59e0b", "#06b6d4", "#ef4444"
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
  const [replicateQty, setReplicateQty] = useState(2);
  const [replicateOpen, setReplicateOpen] = useState(false);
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
    toast({ title: "Element placed", description: `Added ${el.name} to trailer.` });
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
    const { eLen } = (() => {
      const rotated = selectedEl.rotationDeg === 90 || selectedEl.rotationDeg === 270;
      return { eLen: rotated ? selectedEl.dims.width : selectedEl.dims.length };
    })();
    const copies: PlacedElement[] = [];
    for (let i = 1; i <= replicateQty; i++) {
      const nx = selectedEl.x + (eLen + 0.05) * i;
      if (nx + eLen > trailer.trailerLength + 0.01) break;
      copies.push({ ...selectedEl, id: crypto.randomUUID(), x: nx });
    }
    if (copies.length === 0) {
      toast({ title: "No space", description: "Not enough space on trailer to replicate.", variant: "destructive" });
      return;
    }
    setPlacements((prev) => {
      const next = [...prev, ...copies];
      setIsDirty(true);
      scheduleSave(next);
      return next;
    });
    toast({ title: "Replicated", description: `${copies.length} copies added.` });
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
      toast({ title: "Format Unavailable", description: `${format.toUpperCase()} export is under development.` });
    }
  }, [plan, toast]);

  if (isLoading || !plan || !trailer) {
    return (
      <div className="-m-8 h-[calc(100vh-64px)] flex flex-col overflow-hidden bg-background">
        <div className="h-14 border-b border-border/50 flex items-center px-4 gap-3 bg-card/40 backdrop-blur-sm">
          <Skeleton className="w-8 h-8 rounded-md" />
          <Skeleton className="w-64 h-6" />
        </div>
        <div className="flex-1 flex items-center justify-center">
          <div className="text-muted-foreground flex flex-col items-center">
            <Truck className="w-10 h-10 mb-4 opacity-20 animate-pulse" />
            <p>Loading transport environment...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <motion.div 
      className="-m-8 h-[calc(100dvh-56px)] flex flex-col overflow-hidden bg-background"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4 }}
    >
      {/* Top Toolbar */}
      <div className="h-14 border-b border-border/50 flex items-center gap-2 px-4 bg-card/60 backdrop-blur-md flex-shrink-0 z-20 shadow-sm relative">
        <Link href="/transport">
          <Button variant="ghost" size="sm" className="gap-1.5 hover:bg-accent/50 text-muted-foreground hover:text-foreground">
            <ArrowLeft className="w-4 h-4" />
          </Button>
        </Link>
        <Separator orientation="vertical" className="h-6 mx-1 bg-border/50" />
        
        <div className="flex flex-col flex-1 min-w-0">
          <span className="font-semibold text-sm truncate">{plan.name}</span>
          <span className="text-[10px] font-mono text-muted-foreground truncate hidden sm:block">
            {trailer.trailerName || 'Custom'} · {trailer.trailerLength}m×{trailer.trailerWidth}m · {trailer.maxPayload}t
          </span>
        </div>

        {isDirty && (
          <Badge variant="outline" className="text-amber-500 border-amber-500/30 bg-amber-500/10 text-[10px] uppercase tracking-wider px-1.5 py-0 h-5 gap-1 mr-2 hidden sm:flex">
            <AlertTriangle className="w-3 h-3" />
            Unsaved
          </Badge>
        )}

        <Separator orientation="vertical" className="h-6 mx-1 bg-border/50 hidden md:block" />

        <div className="hidden md:flex bg-background/50 rounded-md p-0.5 border border-border/50 mx-2">
          {(["iso", "top", "side", "front"] as ViewPreset[]).map((v) => (
            <Tooltip key={v}>
              <TooltipTrigger asChild>
                <Button
                  variant={viewPreset === v ? "secondary" : "ghost"}
                  size="sm"
                  className={`h-7 px-2.5 text-xs rounded-sm ${viewPreset === v ? 'bg-primary/20 text-primary hover:bg-primary/30' : 'text-muted-foreground'}`}
                  onClick={() => setViewPreset(v)}
                >
                  {v === "iso" ? "3D" : v.charAt(0).toUpperCase() + v.slice(1)}
                </Button>
              </TooltipTrigger>
              <TooltipContent className="text-xs">{v.charAt(0).toUpperCase() + v.slice(1)} View</TooltipContent>
            </Tooltip>
          ))}
        </div>

        <Button size="sm" variant="outline" className="gap-1.5 h-8 bg-background/50 border-border/60" onClick={handleAutoArrange} disabled={autoArrange.isPending || placements.length === 0}>
          <Wand2 className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Auto Arrange</span>
        </Button>

        <Button size="sm" variant="default" className="gap-1.5 h-8 font-medium shadow-sm" onClick={() => save(placements)} disabled={!isDirty || updatePlan.isPending}>
          <Save className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Save</span>
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" variant="outline" className="gap-1.5 h-8 bg-background/50 border-border/60 ml-1">
              <Download className="w-3.5 h-3.5" />
              <ChevronDown className="w-3 h-3 opacity-50" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="bg-card/95 backdrop-blur-md">
            <DropdownMenuItem onClick={() => handleExport("gltf")} className="text-xs cursor-pointer">Export GLTF (3D Model)</DropdownMenuItem>
            <DropdownMenuSeparator className="bg-border/50" />
            <DropdownMenuItem onClick={() => handleExport("ifc")} className="text-xs cursor-pointer" disabled>Export IFC</DropdownMenuItem>
            <DropdownMenuItem onClick={() => handleExport("dxf")} className="text-xs cursor-pointer" disabled>Export DXF</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="flex flex-1 overflow-hidden relative">
        {/* Left Panel: Library */}
        <div className="w-64 flex-shrink-0 border-r border-border/50 flex flex-col bg-card/40 backdrop-blur-sm z-10 shadow-[4px_0_24px_-12px_rgba(0,0,0,0.1)]">
          <div className="px-4 py-3 border-b border-border/50 bg-card/60">
            <div className="flex justify-between items-center mb-2">
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Element Library</p>
              <Badge variant="secondary" className="text-[9px] h-4 px-1 bg-background">{filteredElements.length}</Badge>
            </div>
            <Input
              placeholder="Search elements..."
              className="h-8 text-xs bg-background/60 focus-visible:ring-1 focus-visible:border-border"
              value={paletteSearch}
              onChange={(e) => setPaletteSearch(e.target.value)}
            />
          </div>
          
          <ScrollArea className="flex-1">
            <div className="p-2 space-y-1">
              {!elements?.length ? (
                <div className="text-xs text-muted-foreground p-4 text-center rounded-lg border border-dashed border-border/50 mx-2 mt-4">
                  No elements found in library.
                </div>
              ) : !filteredElements.length ? (
                <div className="text-xs text-muted-foreground p-4 text-center">No matches found.</div>
              ) : (
                filteredElements.map((el) => {
                  const dims = extractDims(el);
                  return (
                    <div key={el.id} className="flex items-start gap-2 p-2.5 rounded-lg hover:bg-accent/60 hover:shadow-sm border border-transparent hover:border-border/40 transition-all group cursor-pointer" onClick={() => addElement(el)}>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-foreground truncate group-hover:text-primary transition-colors">{el.name}</p>
                        <p className="text-[10px] font-mono text-muted-foreground mt-0.5">
                          {dims.length.toFixed(1)}×{dims.width.toFixed(1)}×{dims.height.toFixed(1)}m
                        </p>
                      </div>
                      <div className="flex flex-col items-end">
                        <Badge variant="outline" className="text-[9px] px-1 py-0 h-4 bg-background font-mono border-border/60">
                          {dims.weightTonnes.toFixed(1)}t
                        </Badge>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-5 w-5 mt-1 opacity-0 group-hover:opacity-100 transition-opacity text-primary"
                        >
                          <Plus className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </ScrollArea>

          <div className="border-t border-border/50 bg-card/60 flex flex-col max-h-[40%]">
            <div className="px-4 py-2 flex justify-between items-center border-b border-border/30 shadow-sm z-10">
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Placed Items</p>
              <Badge variant="secondary" className="text-[9px] h-4 px-1 bg-background">{placements.length}</Badge>
            </div>
            <ScrollArea className="flex-1">
              <div className="p-2 space-y-0.5">
                {placements.map((p) => (
                  <div
                    key={p.id}
                    className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md cursor-pointer text-xs transition-colors border ${selectedId === p.id ? "bg-primary/10 border-primary/30 text-foreground font-medium" : "border-transparent hover:bg-accent/50 text-muted-foreground hover:text-foreground"}`}
                    onClick={() => setSelectedId(p.id)}
                  >
                    <span className="w-2.5 h-2.5 rounded-full shrink-0 shadow-sm border border-black/10" style={{ background: p.color ?? "#3b82f6" }} />
                    <span className="truncate flex-1">{p.elementName}</span>
                  </div>
                ))}
                {placements.length === 0 && (
                  <p className="text-xs text-muted-foreground text-center py-4 italic">Trailer is empty</p>
                )}
              </div>
            </ScrollArea>
          </div>
        </div>

        {/* Center: 3D View */}
        <div className="flex-1 relative overflow-hidden bg-[#0a0e1a]">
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
          
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-3 bg-black/60 backdrop-blur-md border border-white/10 px-4 py-2 rounded-full text-xs text-white/80 pointer-events-none shadow-xl">
            <span className="font-mono">{trailer.trailerLength}m L × {trailer.trailerWidth}m W</span>
            <span className="w-1 h-1 rounded-full bg-white/30"></span>
            <span>Deck {trailer.deckHeight}m</span>
          </div>
          
          {placements.length > 0 && !dragging && !selectedId && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-black/40 border border-white/10 backdrop-blur-md px-4 py-1.5 rounded-full text-[10px] uppercase tracking-wider text-white/60 pointer-events-none shadow-lg">
              Click elements to inspect · Drag to position
            </div>
          )}
        </div>

        {/* Right Panel: Inspector & Checks */}
        <div className="w-80 flex-shrink-0 border-l border-border/50 flex flex-col bg-card/40 backdrop-blur-sm z-10 shadow-[-4px_0_24px_-12px_rgba(0,0,0,0.1)]">
          {/* Selected Item Inspector */}
          <div className="flex-shrink-0 border-b border-border/50 bg-card/60">
            <div className="px-4 py-3">
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-3">Selection Inspector</p>
              
              {selectedEl ? (
                <div className="space-y-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <h4 className="font-semibold text-sm text-foreground truncate max-w-[200px]">{selectedEl.elementName}</h4>
                      <Badge variant="outline" className="mt-1 text-[9px] uppercase font-mono bg-background/50 border-border/60">
                        {selectedEl.elementType.replace(/_/g, ' ')}
                      </Badge>
                    </div>
                    <div className="w-4 h-4 rounded-full shadow-sm border border-black/10 mt-1" style={{ background: selectedEl.color }} />
                  </div>
                  
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="bg-background/60 rounded p-2 border border-border/40">
                      <span className="text-[10px] text-muted-foreground uppercase block mb-0.5">X Axis</span>
                      <span className="font-mono">{selectedEl.x.toFixed(2)}m</span>
                    </div>
                    <div className="bg-background/60 rounded p-2 border border-border/40">
                      <span className="text-[10px] text-muted-foreground uppercase block mb-0.5">Y Axis</span>
                      <span className="font-mono">{selectedEl.y.toFixed(2)}m</span>
                    </div>
                    <div className="bg-background/60 rounded p-2 border border-border/40">
                      <span className="text-[10px] text-muted-foreground uppercase block mb-0.5">Stack Z</span>
                      <span className="font-mono">{selectedEl.z.toFixed(2)}m</span>
                    </div>
                    <div className="bg-background/60 rounded p-2 border border-border/40">
                      <span className="text-[10px] text-muted-foreground uppercase block mb-0.5">Rotation</span>
                      <span className="font-mono">{selectedEl.rotationDeg}°</span>
                    </div>
                  </div>

                  <div className="flex gap-2 pt-1 border-t border-border/40">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button variant="outline" size="sm" className="flex-1 h-8 bg-background/50 border-border/60" onClick={() => updateSelected({ rotationDeg: (selectedEl.rotationDeg + 90) % 360 })}>
                          <RotateCw className="w-3.5 h-3.5 mr-1.5" /> <span className="text-xs">Rotate</span>
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent className="text-xs">Rotate 90 degrees</TooltipContent>
                    </Tooltip>
                    
                    <DropdownMenu open={replicateOpen} onOpenChange={setReplicateOpen}>
                      <DropdownMenuTrigger asChild>
                        <Button variant="outline" size="sm" className="flex-1 h-8 bg-background/50 border-border/60">
                          <Layers className="w-3.5 h-3.5 mr-1.5" /> <span className="text-xs">Copy</span>
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="center" className="w-40 bg-card/95 backdrop-blur-md p-3">
                        <div className="text-xs font-medium mb-2">Replicate Element</div>
                        <div className="flex items-center gap-2 mb-3">
                          <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => setReplicateQty(Math.max(1, replicateQty - 1))}><Minus className="w-3 h-3" /></Button>
                          <span className="text-sm font-mono flex-1 text-center">{replicateQty}</span>
                          <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => setReplicateQty(replicateQty + 1)}><Plus className="w-3 h-3" /></Button>
                        </div>
                        <Button size="sm" className="w-full h-7 text-xs" onClick={handleReplicate}>Create Copies</Button>
                      </DropdownMenuContent>
                    </DropdownMenu>

                    <Button variant="outline" size="icon" className="h-8 w-8 text-destructive hover:bg-destructive/10 hover:text-destructive border-border/60 bg-background/50 shrink-0" onClick={removeSelected}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="py-6 text-center text-xs text-muted-foreground italic border rounded-lg border-dashed border-border/50 bg-background/30">
                  Select an element to inspect
                </div>
              )}
            </div>
          </div>

          {/* Transport Checks */}
          <div className="flex-1 overflow-hidden flex flex-col bg-card/30">
            <div className="px-4 py-3 pb-2">
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Compliance & Analysis</p>
            </div>
            <ScrollArea className="flex-1 px-4 pb-4">
              <TransportChecksPanel trailer={trailer} placements={placements} />
            </ScrollArea>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
