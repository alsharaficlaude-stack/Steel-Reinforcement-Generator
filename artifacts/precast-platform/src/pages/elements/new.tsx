import { useEffect, useMemo, useState } from "react";
import { useLocation, useParams } from "wouter";
import { useCreateElement, useCreateStandaloneElement, useGetSettings, getGetSettingsQueryKey, ElementInputElementType } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, Check, ChevronRight } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import PipeElementForm from "@/components/elements/pipe-element-form";
import GenericElementForm, { type GeometryValues } from "@/components/elements/generic-element-form";

// ─── Element type catalogue ───────────────────────────────────────────────────
const ELEMENT_TYPES: { id: ElementInputElementType; label: string; group: string; icon: string }[] = [
  // Structural
  { id: "beam",           label: "Beam",            group: "Structural", icon: "▬" },
  { id: "column",         label: "Column",          group: "Structural", icon: "▮" },
  { id: "slab",           label: "Slab",            group: "Structural", icon: "▭" },
  { id: "hollow_core_slab", label: "Hollow Core Slab", group: "Structural", icon: "▭" },
  { id: "double_tee",     label: "Double Tee",      group: "Structural", icon: "⊓" },
  { id: "wall_panel",     label: "Wall Panel",      group: "Structural", icon: "▯" },
  { id: "sandwich_panel", label: "Sandwich Panel",  group: "Structural", icon: "▯" },
  { id: "staircase",      label: "Staircase",       group: "Structural", icon: "╱" },
  { id: "pile",           label: "Pile",            group: "Structural", icon: "▮" },
  // Drainage / Infrastructure
  { id: "pipe",           label: "Pipe",            group: "Drainage", icon: "○" },
  { id: "jacking_pipe",   label: "Jacking Pipe",    group: "Drainage", icon: "⊙" },
  { id: "box_culvert",    label: "Box Culvert",     group: "Drainage", icon: "□" },
  { id: "manhole_ring",   label: "Manhole Ring",    group: "Drainage", icon: "◎" },
  { id: "manhole_base",   label: "Manhole Base",    group: "Drainage", icon: "◎" },
  { id: "cone_section",   label: "Cone Section",    group: "Drainage", icon: "◭" },
  { id: "catch_pit",      label: "Catch Pit",       group: "Drainage", icon: "◉" },
  { id: "chamber",        label: "Chamber",         group: "Drainage", icon: "◍" },
  { id: "rectangular_utility_chamber", label: "Rect. Utility Chamber", group: "Drainage", icon: "▣" },
  { id: "pipe_headwall",  label: "Pipe Headwall",   group: "Drainage", icon: "◰" },
  { id: "u_drain",        label: "U-Drain",         group: "Drainage", icon: "⊔" },
  { id: "l_wall",         label: "L-Wall",          group: "Drainage", icon: "⌐" },
  // Specialised
  { id: "tunnel_segment", label: "Tunnel Segment",  group: "Specialised", icon: "◠" },
  { id: "custom",         label: "Custom",          group: "Specialised", icon: "+" },
];

const GROUPS = ["Structural", "Drainage", "Specialised"] as const;

