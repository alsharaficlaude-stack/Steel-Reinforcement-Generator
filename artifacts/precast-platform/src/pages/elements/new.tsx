import { useEffect, useState } from "react";
import { useLocation, useParams } from "wouter";
import { useCreateElement, useGetSettings, getGetSettingsQueryKey, ElementInputElementType } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, Check, ChevronRight } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import PipeElementForm from "@/components/elements/pipe-element-form";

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
  { id: "u_drain",        label: "U-Drain",         group: "Drainage", icon: "⊔" },
  { id: "l_wall",         label: "L-Wall",          group: "Drainage", icon: "⌐" },
  // Specialised
  { id: "tunnel_segment", label: "Tunnel Segment",  group: "Specialised", icon: "◠" },
  { id: "custom",         label: "Custom",          group: "Specialised", icon: "+" },
];

const GROUPS = ["Structural", "Drainage", "Specialised"] as const;

// ─── Generic element schema ───────────────────────────────────────────────────
const geometrySchema = z.object({
  name:           z.string().min(1, "Name is required"),
  drawingNumber:  z.string().optional(),
  concreteGrade:  z.string().min(1, "Grade is required"),
  cover:          z.coerce.number().min(0, "Cover must be positive"),
  dimensions: z.object({
    length:               z.coerce.number().optional(),
    width:                z.coerce.number().optional(),
    height:               z.coerce.number().optional(),
    thickness:            z.coerce.number().optional(),
    internalDiameter:     z.coerce.number().optional(),
    externalDiameter:     z.coerce.number().optional(),
    wallThickness:        z.coerce.number().optional(),
    internalWidth:        z.coerce.number().optional(),
    internalHeight:       z.coerce.number().optional(),
    topSlabThickness:     z.coerce.number().optional(),
    bottomSlabThickness:  z.coerce.number().optional(),
  }),
});

type GeometryValues = z.infer<typeof geometrySchema>;

const FIELD_LABEL: Record<string, string> = {
  internalDiameter: "Internal Diameter",
  externalDiameter: "External Diameter",
  wallThickness:    "Wall Thickness",
  internalWidth:    "Internal Width",
  internalHeight:   "Internal Height",
  topSlabThickness: "Top Slab Thickness",
  bottomSlabThickness: "Bottom Slab Thickness",
};
function fieldLabel(key: string) {
  return FIELD_LABEL[key] ?? key.replace(/([A-Z])/g, " $1").trim().replace(/^./, c => c.toUpperCase());
}

function getRelevantFields(type: string): string[] {
  switch (type) {
    case "box_culvert":   return ["internalWidth", "internalHeight", "wallThickness", "topSlabThickness", "bottomSlabThickness", "length"];
    case "beam":          return ["width", "height", "length"];
    case "wall_panel":
    case "sandwich_panel": return ["width", "height", "thickness"];
    case "manhole_ring":
    case "manhole_base":  return ["internalDiameter", "externalDiameter", "height"];
    case "pile":          return ["externalDiameter", "length"];
    case "tunnel_segment": return ["width", "thickness", "length"];
    case "u_drain":       return ["internalWidth", "internalHeight", "wallThickness", "length"];
    case "l_wall":        return ["width", "height", "length"];
    case "slab":
    case "hollow_core_slab":
    case "double_tee":    return ["width", "height", "thickness", "length"];
    case "staircase":     return ["width", "thickness", "length"];
    default:              return ["length", "width", "height", "thickness"];
  }
}

