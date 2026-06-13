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
import { Info, Settings2, Ruler, Cog, Anchor } from "lucide-react";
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

  const classResetMounted = useRef(false);
  const coverAutoMounted = useRef(false);

  const [geometryMode, internalDiameter, externalDiameter, wallThickness,
    pipeStandard, pipeClass, wallType, distributionLayout] = useWatch({
    control: form.control,
    name: ["geometryMode", "internalDiameter", "externalDiameter", "wallThickness",
      "pipeStandard", "pipeClass", "wallType", "distributionLayout"],
  });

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
  }, [internalDiameter, externalDiameter, wallThickness, geometryMode, form]);

  useEffect(() => {
    if (isEditing && !coverAutoMounted.current) {
      coverAutoMounted.current = true;
      return;
    }
    const stdCover = STANDARD_COVERS[pipeStandard]?.[pipeClass];
    if (stdCover) form.setValue("c1Cover", stdCover);
  }, [pipeStandard, pipeClass, isEditing, form]);

  useEffect(() => {
    if (!defaultConcreteGrade) return;
    if (form.getFieldState("concreteGrade").isDirty) return;
    form.setValue("concreteGrade", defaultConcreteGrade);
  }, [defaultConcreteGrade, form]);

  useEffect(() => {
    if (isEditing && !classResetMounted.current) {
      classResetMounted.current = true;
      return;
    }
    const classes = PIPE_CLASSES[pipeStandard] ?? [];
    if (classes.length > 0) form.setValue("pipeClass", classes[0].value);
  }, [pipeStandard, isEditing, form]);

  const availableClasses = useMemo(() => PIPE_CLASSES[pipeStandard] ?? [], [pipeStandard]);

  const showCage2 = wallType === "double_cage" || wallType === "triple_cage" || wallType === "composite";
  const showCage3 = wallType === "triple_cage";
  const showZones = distributionLayout !== "uniform";

  const cageCount = showCage3 ? 3 : showCage2 ? 2 : 1;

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
      <form onSubmit={form.handleSubmit(handleSubmit)} className="flex flex-col h-full">
        {/* Header fields */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-5 p-6 border-b border-border/50 bg-background/30">
          <FormField control={form.control} name="name" render={({ field }) => (
            <FormItem className="col-span-2">
              <FormLabel className="text-xs font-semibold text-muted-foreground uppercase">Element Name *</FormLabel>
              <FormControl><Input {...field} className="bg-background focus-visible:ring-primary/50" /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="drawingNumber" render={({ field }) => (
            <FormItem>
              <FormLabel className="text-xs font-semibold text-muted-foreground uppercase">Drawing No.</FormLabel>
              <FormControl><Input {...field} className="bg-background font-mono text-sm focus-visible:ring-primary/50" /></FormControl>
            </FormItem>
          )} />
          <FormField control={form.control} name="concreteGrade" render={({ field }) => (
            <FormItem>
              <FormLabel className="text-xs font-semibold text-muted-foreground uppercase">Concrete Grade</FormLabel>
              <FormControl><Input {...field} className="bg-background font-mono text-sm focus-visible:ring-primary/50" /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
        </div>

        {/* Tabbed sections */}
        <div className="flex-1">
          <Tabs defaultValue="classification" className="w-full h-full flex flex-col">
            <div className="px-6 border-b border-border/50 bg-muted/10">
              <TabsList className="bg-transparent h-12 gap-6 p-0">
                {[
                  ["classification", "Classification", Settings2],
                  ["geometry",       "Geometry", Ruler],
                  ["reinforcement",  "Reinforcement", Cog],
                  ["joint",          "Joint Details", Anchor],
                ].map(([value, label, Icon]) => (
                  <TabsTrigger key={value as string} value={value as string}
                    className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none px-0 h-12 font-medium text-muted-foreground data-[state=active]:text-foreground transition-none">
                    {/* @ts-ignore */}
                    <Icon className="w-4 h-4 mr-2" />
                    {label as string}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>

            {/* CLASSIFICATION */}
            <TabsContent value="classification" className="p-6 m-0 space-y-6 focus-visible:outline-none">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <FormField control={form.control} name="pipeType" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold text-muted-foreground uppercase">Pipe Type</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl><SelectTrigger className="bg-background/50"><SelectValue /></SelectTrigger></FormControl>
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
                  <FormItem>
                    <FormLabel className="text-xs font-semibold text-muted-foreground uppercase">Standard</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl><SelectTrigger className="bg-background/50"><SelectValue /></SelectTrigger></FormControl>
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
                  <FormItem>
                    <FormLabel className="text-xs font-semibold text-muted-foreground uppercase">Pipe Class</FormLabel>
                    {pipeStandard === "custom" ? (
                      <FormControl><Input {...field} placeholder="Enter class" className="bg-background/50" /></FormControl>
                    ) : (
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl><SelectTrigger className="bg-background/50"><SelectValue /></SelectTrigger></FormControl>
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

              <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 flex gap-4 mt-8 shadow-sm">
                <div className="bg-primary/20 w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0">
                  <Info className="w-4 h-4 text-primary" />
                </div>
                <div className="text-sm text-foreground space-y-1 mt-1">
                  <p className="font-semibold tracking-tight text-primary">Standard Requirements</p>
                  {pipeStandard === "astm_c76" && <p className="text-muted-foreground">ASTM C76 — Reinforced Concrete Culvert, Storm Drain and Sewer Pipe. Class III–V for structural loading; Class I–II for low-fill applications.</p>}
                  {pipeStandard === "astm_c361" && <p className="text-muted-foreground">ASTM C361 — Reinforced Concrete Low-Head Pressure Pipe. D-load ratings (50D–200D) specify the 3-edge bearing load at 0.01″ crack.</p>}
                  {pipeStandard === "en_1916" && <p className="text-muted-foreground">EN 1916 — Concrete pipes and fittings. Class defines the 3-edge bearing test load in kN/m. Cover per BS EN 1992.</p>}
                  {pipeStandard === "bs_5911" && <p className="text-muted-foreground">BS 5911 — Concrete pipes and ancillary concrete products. Class H/M/L defined by D-load (crushing load per unit length).</p>}
                  {pipeStandard === "as_4058" && <p className="text-muted-foreground">AS 4058 — Precast concrete pipes. Classes L1–H relate to characteristic crushing strength requirements.</p>}
                  {pipeStandard === "custom" && <p className="text-muted-foreground">Custom standard — specify all reinforcement parameters manually.</p>}
                </div>
              </div>
            </TabsContent>

            {/* GEOMETRY */}
            <TabsContent value="geometry" className="p-6 m-0 space-y-8 focus-visible:outline-none">
              <div className="flex items-center gap-4 bg-muted/30 p-3 rounded-lg border border-border/50 inline-flex">
                <span className="text-xs font-semibold text-muted-foreground uppercase">Input Mode:</span>
                <FormField control={form.control} name="geometryMode" render={({ field }) => (
                  <div className="flex gap-2">
                    {[["id_od", "ID + OD"], ["id_wt", "ID + Wall Thickness"]].map(([v, l]) => (
                      <button key={v} type="button"
                        className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${field.value === v ? "bg-primary text-primary-foreground shadow-sm" : "bg-background border border-border text-muted-foreground hover:border-primary/50"}`}
                        onClick={() => field.onChange(v)}>
                        {l}
                      </button>
                    ))}
                  </div>
                )} />
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                <FormField control={form.control} name="internalDiameter" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold text-muted-foreground uppercase">Internal Diameter (mm) *</FormLabel>
                    <FormControl><Input type="number" {...field} className="bg-background/50 font-mono text-sm" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />

                {geometryMode === "id_od" ? (
                  <FormField control={form.control} name="externalDiameter" render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold text-muted-foreground uppercase">External Diameter (mm) *</FormLabel>
                      <FormControl><Input type="number" {...field} className="bg-background/50 font-mono text-sm" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                ) : (
                  <FormField control={form.control} name="wallThickness" render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold text-muted-foreground uppercase">Wall Thickness (mm) *</FormLabel>
                      <FormControl><Input type="number" {...field} className="bg-background/50 font-mono text-sm" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                )}

                {geometryMode === "id_od" ? (
                  <div className="flex flex-col gap-1.5 justify-end">
                    <span className="text-xs font-semibold text-muted-foreground uppercase">Wall Thickness (calc)</span>
                    <div className="h-10 flex items-center px-3 rounded-md border border-border/50 bg-muted/50 text-sm font-mono text-foreground">
                      {WT > 0 ? `${WT} mm` : "—"}
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-1.5 justify-end">
                    <span className="text-xs font-semibold text-muted-foreground uppercase">Ext. Diameter (calc)</span>
                    <div className="h-10 flex items-center px-3 rounded-md border border-border/50 bg-muted/50 text-sm font-mono text-foreground">
                      {OD > 0 ? `${OD} mm` : "—"}
                    </div>
                  </div>
                )}

                <div className="flex flex-col gap-1.5 justify-end">
                  <span className="text-xs font-semibold text-muted-foreground uppercase">Mean Diameter</span>
                  <div className="h-10 flex items-center px-3 rounded-md border border-border/50 bg-muted/50 text-sm font-mono text-foreground">
                    {midDia} mm
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                <FormField control={form.control} name="effectiveLength" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold text-muted-foreground uppercase">Effective Length (mm) *</FormLabel>
                    <FormControl><Input type="number" {...field} className="bg-background/50 font-mono text-sm" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="overallLength" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold text-muted-foreground uppercase">Overall Length (mm)</FormLabel>
                    <FormControl><Input type="number" {...field} className="bg-background/50 font-mono text-sm" /></FormControl>
                  </FormItem>
                )} />
                <div className="flex flex-col gap-1.5 justify-end">
                  <span className="text-xs font-semibold text-muted-foreground uppercase">Cross-Section Area</span>
                  <div className="h-10 flex items-center px-3 rounded-md border border-border/50 bg-muted/50 text-sm font-mono text-foreground">
                    {concreteArea} m²
                  </div>
                </div>
              </div>
            </TabsContent>

            {/* REINFORCEMENT */}
            <TabsContent value="reinforcement" className="p-6 m-0 space-y-8 focus-visible:outline-none">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                 <FormField control={form.control} name="wallType" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold text-muted-foreground uppercase">Cage Arrangement</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl><SelectTrigger className="bg-background/50"><SelectValue /></SelectTrigger></FormControl>
                      <SelectContent>
                        <SelectItem value="single_cage">Single Cage</SelectItem>
                        <SelectItem value="double_cage">Double Cage</SelectItem>
                        <SelectItem value="triple_cage">Triple Cage</SelectItem>
                        <SelectItem value="solid_wall">Solid Wall (No Reinf.)</SelectItem>
                        <SelectItem value="composite">Composite</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormItem>
                )} />
              </div>
              
              {wallType !== "solid_wall" && (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                  <div className="space-y-4 rounded-xl border border-border/60 bg-muted/10 p-5">
                    <h4 className="font-semibold flex items-center text-foreground border-b border-border/50 pb-2">Primary Cage</h4>
                    <div className="grid grid-cols-2 gap-4">
                      <FormField control={form.control} name="c1Cover" render={({ field }) => (
                        <FormItem><FormLabel className="text-[11px] text-muted-foreground uppercase">Cover (mm)</FormLabel><FormControl><Input type="number" {...field} className="h-8 font-mono text-xs" /></FormControl></FormItem>
                      )} />
                      <FormField control={form.control} name="c1CircumDia" render={({ field }) => (
                        <FormItem><FormLabel className="text-[11px] text-muted-foreground uppercase">Circumferential Ø (mm)</FormLabel><FormControl><Input type="number" {...field} className="h-8 font-mono text-xs" /></FormControl></FormItem>
                      )} />
                      <FormField control={form.control} name="c1CircumSpacing" render={({ field }) => (
                        <FormItem><FormLabel className="text-[11px] text-muted-foreground uppercase">Spacing (mm)</FormLabel><FormControl><Input type="number" {...field} className="h-8 font-mono text-xs" /></FormControl></FormItem>
                      )} />
                      <FormField control={form.control} name="c1LongDia" render={({ field }) => (
                        <FormItem><FormLabel className="text-[11px] text-muted-foreground uppercase">Longitudinal Ø (mm)</FormLabel><FormControl><Input type="number" {...field} className="h-8 font-mono text-xs" /></FormControl></FormItem>
                      )} />
                      <FormField control={form.control} name="c1LongQty" render={({ field }) => (
                        <FormItem><FormLabel className="text-[11px] text-muted-foreground uppercase">Longitudinal Qty</FormLabel><FormControl><Input type="number" {...field} className="h-8 font-mono text-xs" /></FormControl></FormItem>
                      )} />
                    </div>
                  </div>

                  {showCage2 && (
                    <div className="space-y-4 rounded-xl border border-border/60 bg-muted/10 p-5">
                      <h4 className="font-semibold flex items-center text-foreground border-b border-border/50 pb-2">Secondary Cage</h4>
                      <div className="grid grid-cols-2 gap-4">
                        <FormField control={form.control} name="c2Cover" render={({ field }) => (
                          <FormItem><FormLabel className="text-[11px] text-muted-foreground uppercase">Cover (mm)</FormLabel><FormControl><Input type="number" {...field} className="h-8 font-mono text-xs" /></FormControl></FormItem>
                        )} />
                        <FormField control={form.control} name="c2CircumDia" render={({ field }) => (
                          <FormItem><FormLabel className="text-[11px] text-muted-foreground uppercase">Circumferential Ø (mm)</FormLabel><FormControl><Input type="number" {...field} className="h-8 font-mono text-xs" /></FormControl></FormItem>
                        )} />
                        <FormField control={form.control} name="c2CircumSpacing" render={({ field }) => (
                          <FormItem><FormLabel className="text-[11px] text-muted-foreground uppercase">Spacing (mm)</FormLabel><FormControl><Input type="number" {...field} className="h-8 font-mono text-xs" /></FormControl></FormItem>
                        )} />
                        <FormField control={form.control} name="c2LongDia" render={({ field }) => (
                          <FormItem><FormLabel className="text-[11px] text-muted-foreground uppercase">Longitudinal Ø (mm)</FormLabel><FormControl><Input type="number" {...field} className="h-8 font-mono text-xs" /></FormControl></FormItem>
                        )} />
                        <FormField control={form.control} name="c2LongQty" render={({ field }) => (
                          <FormItem><FormLabel className="text-[11px] text-muted-foreground uppercase">Longitudinal Qty</FormLabel><FormControl><Input type="number" {...field} className="h-8 font-mono text-xs" /></FormControl></FormItem>
                        )} />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </TabsContent>

            {/* JOINT & LIFTING */}
            <TabsContent value="joint" className="p-6 m-0 space-y-8 focus-visible:outline-none">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                <FormField control={form.control} name="jointType" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold text-muted-foreground uppercase">Joint Type</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl><SelectTrigger className="bg-background/50"><SelectValue /></SelectTrigger></FormControl>
                      <SelectContent>
                        <SelectItem value="spigot_socket">Spigot & Socket</SelectItem>
                        <SelectItem value="tongue_groove">Tongue & Groove</SelectItem>
                        <SelectItem value="flush">Flush / Butt</SelectItem>
                        <SelectItem value="rubber_ring">Rubber Ring Joint</SelectItem>
                        <SelectItem value="custom">Custom Profile</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormItem>
                )} />
                <FormField control={form.control} name="liftPoints" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold text-muted-foreground uppercase">Lifting Points (Qty)</FormLabel>
                    <FormControl><Input type="number" {...field} className="bg-background/50 font-mono text-sm" /></FormControl>
                  </FormItem>
                )} />
                <FormField control={form.control} name="anchorType" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold text-muted-foreground uppercase">Anchor Type</FormLabel>
                    <FormControl><Input {...field} className="bg-background/50" /></FormControl>
                  </FormItem>
                )} />
              </div>
            </TabsContent>
          </Tabs>
        </div>

        {/* Footer actions */}
        <div className="flex justify-between items-center p-6 border-t border-border/50 bg-background/50 shrink-0">
          <Button type="button" variant="outline" onClick={onBack} className="shadow-sm">
            Cancel
          </Button>
          <Button type="submit" disabled={isPending} className="shadow-sm min-w-[140px]">
            {isPending ? pendingLabel : submitLabel}
          </Button>
        </div>
      </form>
    </Form>
  );
}