// ─── Component ────────────────────────────────────────────────────────────────
export default function ElementNew() {
  const params     = useParams<{ projectId?: string }>();
  const hasProject = params.projectId != null;
  const projectId  = parseInt(params.projectId || "0", 10);
  const [, setLocation] = useLocation();
  const { toast }  = useToast();

  const [step, setStep]               = useState<1 | 2>(1);
  const [selectedType, setSelectedType] = useState<ElementInputElementType | null>(null);

  const createElement = useCreateElement();
  const createStandaloneElement = useCreateStandaloneElement();
  const activeMutation = hasProject ? createElement : createStandaloneElement;
  const { data: settings } = useGetSettings({
    query: { queryKey: getGetSettingsQueryKey() },
  });

  const isPipeType = selectedType === "pipe" || selectedType === "jacking_pipe";

  // ── Generic form prefill values (engineering defaults from platform settings) ──
  const genericValues = useMemo<GeometryValues>(
    () => ({
      name: "",
      drawingNumber: "",
      concreteGrade: settings?.defaultConcreteGrade ?? "C40/50",
      cover: settings?.defaultCover ?? 40,
      dimensions: {},
    }),
    [settings?.defaultConcreteGrade, settings?.defaultCover],
  );

  const onCreateSuccess = (el: { id: number }) => {
    toast({ title: "Element Created" });
    setLocation(`/elements/${el.id}`);
  };
  const onCreateError = () =>
    toast({ title: "Error", description: "Failed to create element", variant: "destructive" });

  const onGenericSubmit = (data: GeometryValues) => {
    if (!selectedType) return;
    const body = { ...data, elementType: selectedType };
    if (hasProject) {
      createElement.mutate({ projectId, data: body }, { onSuccess: onCreateSuccess, onError: onCreateError });
    } else {
      createStandaloneElement.mutate({ data: body }, { onSuccess: onCreateSuccess, onError: onCreateError });
    }
  };

  // ── Pipe form callback ────────────────────────────────────────────────────
  const onPipeSubmit = (
    dimensions: Record<string, unknown>,
    meta: { name: string; drawingNumber?: string; concreteGrade: string; cover: number }
  ) => {
    if (!selectedType) return;
    const data = { ...meta, elementType: selectedType, dimensions: dimensions as any };
    if (hasProject) {
      createElement.mutate({ projectId, data }, { onSuccess: onCreateSuccess, onError: onCreateError });
    } else {
      createStandaloneElement.mutate({ data }, { onSuccess: onCreateSuccess, onError: onCreateError });
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-16">
      {/* Header */}
      <div className="flex items-center space-x-4 mb-8">
        <Button variant="ghost" size="icon"
          onClick={() => step === 2 ? setStep(1) : setLocation(hasProject ? `/projects/${projectId}` : "/elements")}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="text-3xl font-bold tracking-tight">New Precast Element</h1>
          <p className="text-muted-foreground mt-1">Configure element properties and geometry.</p>
        </div>
      </div>

      {/* Step indicator */}
      <div className="flex items-center mb-8">
        <div className={cn("flex items-center justify-center w-8 h-8 rounded-full border-2 font-bold text-sm",
          step >= 1 ? "border-primary bg-primary text-primary-foreground" : "border-muted text-muted-foreground")}>1</div>
        <div className={cn("flex-1 h-1 mx-4", step >= 2 ? "bg-primary" : "bg-muted")} />
        <div className={cn("flex items-center justify-center w-8 h-8 rounded-full border-2 font-bold text-sm",
          step >= 2 ? "border-primary bg-primary text-primary-foreground" : "border-muted text-muted-foreground")}>2</div>
      </div>

      {/* ── Step 1: Type selection ── */}
      {step === 1 && (
        <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">
          {GROUPS.map(group => (
            <div key={group}>
              <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">{group}</h3>
              <div className="grid grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-3">
                {ELEMENT_TYPES.filter(t => t.group === group).map(type => (
                  <Card key={type.id}
                    className={cn("cursor-pointer transition-all hover:border-primary/50",
                      selectedType === type.id ? "border-primary bg-primary/5 shadow-md" : "border-border bg-card")}
                    onClick={() => setSelectedType(type.id)}>
                    <CardContent className="p-3 flex flex-col items-center justify-center text-center gap-2 h-24 relative">
                      {selectedType === type.id && (
                        <div className="absolute top-2 right-2 text-primary">
                          <Check className="w-3.5 h-3.5" />
                        </div>
                      )}
                      <span className={cn("text-2xl", selectedType === type.id ? "opacity-100" : "opacity-50")}>
                        {type.icon}
                      </span>
                      <span className="text-xs font-medium leading-tight">{type.label}</span>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          ))}

          <div className="flex justify-end pt-4 border-t border-border">
            <Button disabled={!selectedType} onClick={() => setStep(2)} className="gap-2">
              Continue <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}

      {/* ── Step 2: Configuration ── */}
      {step === 2 && selectedType && (
        <div className="animate-in fade-in slide-in-from-right-4 duration-300">
          {/* Pipe / Jacking Pipe — rich form */}
          {isPipeType ? (
            <Card>
              <CardHeader className="pb-0">
                <CardTitle className="flex items-center gap-3">
                  {selectedType === "jacking_pipe" ? "Jacking Pipe" : "Reinforced Concrete Pipe"}
                  <span className="text-xs font-normal text-muted-foreground bg-muted px-2 py-0.5 rounded">
                    {selectedType === "jacking_pipe" ? "Micro-tunnelling / Thrust-bore" : "Gravity Drainage"}
                  </span>
                </CardTitle>
                <CardDescription>
                  Complete pipe specification — classification, geometry, cage reinforcement, joint and lifting details.
                </CardDescription>
              </CardHeader>
              <PipeElementForm
                elementType={selectedType}
                onSubmit={onPipeSubmit}
                isPending={activeMutation.isPending}
                onBack={() => setStep(1)}
                defaultConcreteGrade={settings?.defaultConcreteGrade}
              />
            </Card>
          ) : (
            /* All other element types — generic form */
            <Card>
              <CardHeader>
                <CardTitle>Element Geometry</CardTitle>
                <CardDescription>
                  Enter parameters for {selectedType.replace(/_/g, " ")}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <GenericElementForm
                  elementType={selectedType}
                  values={genericValues}
                  onSubmit={onGenericSubmit}
                  isPending={activeMutation.isPending}
                  onBack={() => setStep(1)}
                />
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
