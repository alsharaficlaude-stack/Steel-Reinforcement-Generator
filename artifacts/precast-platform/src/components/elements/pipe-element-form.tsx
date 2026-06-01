import { useEffect, useMemo, useRef } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Info } from "lucide-react";
import type { ElementInputElementType } from "@workspace/api-client-react";

// ─── Standard → Class mapping ────────────────────────────────────────────────
const PIPE_CLASSES: Record<string, { value: string; label: string }[]> = {
  astm_c76:  [
    { value: "class_i",   label: "Class I"   },
    { value: "class_ii",  label: "Class II"  },
    { value: "class_iii", label: "Class III" },
    { value: "class_iv",  label: "Class IV"  },
    { value: "class_v",   label: "Class V"   },
  ],
  astm_c361: [
    { value: "50d",  label: "Class 50D"  },
    { value: "100d", label: "Class 100D" },
    { value: "150d", label: "Class 150D" },
    { value: "200d", label: "Class 200D" },
  ],
  en_1916: [
    { value: "90",  label: "Class 90"  },
    { value: "120", label: "Class 120" },
    { value: "135", label: "Class 135" },
    { value: "150", label: "Class 150" },
    { value: "180", label: "Class 180" },
  ],
  bs_5911: [
    { value: "h",   label: "Class H"   },
    { value: "m",   label: "Class M"   },
    { value: "l",   label: "Class L"   },
    { value: "xl",  label: "Class XL"  },
  ],
  as_4058: [
    { value: "l1", label: "Class L1" },
    { value: "l2", label: "Class L2" },
    { value: "l3", label: "Class L3" },
    { value: "m",  label: "Class M"  },
    { value: "h",  label: "Class H"  },
  ],
  custom: [{ value: "custom", label: "Custom" }],
};

const STANDARD_COVERS: Record<string, Record<string, number>> = {
  astm_c76:  { class_i: 38, class_ii: 38, class_iii: 25, class_iv: 25, class_v: 25 },
  en_1916:   { "90": 25, "120": 25, "135": 20, "150": 20, "180": 20 },
  bs_5911:   { h: 25, m: 30, l: 35, xl: 25 },
};

// ─── Zod schema ───────────────────────────────────────────────────────────────
const pipeSchema = z.object({
  name:           z.string().min(1, "Name required"),
  drawingNumber:  z.string().optional(),
  concreteGrade:  z.string().min(1, "Grade required"),
  revision:       z.string().optional(),

  pipeType:       z.enum(["rcp", "jacking", "pressure", "non_pressure"]),
  pipeStandard:   z.enum(["astm_c76", "astm_c361", "en_1916", "bs_5911", "as_4058", "custom"]),
  pipeClass:      z.string().min(1, "Class required"),

  geometryMode:   z.enum(["id_od", "id_wt"]),
  internalDiameter:  z.coerce.number().positive("ID required"),
  externalDiameter:  z.coerce.number().optional(),
  wallThickness:     z.coerce.number().optional(),
  effectiveLength:   z.coerce.number().positive("Effective length required"),
  overallLength:     z.coerce.number().optional(),

  wallType:       z.enum(["single_cage", "double_cage", "triple_cage", "solid_wall", "composite"]),

  // Cage 1
  c1Cover:            z.coerce.number().optional(),
  c1CircumDia:        z.coerce.number().optional(),
  c1CircumLayers:     z.coerce.number().optional(),
  c1CircumSpacing:    z.coerce.number().optional(),
  c1LongDia:          z.coerce.number().optional(),
  c1LongQty:          z.coerce.number().optional(),
  c1LongDistMethod:   z.string().optional(),
  // Cage 2
  c2Cover:            z.coerce.number().optional(),
  c2CircumDia:        z.coerce.number().optional(),
  c2CircumLayers:     z.coerce.number().optional(),
  c2CircumSpacing:    z.coerce.number().optional(),
  c2LongDia:          z.coerce.number().optional(),
  c2LongQty:          z.coerce.number().optional(),
  c2LongDistMethod:   z.string().optional(),
  // Cage 3
  c3Cover:            z.coerce.number().optional(),
  c3CircumDia:        z.coerce.number().optional(),
  c3CircumLayers:     z.coerce.number().optional(),
  c3CircumSpacing:    z.coerce.number().optional(),
  c3LongDia:          z.coerce.number().optional(),
  c3LongQty:          z.coerce.number().optional(),
  c3LongDistMethod:   z.string().optional(),

  distributionLayout: z.enum(["uniform", "crown", "invert", "springline", "custom"]),
  crownExtraReinf:    z.boolean().optional(),
  invertExtraReinf:   z.boolean().optional(),
  springlineExtraReinf: z.boolean().optional(),

  jointType:      z.enum(["spigot_socket", "tongue_groove", "flush", "rubber_ring", "custom"]),

  liftPoints:     z.coerce.number().optional(),
  anchorType:     z.string().optional(),
  anchorCapacity: z.coerce.number().optional(),
});