// ─── Component ────────────────────────────────────────────────────────────────
export default function ElementNew() {
  const params     = useParams<{ projectId: string }>();
  const projectId  = parseInt(params.projectId || "0", 10);
  const [, setLocation] = useLocation();
  const { toast }  = useToast();

  const [step, setStep]               = useState<1 | 2>(1);
  const [selectedType, setSelectedType] = useState<ElementInputElementType | null>(null);

  const createElement = useCreateElement();
  const { data: settings } = useGetSettings({
    query: { queryKey: getGetSettingsQueryKey() },
  });

  const isPipeType = selectedType === "pipe" || selectedType === "jacking_pipe";

  // ── Generic form ──────────────────────────────────────────────────────────
  const form = useForm<GeometryValues>({
    resolver: zodResolver(geometrySchema),
    defaultValues: { name: "", drawingNumber: "", concreteGrade: "C40/50", cover: 40, dimensions: {} },
  });

  // Prefill engineering defaults from platform settings (only while untouched)
  useEffect(() => {
    if (!settings) return;
    if (form.formState.isDirty) return;
    form.reset({
      name: "",
      drawingNumber: "",
      concreteGrade: settings.defaultConcreteGrade,
      cover: settings.defaultCover,
      dimensions: {},
    });
  }, [settings, form]);

  const onGenericSubmit = (data: GeometryValues) => {
    if (!selectedType) return;
    createElement.mutate({ projectId, data: { ...data, elementType: selectedType } }, {
      onSuccess: (el) => {
        toast({ title: "Element Created" });
        setLocation(`/elements/${el.id}`);
      },
      onError: () => toast({ title: "Error", description: "Failed to create element", variant: "destructive" }),
    });
  };

  // ── Pipe form callback ────────────────────────────────────────────────────
  const onPipeSubmit = (
    dimensions: Record<string, unknown>,
    meta: { name: string; drawingNumber?: string; concreteGrade: string; cover: number }
  ) => {
    if (!selectedType) return;
    createElement.mutate({
      projectId,
      data: { ...meta, elementType: selectedType, dimensions: dimensions as any },
    }, {
      onSuccess: (el) => {
        toast({ title: "Element Created" });
        setLocation(`/elements/${el.id}`);
      },
      onError: () => toast({ title: "Error", description: "Failed to create element", variant: "destructive" }),
    });
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-16">
      {/* Header */}
      <div className="flex items-center space-x-4 mb-8">
        <Button variant="ghost" size="icon"
          onClick={() => step === 2 ? setStep(1) : setLocation(`/projects/${projectId}`)}>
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
                isPending={createElement.isPending}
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
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(onGenericSubmit)} className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <FormField control={form.control} name="name" render={({ field }) => (
                        <FormItem><FormLabel>Element Name *</FormLabel>
                          <FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                      )} />
                      <FormField control={form.control} name="drawingNumber" render={({ field }) => (
                        <FormItem><FormLabel>Drawing Number</FormLabel>
                          <FormControl><Input {...field} /></FormControl></FormItem>
                      )} />
                      <FormField control={form.control} name="concreteGrade" render={({ field }) => (
                        <FormItem><FormLabel>Concrete Grade</FormLabel>
                          <FormControl>
                            <Select onValueChange={field.onChange} value={field.value}>
                              <SelectTrigger><SelectValue /></SelectTrigger>
                              <SelectContent>
                                {["C25/30","C30/37","C32/40","C35/45","C40/50","C45/55","C50/60"].map(g => (
                                  <SelectItem key={g} value={g}>{g}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </FormControl><FormMessage /></FormItem>
                      )} />
                      <FormField control={form.control} name="cover" render={({ field }) => (
                        <FormItem><FormLabel>Cover (mm)</FormLabel>
                          <FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>
                      )} />
                    </div>

                    <h3 className="text-sm font-medium pt-4 border-t border-border text-muted-foreground uppercase tracking-wide">
                      Dimensions (mm)
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      {getRelevantFields(selectedType).map(key => (
                        <FormField key={key} control={form.control} name={`dimensions.${key}` as any}
                          render={({ field: f }) => (
                            <FormItem>
                              <FormLabel>{fieldLabel(key)}</FormLabel>
                              <FormControl><Input type="number" {...f} value={f.value ?? ""} /></FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      ))}
                    </div>

                    <div className="flex justify-between pt-6 border-t border-border">
                      <Button type="button" variant="outline" onClick={() => setStep(1)}>Back</Button>
                      <Button type="submit" disabled={createElement.isPending}>
                        {createElement.isPending ? "Creating…" : "Create Element"}
                      </Button>
                    </div>
                  </form>
                </Form>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