export type PipeFormValues = z.infer<typeof pipeSchema>;

export interface PipeElementFormProps {
  elementType: ElementInputElementType;
  onSubmit: (dimensions: Record<string, unknown>, meta: { name: string; drawingNumber?: string; concreteGrade: string; cover: number }) => void;
  isPending: boolean;
  onBack: () => void;
  defaultConcreteGrade?: string;
  /** When provided (edit mode), prefills the form and suppresses standard-driven auto-resets on mount. */
  initialValues?: Partial<PipeFormValues>;
  submitLabel?: string;
  pendingLabel?: string;
}

export default function PipeElementForm({ elementType, onSubmit, isPending, onBack, defaultConcreteGrade, initialValues, submitLabel = "Create Element", pendingLabel = "Creating…" }: PipeElementFormProps) {
  const isJacking = elementType === "jacking_pipe";
  const isEditing = !!initialValues;
  const cleanInitial = initialValues
    ? (Object.fromEntries(Object.entries(initialValues).filter(([, v]) => v !== undefined && v !== null)) as Partial<PipeFormValues>)
    : {};

  const form = useForm<PipeFormValues>({
    resolver: zodResolver(pipeSchema),
    defaultValues: {
      name:               isJacking ? "Jacking Pipe" : "Reinforced Concrete Pipe",
      drawingNumber:      "",
      concreteGrade:      defaultConcreteGrade ?? "C40/50",
      revision:           "00",
      pipeType:           isJacking ? "jacking" : "rcp",
      pipeStandard:       isJacking ? "en_1916" : "bs_5911",
      pipeClass:          isJacking ? "135" : "h",
      geometryMode:       "id_od",
      internalDiameter:   500,
      externalDiameter:   765,
      wallThickness:      132.5,
      effectiveLength:    2500,
      overallLength:      2600,
      wallType:           "single_cage",
      c1Cover:            40,
      c1CircumDia:        12,
      c1CircumLayers:     1,
      c1CircumSpacing:    200,
      c1LongDia:          12,
      c1LongQty:          8,
      c1LongDistMethod:   "uniform",
      c2Cover:            25,
      c2CircumDia:        10,
      c2CircumLayers:     1,
      c2CircumSpacing:    200,
      c2LongDia:          10,
      c2LongQty:          8,
      c2LongDistMethod:   "uniform",
      c3Cover:            25,
      c3CircumDia:        10,
      c3CircumLayers:     1,
      c3CircumSpacing:    200,
      c3LongDia:          10,
      c3LongQty:          8,
      c3LongDistMethod:   "uniform",
      distributionLayout: "uniform",
      crownExtraReinf:    false,
      invertExtraReinf:   false,
      springlineExtraReinf: false,
      jointType:          isJacking ? "tongue_groove" : "spigot_socket",
      liftPoints:         2,
      anchorType:         "ferrule",
      anchorCapacity:     50,
      ...cleanInitial,
    },
  });

  // Refs to skip standard-driven auto-resets on the first run while editing,
  // so loaded values (pipe class, cover) are not clobbered on mount.
  const classResetMounted = useRef(false);
  const coverAutoMounted = useRef(false);

  const [geometryMode, internalDiameter, externalDiameter, wallThickness,
    pipeStandard, pipeClass, wallType, distributionLayout] = useWatch({
    control: form.control,
    name: ["geometryMode", "internalDiameter", "externalDiameter", "wallThickness",
      "pipeStandard", "pipeClass", "wallType", "distributionLayout"],
  });

  // Auto-calculate OD or WT
  useEffect(() => {
    const ID = Number(internalDiameter) || 0;
    if (geometryMode === "id_od") {
      const OD = Number(externalDiameter) || 0;
      if (ID > 0 && OD > 0 && OD > ID) {
        form.setValue("wallThickness", parseFloat(((OD - ID) / 2).toFixed(1)));
      }
    } else {
      const WT = Number(wallThickness) || 0;
      if (ID > 0 && WT > 0) {
        form.setValue("externalDiameter", parseFloat((ID + 2 * WT).toFixed(1)));
      }
    }
  }, [internalDiameter, externalDiameter, wallThickness, geometryMode]);

  // Auto-set cover from standard/class
  useEffect(() => {
    if (isEditing && !coverAutoMounted.current) {
      coverAutoMounted.current = true;
      return;
    }
    const stdCover = STANDARD_COVERS[pipeStandard]?.[pipeClass];
    if (stdCover) form.setValue("c1Cover", stdCover);
  }, [pipeStandard, pipeClass]);

  // Prefill concrete grade from platform settings (only while untouched)
  useEffect(() => {
    if (!defaultConcreteGrade) return;
    if (form.getFieldState("concreteGrade").isDirty) return;
    form.setValue("concreteGrade", defaultConcreteGrade);
  }, [defaultConcreteGrade, form]);

  // Reset pipe class when standard changes
  useEffect(() => {
    if (isEditing && !classResetMounted.current) {
      classResetMounted.current = true;
      return;
    }
    const classes = PIPE_CLASSES[pipeStandard] ?? [];
    if (classes.length > 0) form.setValue("pipeClass", classes[0].value);
  }, [pipeStandard]);

  const availableClasses = useMemo(() => PIPE_CLASSES[pipeStandard] ?? [], [pipeStandard]);

  const showCage2 = wallType === "double_cage" || wallType === "triple_cage" || wallType === "composite";
  const showCage3 = wallType === "triple_cage";
  const showZones = distributionLayout !== "uniform";

  const cageCount = showCage3 ? 3 : showCage2 ? 2 : 1;

  // Derived geometry display values
  const ID = Number(internalDiameter) || 0;
  const OD = Number(externalDiameter) || 0;
  const WT = Number(wallThickness) || 0;
  const midDia = ID > 0 && OD > 0 ? ((ID + OD) / 2).toFixed(0) : "—";
  const concreteArea = ID > 0 && OD > 0
    ? (Math.PI / 4 * (OD ** 2 - ID ** 2) / 1e6).toFixed(4)
    : "—";

  const handleSubmit = (data: PipeFormValues) => {
    const OD_val = Number(data.externalDiameter) || Number(data.internalDiameter) + 2 * Number(data.wallThickness || 0);
    const cover = Number(data.c1Cover) || 40;

    const dimensions: Record<string, unknown> = {
      internalDiameter:   Number(data.internalDiameter),
      externalDiameter:   OD_val,
      wallThickness:      Number(data.wallThickness) || (OD_val - Number(data.internalDiameter)) / 2,
      length:             Number(data.effectiveLength),
      effectiveLength:    Number(data.effectiveLength),
      overallLength:      Number(data.overallLength) || Number(data.effectiveLength),
      pipeType:           data.pipeType,
      pipeStandard:       data.pipeStandard,
      pipeClass:          data.pipeClass,
      wallType:           data.wallType,
      cageCount,
      c1Cover:            data.c1Cover,
      c1CircumDia:        data.c1CircumDia,
      c1CircumLayers:     data.c1CircumLayers,
      c1CircumSpacing:    data.c1CircumSpacing,
      c1LongDia:          data.c1LongDia,
      c1LongQty:          data.c1LongQty,
      c1LongDistMethod:   data.c1LongDistMethod,
      distributionLayout: data.distributionLayout,
      crownExtraReinf:    data.crownExtraReinf,
      invertExtraReinf:   data.invertExtraReinf,
      springlineExtraReinf: data.springlineExtraReinf,
      jointType:          data.jointType,
      liftPoints:         data.liftPoints,
      anchorType:         data.anchorType,
      anchorCapacity:     data.anchorCapacity,
    };

    if (showCage2) {
      Object.assign(dimensions, {
        c2Cover: data.c2Cover, c2CircumDia: data.c2CircumDia,
        c2CircumLayers: data.c2CircumLayers, c2CircumSpacing: data.c2CircumSpacing,
        c2LongDia: data.c2LongDia, c2LongQty: data.c2LongQty, c2LongDistMethod: data.c2LongDistMethod,
      });
    }
    if (showCage3) {
      Object.assign(dimensions, {
        c3Cover: data.c3Cover, c3CircumDia: data.c3CircumDia,
        c3CircumLayers: data.c3CircumLayers, c3CircumSpacing: data.c3CircumSpacing,
        c3LongDia: data.c3LongDia, c3LongQty: data.c3LongQty, c3LongDistMethod: data.c3LongDistMethod,
      });
    }

    onSubmit(dimensions, {
      name: data.name,
      drawingNumber: data.drawingNumber,
      concreteGrade: data.concreteGrade,
      cover,
    });
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-0">
        {/* ── Header fields ── */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-6 border-b border-border">
          <FormField control={form.control} name="name" render={({ field }) => (
            <FormItem className="col-span-2"><FormLabel>Element Name *</FormLabel>
              <FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
          )} />
          <FormField control={form.control} name="drawingNumber" render={({ field }) => (
            <FormItem><FormLabel>Drawing No.</FormLabel>
              <FormControl><Input {...field} /></FormControl></FormItem>
          )} />
          <FormField control={form.control} name="concreteGrade" render={({ field }) => (
            <FormItem><FormLabel>Concrete Grade</FormLabel>
              <FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
          )} />
        </div>

        {/* ── Tabbed sections ── */}
        <Tabs defaultValue="classification" className="w-full">
          <TabsList className="w-full justify-start rounded-none border-b border-border bg-transparent h-10 px-6 gap-1 overflow-x-auto">
            {[
              ["classification", "Classification"],
              ["geometry",       "Geometry"],
              ["reinforcement",  "Reinforcement"],
              ["layout",         "Distribution"],
              ["joint",          "Joint Details"],
              ["lifting",        "Lifting"],
            ].map(([value, label]) => (
              <TabsTrigger key={value} value={value}
                className="text-xs rounded-md data-[state=active]:bg-primary data-[state=active]:text-primary-foreground px-3 h-7">
                {label}
              </TabsTrigger>
            ))}
          </TabsList>

          {/* ──────────── CLASSIFICATION ──────────── */}
          <TabsContent value="classification" className="p-6 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <FormField control={form.control} name="pipeType" render={({ field }) => (
                <FormItem><FormLabel>Pipe Type</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                    <SelectContent>
                      <SelectItem value="rcp">Reinforced Concrete Pipe (RCP)</SelectItem>
                      <SelectItem value="jacking">Jacking Pipe</SelectItem>
                      <SelectItem value="pressure">Pressure Pipe</SelectItem>
                      <SelectItem value="non_pressure">Non-Pressure Pipe</SelectItem>
                    </SelectContent>
                  </Select>
                </FormItem>
              )} />

              <FormField control={form.control} name="pipeStandard" render={({ field }) => (
                <FormItem><FormLabel>Standard</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                    <SelectContent>
                      <SelectItem value="astm_c76">ASTM C76</SelectItem>
                      <SelectItem value="astm_c361">ASTM C361</SelectItem>
                      <SelectItem value="en_1916">EN 1916</SelectItem>
                      <SelectItem value="bs_5911">BS 5911</SelectItem>
                      <SelectItem value="as_4058">AS 4058</SelectItem>
                      <SelectItem value="custom">Custom Standard</SelectItem>
                    </SelectContent>
                  </Select>
                </FormItem>
              )} />

              <FormField control={form.control} name="pipeClass" render={({ field }) => (
                <FormItem><FormLabel>Pipe Class</FormLabel>
                  {pipeStandard === "custom" ? (
                    <FormControl><Input {...field} placeholder="Enter class" /></FormControl>
                  ) : (
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                      <SelectContent>
                        {availableClasses.map(c => (
                          <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  <FormMessage />
                </FormItem>
              )} />
            </div>

            <div className="rounded-lg border border-blue-500/20 bg-blue-500/5 p-4 flex gap-3">
              <Info className="w-4 h-4 text-blue-400 flex-shrink-0 mt-0.5" />
              <div className="text-xs text-blue-300 space-y-1">
                <p className="font-medium">Standard Requirements</p>
                {pipeStandard === "astm_c76" && <p>ASTM C76 — Reinforced Concrete Culvert, Storm Drain and Sewer Pipe. Class III–V for structural loading; Class I–II for low-fill applications.</p>}
                {pipeStandard === "astm_c361" && <p>ASTM C361 — Reinforced Concrete Low-Head Pressure Pipe. D-load ratings (50D–200D) specify the 3-edge bearing load at 0.01″ crack.</p>}
                {pipeStandard === "en_1916" && <p>EN 1916 — Concrete pipes and fittings. Class defines the 3-edge bearing test load in kN/m. Cover per BS EN 1992.</p>}
                {pipeStandard === "bs_5911" && <p>BS 5911 — Concrete pipes and ancillary concrete products. Class H/M/L defined by D-load (crushing load per unit length).</p>}
                {pipeStandard === "as_4058" && <p>AS 4058 — Precast concrete pipes. Classes L1–H relate to characteristic crushing strength requirements.</p>}
                {pipeStandard === "custom" && <p>Custom standard — specify all reinforcement parameters manually.</p>}
              </div>
            </div>
          </TabsContent>

          {/* ──────────── GEOMETRY ──────────── */}
          <TabsContent value="geometry" className="p-6 space-y-6">
            <div className="flex items-center gap-4">
              <span className="text-sm font-medium">Input Mode:</span>
              <FormField control={form.control} name="geometryMode" render={({ field }) => (
                <div className="flex gap-2">
                  {[["id_od", "ID + OD"], ["id_wt", "ID + Wall Thickness"]].map(([v, l]) => (
                    <button key={v} type="button"
                      className={`px-3 py-1 rounded text-xs font-medium border transition-colors ${field.value === v ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/50"}`}
                      onClick={() => field.onChange(v)}>
                      {l}
                    </button>
                  ))}
                </div>
              )} />
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
              <FormField control={form.control} name="internalDiameter" render={({ field }) => (
                <FormItem><FormLabel>Internal Diameter (mm) *</FormLabel>
                  <FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>
              )} />

              {geometryMode === "id_od" ? (
                <FormField control={form.control} name="externalDiameter" render={({ field }) => (
                  <FormItem><FormLabel>External Diameter (mm) *</FormLabel>
                    <FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
              ) : (
                <FormField control={form.control} name="wallThickness" render={({ field }) => (
                  <FormItem><FormLabel>Wall Thickness (mm) *</FormLabel>
                    <FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
              )}

              {geometryMode === "id_od" ? (
                <div className="flex flex-col gap-1 justify-end">
                  <span className="text-xs text-muted-foreground font-medium">Wall Thickness (calc)</span>
                  <div className="h-9 flex items-center px-3 rounded border border-border bg-muted/30 text-sm font-mono">
                    {WT > 0 ? `${WT} mm` : "—"}
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-1 justify-end">
                  <span className="text-xs text-muted-foreground font-medium">External Diameter (calc)</span>
                  <div className="h-9 flex items-center px-3 rounded border border-border bg-muted/30 text-sm font-mono">
                    {OD > 0 ? `${OD} mm` : "—"}
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-1 justify-end">
                <span className="text-xs text-muted-foreground font-medium">Mean Diameter</span>
                <div className="h-9 flex items-center px-3 rounded border border-border bg-muted/30 text-sm font-mono">
                  {midDia} mm
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
              <FormField control={form.control} name="effectiveLength" render={({ field }) => (
                <FormItem><FormLabel>Effective Length (mm) *</FormLabel>
                  <FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>
              )} />
              <FormField control={form.control} name="overallLength" render={({ field }) => (
                <FormItem><FormLabel>Overall Length (mm)</FormLabel>
                  <FormControl><Input type="number" {...field} /></FormControl></FormItem>
              )} />
              <div className="flex flex-col gap-1 justify-end">
                <span className="text-xs text-muted-foreground font-medium">Cross-Section Area</span>
                <div className="h-9 flex items-center px-3 rounded border border-border bg-muted/30 text-sm font-mono">
                  {concreteArea} m²
                </div>
              </div>
            </div>
          </TabsContent>

          {/* ──────────── REINFORCEMENT ──────────── */}
          <TabsContent value="reinforcement" className="p-6 space-y-6">
            <FormField control={form.control} name="wallType" render={({ field }) => (
              <FormItem><FormLabel>Wall / Cage Type</FormLabel>
                <div className="flex flex-wrap gap-2 mt-1">
                  {[
                    ["single_cage",  "Single Cage"],
                    ["double_cage",  "Double Cage"],
                    ["triple_cage",  "Triple Cage"],
                    ["solid_wall",   "Solid Wall"],
                    ["composite",    "Composite"],
                  ].map(([v, l]) => (
                    <button key={v} type="button"
                      className={`px-3 py-1.5 rounded text-xs font-medium border transition-colors ${field.value === v ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/50"}`}
                      onClick={() => field.onChange(v)}>
                      {l}
                    </button>
                  ))}
                </div>
              </FormItem>
            )} />

            {wallType !== "solid_wall" && (
              <div className="space-y-6">
                {[1, ...(showCage2 ? [2] : []), ...(showCage3 ? [3] : [])].map(cage => (
                  <CageSection key={cage} cage={cage} form={form} />
                ))}
              </div>
            )}

            {wallType === "solid_wall" && (
              <div className="rounded-lg border border-border p-4 text-sm text-muted-foreground">
                Solid wall (unreinforced) — no cage reinforcement required. Cover and concrete grade apply.
              </div>
            )}
          </TabsContent>

          {/* ──────────── DISTRIBUTION LAYOUT ──────────── */}
          <TabsContent value="layout" className="p-6 space-y-6">
            <FormField control={form.control} name="distributionLayout" render={({ field }) => (
              <FormItem><FormLabel>Reinforcement Distribution Layout</FormLabel>
                <div className="flex flex-wrap gap-2 mt-1">
                  {[
                    ["uniform",     "Uniform Distribution"],
                    ["crown",       "Crown Reinforcement"],
                    ["invert",      "Invert Reinforcement"],
                    ["springline",  "Springline Reinforcement"],
                    ["custom",      "Custom Distribution"],
                  ].map(([v, l]) => (
                    <button key={v} type="button"
                      className={`px-3 py-1.5 rounded text-xs font-medium border transition-colors ${field.value === v ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/50"}`}
                      onClick={() => field.onChange(v)}>
                      {l}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground mt-2">
                  Uniform distribution places equal reinforcement around the full circumference. Zone-specific layouts concentrate reinforcement at critical cross-section locations per ASTM/EN load analysis.
                </p>
              </FormItem>
            )} />

            {showZones && (
              <div className="space-y-4">
                <p className="text-sm font-medium">Zone-Specific Reinforcement</p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {[
                    ["crownExtraReinf",      "Crown",      "Top of pipe — highest compressive zone under earth/traffic loading"],
                    ["springlineExtraReinf", "Springline", "90° from invert — maximum horizontal thrust zone"],
                    ["invertExtraReinf",     "Invert",     "Bottom of pipe — tensile reinforcement for bedding reaction"],
                  ].map(([name, label, desc]) => (
                    <div key={name} className="border border-border rounded-lg p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium">{label}</span>
                        <FormField control={form.control} name={name as any} render={({ field }) => (
                          <Switch checked={field.value ?? false} onCheckedChange={field.onChange} />
                        )} />
                      </div>
                      <p className="text-xs text-muted-foreground">{desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </TabsContent>

          {/* ──────────── JOINT DETAILS ──────────── */}
          <TabsContent value="joint" className="p-6 space-y-6">
            <FormField control={form.control} name="jointType" render={({ field }) => (
              <FormItem><FormLabel>Joint Type</FormLabel>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-2">
                  {[
                    ["spigot_socket", "Spigot & Socket",   "Standard precast joint with elastomeric seal. Most common for gravity drainage."],
                    ["tongue_groove", "Tongue & Groove",   "Tight mechanical interlock. Preferred for jacking and thrust-bore applications."],
                    ["flush",         "Flush Joint",       "Flat butt joint. Used where internal access is required without protrusions."],
                    ["rubber_ring",   "Rubber Ring Joint", "Flexible sealed joint. Accommodates differential settlement and thermal movement."],
                    ["custom",        "Custom Joint",      "Proprietary or project-specific joint — specify in notes."],
                  ].map(([v, l, desc]) => (
                    <button key={v} type="button"
                      className={`text-left p-4 rounded-lg border transition-colors ${field.value === v ? "border-primary bg-primary/5" : "border-border hover:border-primary/30"}`}
                      onClick={() => field.onChange(v)}>
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-medium">{l}</span>
                        {field.value === v && <Badge className="text-xs" variant="default">Selected</Badge>}
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">{desc}</p>
                    </button>
                  ))}
                </div>
              </FormItem>
            )} />
          </TabsContent>

          {/* ──────────── LIFTING ──────────── */}
          <TabsContent value="lifting" className="p-6 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <FormField control={form.control} name="liftPoints" render={({ field }) => (
                <FormItem><FormLabel>Number of Lift Points</FormLabel>
                  <Select onValueChange={(v) => field.onChange(Number(v))} value={String(field.value ?? 2)}>
                    <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                    <SelectContent>
                      <SelectItem value="1">1 — Single-point (short pipe)</SelectItem>
                      <SelectItem value="2">2 — Two-point (standard)</SelectItem>
                      <SelectItem value="3">3 — Three-point (long pipe)</SelectItem>
                      <SelectItem value="4">4 — Four-point (very heavy)</SelectItem>
                    </SelectContent>
                  </Select>
                </FormItem>
              )} />

              <FormField control={form.control} name="anchorType" render={({ field }) => (
                <FormItem><FormLabel>Anchor Type</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value ?? "ferrule"}>
                    <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                    <SelectContent>
                      <SelectItem value="ferrule">Ferrule Insert</SelectItem>
                      <SelectItem value="ring_anchor">Ring Anchor</SelectItem>
                      <SelectItem value="lifting_clutch">Lifting Clutch</SelectItem>
                      <SelectItem value="sling_around">Sling Around</SelectItem>
                      <SelectItem value="spreader_beam">Spreader Beam</SelectItem>
                      <SelectItem value="custom">Custom</SelectItem>
                    </SelectContent>
                  </Select>
                </FormItem>
              )} />

              <FormField control={form.control} name="anchorCapacity" render={({ field }) => (
                <FormItem><FormLabel>Anchor Safe Working Load (kN)</FormLabel>
                  <FormControl><Input type="number" {...field} value={field.value ?? ""} /></FormControl>
                </FormItem>
              )} />
            </div>

            <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-4 flex gap-3">
              <Info className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
              <div className="text-xs text-amber-300 space-y-1">
                <p className="font-medium">Lifting Design Notes</p>
                <p>Lift load calculations are generated automatically from element weight, lift point geometry, and sling angle. Safety factor of 2.0 applied per BS EN 13155. Verify anchor SWL against computed load per lift point.</p>
              </div>
            </div>
          </TabsContent>
        </Tabs>

        {/* ── Footer ── */}
        <div className="flex justify-between p-6 border-t border-border">
          <Button type="button" variant="outline" onClick={onBack}>Back</Button>
          <Button type="submit" disabled={isPending} className="min-w-[140px]">
            {isPending ? pendingLabel : submitLabel}
          </Button>
        </div>
      </form>
    </Form>
  );
}

// ─── Cage sub-section ────────────────────────────────────────────────────────
function CageSection({ cage, form }: { cage: number; form: ReturnType<typeof useForm<PipeFormValues>> }) {
  const prefix = `c${cage}` as "c1" | "c2" | "c3";
  const labels = ["Outer Cage", "Inner Cage", "Middle Cage"];
  const label = cage === 1 ? labels[0] : cage === 2 ? labels[1] : labels[2];

  return (
    <div className="rounded-lg border border-border p-4 space-y-4">
      <div className="flex items-center gap-3">
        <span className="text-sm font-semibold">{label}</span>
        <Separator className="flex-1" />
      </div>

      <div className="space-y-4">
        <div>
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-3">Circumferential Reinforcement</p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <FormField control={form.control} name={`${prefix}CircumDia` as any} render={({ field }) => (
              <FormItem><FormLabel>Bar Dia (mm)</FormLabel>
                <Select onValueChange={(v) => field.onChange(Number(v))} value={String(field.value ?? 12)}>
                  <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                  <SelectContent>
                    {[6, 8, 10, 12, 16, 20, 25].map(d => (
                      <SelectItem key={d} value={String(d)}>T{d}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormItem>
            )} />
            <FormField control={form.control} name={`${prefix}CircumLayers` as any} render={({ field }) => (
              <FormItem><FormLabel>No. of Layers</FormLabel>
                <Select onValueChange={(v) => field.onChange(Number(v))} value={String(field.value ?? 1)}>
                  <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                  <SelectContent>
                    <SelectItem value="1">1 Layer</SelectItem>
                    <SelectItem value="2">2 Layers</SelectItem>
                    <SelectItem value="3">3 Layers</SelectItem>
                  </SelectContent>
                </Select>
              </FormItem>
            )} />
            <FormField control={form.control} name={`${prefix}CircumSpacing` as any} render={({ field }) => (
              <FormItem><FormLabel>Spacing (mm)</FormLabel>
                <FormControl><Input type="number" {...field} value={field.value ?? ""} /></FormControl>
              </FormItem>
            )} />
            <FormField control={form.control} name={`${prefix}Cover` as any} render={({ field }) => (
              <FormItem><FormLabel>Cover (mm)</FormLabel>
                <FormControl><Input type="number" {...field} value={field.value ?? ""} /></FormControl>
              </FormItem>
            )} />
          </div>
        </div>

        <div>
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-3">Longitudinal Reinforcement</p>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            <FormField control={form.control} name={`${prefix}LongDia` as any} render={({ field }) => (
              <FormItem><FormLabel>Bar Dia (mm)</FormLabel>
                <Select onValueChange={(v) => field.onChange(Number(v))} value={String(field.value ?? 12)}>
                  <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                  <SelectContent>
                    {[6, 8, 10, 12, 16, 20, 25].map(d => (
                      <SelectItem key={d} value={String(d)}>T{d}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormItem>
            )} />
            <FormField control={form.control} name={`${prefix}LongQty` as any} render={({ field }) => (
              <FormItem><FormLabel>Quantity</FormLabel>
                <FormControl><Input type="number" {...field} value={field.value ?? ""} /></FormControl>
              </FormItem>
            )} />
            <FormField control={form.control} name={`${prefix}LongDistMethod` as any} render={({ field }) => (
              <FormItem><FormLabel>Distribution Method</FormLabel>
                <Select onValueChange={field.onChange} value={field.value ?? "uniform"}>
                  <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                  <SelectContent>
                    <SelectItem value="uniform">Uniform</SelectItem>
                    <SelectItem value="crown_heavy">Crown-Heavy</SelectItem>
                    <SelectItem value="invert_heavy">Invert-Heavy</SelectItem>
                    <SelectItem value="custom">Custom</SelectItem>
                  </SelectContent>
                </Select>
              </FormItem>
            )} />
          </div>
        </div>
      </div>
    </div>
  );
}
