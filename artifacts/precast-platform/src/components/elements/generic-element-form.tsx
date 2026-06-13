import { useEffect } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Layers, Cuboid, Settings2, ShieldCheck, Ruler } from "lucide-react";

export const geometrySchema = z.object({
  name: z.string().min(1, "Name is required"),
  drawingNumber: z.string().optional(),
  concreteGrade: z.string().min(1, "Grade is required"),
  cover: z.coerce.number().min(0, "Cover must be positive"),
  dimensions: z.object({
    length: z.coerce.number().optional(),
    width: z.coerce.number().optional(),
    height: z.coerce.number().optional(),
    thickness: z.coerce.number().optional(),
    internalDiameter: z.coerce.number().optional(),
    externalDiameter: z.coerce.number().optional(),
    topDiameter: z.coerce.number().optional(),
    wallThickness: z.coerce.number().optional(),
    baseThickness: z.coerce.number().optional(),
    internalWidth: z.coerce.number().optional(),
    internalHeight: z.coerce.number().optional(),
    topSlabThickness: z.coerce.number().optional(),
    bottomSlabThickness: z.coerce.number().optional(),
    openingCount: z.coerce.number().int("Whole number").min(0, "Cannot be negative").optional(),
    openingDiameter: z.coerce.number().min(0, "Cannot be negative").optional(),
    openingElevation: z.coerce.number().min(0, "Cannot be negative").optional(),
    openings: z
      .array(
        z.object({
          diameter: z.coerce.number().min(0, "Cannot be negative").optional(),
          elevation: z.coerce.number().min(0, "Cannot be negative").optional(),
          angle: z.preprocess(
            (v) => (v === "" || v === null ? undefined : v),
            z.coerce.number().min(0, "Cannot be negative").max(360, "0–360°").optional(),
          ),
          nibWidth: z.coerce.number().min(0, "Cannot be negative").optional(),
          nibHeight: z.coerce.number().min(0, "Cannot be negative").optional(),
        }),
      )
      .optional(),
    shearNibWidth: z.coerce.number().min(0, "Cannot be negative").optional(),
    shearNibHeight: z.coerce.number().min(0, "Cannot be negative").optional(),
    verticalBarDia: z.coerce.number().min(0).optional(),
    verticalBarSpacing: z.coerce.number().min(0).optional(),
    ringBarDia: z.coerce.number().min(0).optional(),
    ringSpacing: z.coerce.number().min(0).optional(),
    baseTopMeshDia: z.coerce.number().min(0).optional(),
    baseBottomMeshDia: z.coerce.number().min(0).optional(),
    nibBarDia: z.coerce.number().min(0).optional(),
    steelGrade: z.string().optional(),
  }),
});

export type GeometryValues = z.infer<typeof geometrySchema>;

export const CONCRETE_GRADES = ["C25/30", "C30/37", "C32/40", "C35/45", "C40/50", "C45/55", "C50/60"];
export const STEEL_GRADES = ["B500A", "B500B", "B500C", "Grade 250 (mild)"];

const FIELD_LABEL: Record<string, string> = {
  internalDiameter: "Internal Diameter",
  externalDiameter: "External Diameter",
  topDiameter: "Top External Diameter",
  wallThickness: "Wall Thickness",
  baseThickness: "Base Slab Thickness",
  internalWidth: "Internal Width",
  internalHeight: "Internal Height",
  topSlabThickness: "Top Slab Thickness",
  bottomSlabThickness: "Bottom Slab Thickness",
  openingCount: "Pipe Openings (qty)",
  openingDiameter: "Pipe Opening Ø",
  openingElevation: "Opening Elevation",
  shearNibWidth: "Shear Nib Width",
  shearNibHeight: "Shear Nib Height",
  verticalBarDia: "Vertical Bar Ø",
  verticalBarSpacing: "Vertical Bar Spacing",
  ringBarDia: "Ring Bar Ø",
  ringSpacing: "Ring Spacing",
  baseTopMeshDia: "Base Top Mesh Ø",
  baseBottomMeshDia: "Base Bottom Mesh Ø",
  nibBarDia: "Nib Bar Ø",
};

export function fieldLabel(key: string) {
  return (
    FIELD_LABEL[key] ??
    key
      .replace(/([A-Z])/g, " $1")
      .trim()
      .replace(/^./, (c) => c.toUpperCase())
  );
}

export function getRelevantFields(type: string): string[] {
  switch (type) {
    case "box_culvert":
      return ["internalWidth", "internalHeight", "wallThickness", "topSlabThickness", "bottomSlabThickness", "length", "openingCount"];
    case "rectangular_utility_chamber":
      return ["internalWidth", "internalHeight", "wallThickness", "baseThickness", "length", "openingCount"];
    case "pipe_headwall":
      return ["width", "height", "wallThickness", "baseThickness", "length", "openingCount"];
    case "beam":
      return ["width", "height", "length"];
    case "wall_panel":
    case "sandwich_panel":
      return ["width", "height", "thickness"];
    case "manhole_ring":
    case "cone_section":
      return ["internalDiameter", "externalDiameter", "topDiameter", "height", "openingCount"];
    case "manhole_base":
    case "catch_pit":
    case "chamber":
      return ["internalDiameter", "externalDiameter", "height", "baseThickness", "openingCount"];
    case "pile":
      return ["externalDiameter", "length"];
    case "tunnel_segment":
      return ["width", "thickness", "length"];
    case "u_drain":
      return ["internalWidth", "internalHeight", "wallThickness", "length"];
    case "l_wall":
      return ["width", "height", "length"];
    case "slab":
    case "hollow_core_slab":
    case "double_tee":
      return ["width", "height", "thickness", "length"];
    case "staircase":
      return ["width", "thickness", "length"];
    default:
      return ["length", "width", "height", "thickness"];
  }
}

const CIRCULAR_CHAMBERS = ["manhole_ring", "manhole_base", "cone_section", "catch_pit", "chamber"];
const BASE_CHAMBERS = ["manhole_base", "catch_pit", "chamber"];
const BOX_CHAMBERS = ["box_culvert", "rectangular_utility_chamber", "pipe_headwall"];
/** Element types where each pipe opening can carry its own shear-nib block. */
const NIB_TYPES = [...BASE_CHAMBERS, ...BOX_CHAMBERS];

/** Optional reinforcement-rule overrides shown for chamber-type elements. Blank = auto per BS8666. */
export function getReinforcementFields(type: string): string[] {
  if (CIRCULAR_CHAMBERS.includes(type)) {
    const fields = ["verticalBarDia", "verticalBarSpacing", "ringBarDia", "ringSpacing"];
    if (BASE_CHAMBERS.includes(type)) fields.push("baseTopMeshDia", "baseBottomMeshDia", "nibBarDia");
    return fields;
  }
  if (BOX_CHAMBERS.includes(type)) {
    return ["verticalBarDia", "verticalBarSpacing", "ringBarDia", "ringSpacing", "baseTopMeshDia", "baseBottomMeshDia", "nibBarDia"];
  }
  return [];
}

export interface GenericElementFormProps {
  elementType: string;
  /** Desired prefill values. When this changes and the form is untouched, the form resets to it. */
  values: GeometryValues;
  onSubmit: (data: GeometryValues) => void;
  isPending: boolean;
  onBack: () => void;
  submitLabel?: string;
  pendingLabel?: string;
}

export default function GenericElementForm({
  elementType,
  values,
  onSubmit,
  isPending,
  onBack,
  submitLabel = "Create Element",
  pendingLabel = "Creating…",
}: GenericElementFormProps) {
  const form = useForm<GeometryValues>({
    resolver: zodResolver(geometrySchema),
    defaultValues: values,
  });

  // Re-sync when prefill values arrive (settings load / element load), but never clobber user edits.
  useEffect(() => {
    if (form.formState.isDirty) return;
    form.reset(values);
  }, [values, form]);

  const supportsOpenings = getRelevantFields(elementType).includes("openingCount");
  const supportsNib = NIB_TYPES.includes(elementType);
  const openingFields = useFieldArray({ control: form.control, name: "dimensions.openings" });
  const openingCount = form.watch("dimensions.openingCount");

  // Keep the per-opening rows in step with the requested opening count.
  useEffect(() => {
    if (!supportsOpenings) return;
    const target = Math.max(0, Math.min(20, Math.floor(Number(openingCount) || 0)));
    const current = openingFields.fields.length;
    if (target === current) return;
    if (target > current) {
      const legacyDia = form.getValues("dimensions.openingDiameter");
      const legacyElev = form.getValues("dimensions.openingElevation");
      const legacyNibW = form.getValues("dimensions.shearNibWidth");
      const legacyNibH = form.getValues("dimensions.shearNibHeight");
      const lastDia = current > 0 ? form.getValues(`dimensions.openings.${current - 1}.diameter`) : legacyDia;
      const lastElev = current > 0 ? form.getValues(`dimensions.openings.${current - 1}.elevation`) : legacyElev;
      const lastNibW = current > 0 ? form.getValues(`dimensions.openings.${current - 1}.nibWidth`) : legacyNibW;
      const lastNibH = current > 0 ? form.getValues(`dimensions.openings.${current - 1}.nibHeight`) : legacyNibH;
      const lastAngle = current > 0 ? form.getValues(`dimensions.openings.${current - 1}.angle`) : undefined;
      for (let i = current; i < target; i++) {
        openingFields.append({
          diameter: lastDia ?? undefined,
          elevation: lastElev ?? undefined,
          angle: lastAngle ?? undefined,
          nibWidth: lastNibW ?? undefined,
          nibHeight: lastNibH ?? undefined,
        });
      }
    } else {
      for (let i = current; i > target; i--) openingFields.remove(i - 1);
    }
  }, [openingCount, supportsOpenings, openingFields, form]);

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
        
        {/* Basic Information */}
        <div className="space-y-4">
          <h3 className="text-sm font-semibold flex items-center gap-2 text-foreground border-b border-border/50 pb-2">
            <Settings2 className="w-4 h-4 text-primary" /> Basic Information
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem className="lg:col-span-2">
                  <FormLabel className="text-xs font-semibold text-muted-foreground uppercase">Element Name *</FormLabel>
                  <FormControl>
                    <Input {...field} className="bg-background/50 focus-visible:ring-primary/50" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="drawingNumber"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-semibold text-muted-foreground uppercase">Drawing No.</FormLabel>
                  <FormControl>
                    <Input {...field} value={field.value ?? ""} className="bg-background/50 font-mono text-sm focus-visible:ring-primary/50" />
                  </FormControl>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="concreteGrade"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-semibold text-muted-foreground uppercase">Concrete Grade</FormLabel>
                  <FormControl>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <SelectTrigger className="bg-background/50 font-mono text-sm focus-visible:ring-primary/50">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CONCRETE_GRADES.map((g) => (
                          <SelectItem key={g} value={g}>
                            {g}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="cover"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-semibold text-muted-foreground uppercase">Cover (mm)</FormLabel>
                  <FormControl>
                    <Input type="number" {...field} className="bg-background/50 font-mono text-sm focus-visible:ring-primary/50" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </div>

        {/* Geometry */}
        <div className="space-y-4">
          <h3 className="text-sm font-semibold flex items-center gap-2 text-foreground border-b border-border/50 pb-2">
            <Cuboid className="w-4 h-4 text-primary" /> Dimensions (mm)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
            {getRelevantFields(elementType).map((key) => (
              <FormField
                key={key}
                control={form.control}
                name={`dimensions.${key}` as `dimensions.length`}
                render={({ field: f }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold text-muted-foreground uppercase">{fieldLabel(key)}</FormLabel>
                    <FormControl>
                      <Input type="number" {...f} value={f.value ?? ""} className="bg-background/50 font-mono text-sm focus-visible:ring-primary/50" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            ))}
          </div>
        </div>

        {/* Openings */}
        {supportsOpenings && openingFields.fields.length > 0 && (
          <div className="space-y-4">
            <h3 className="text-sm font-semibold flex items-center gap-2 text-foreground border-b border-border/50 pb-2">
              <Layers className="w-4 h-4 text-primary" /> Pipe Openings Configuration
            </h3>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {openingFields.fields.map((row, i) => (
                <div key={row.id} className="relative grid grid-cols-2 sm:grid-cols-3 gap-4 rounded-xl border border-border/60 bg-muted/10 p-5 pt-7">
                  <div className="absolute top-0 left-0 bg-border/60 text-muted-foreground text-[10px] font-bold px-2 py-0.5 rounded-br-lg rounded-tl-xl uppercase tracking-wider">
                    Opening {i + 1}
                  </div>
                  <FormField
                    control={form.control}
                    name={`dimensions.openings.${i}.diameter`}
                    render={({ field: f }) => (
                      <FormItem>
                        <FormLabel className="text-[11px] text-muted-foreground uppercase">Diameter (mm)</FormLabel>
                        <FormControl>
                          <Input type="number" {...f} value={f.value ?? ""} className="h-8 font-mono text-xs" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name={`dimensions.openings.${i}.elevation`}
                    render={({ field: f }) => (
                      <FormItem>
                        <FormLabel className="text-[11px] text-muted-foreground uppercase">Elevation (mm)</FormLabel>
                        <FormControl>
                          <Input type="number" {...f} value={f.value ?? ""} className="h-8 font-mono text-xs" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name={`dimensions.openings.${i}.angle`}
                    render={({ field: f }) => (
                      <FormItem>
                        <FormLabel className="text-[11px] text-muted-foreground uppercase">Plan Angle (°)</FormLabel>
                        <FormControl>
                          <Input type="number" {...f} value={f.value ?? ""} placeholder="Auto" className="h-8 font-mono text-xs" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  {supportsNib && (
                    <>
                      <FormField
                        control={form.control}
                        name={`dimensions.openings.${i}.nibWidth`}
                        render={({ field: f }) => (
                          <FormItem>
                            <FormLabel className="text-[11px] text-muted-foreground uppercase">Nib Width</FormLabel>
                            <FormControl>
                              <Input type="number" {...f} value={f.value ?? ""} placeholder="0" className="h-8 font-mono text-xs" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name={`dimensions.openings.${i}.nibHeight`}
                        render={({ field: f }) => (
                          <FormItem>
                            <FormLabel className="text-[11px] text-muted-foreground uppercase">Nib Height</FormLabel>
                            <FormControl>
                              <Input type="number" {...f} value={f.value ?? ""} placeholder="0" className="h-8 font-mono text-xs" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Reinforcement Overrides */}
        {getReinforcementFields(elementType).length > 0 && (
          <div className="space-y-4">
            <h3 className="text-sm font-semibold flex items-center gap-2 text-foreground border-b border-border/50 pb-2">
              <ShieldCheck className="w-4 h-4 text-primary" /> Reinforcement Overrides
              <span className="text-xs font-normal text-muted-foreground ml-2">(Optional — blank defaults to BS8666)</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
              <FormField
                control={form.control}
                name="dimensions.steelGrade"
                render={({ field: f }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold text-muted-foreground uppercase">Steel Grade</FormLabel>
                    <FormControl>
                      <Select onValueChange={f.onChange} value={f.value ?? STEEL_GRADES[1]}>
                        <SelectTrigger className="bg-background/50 font-mono text-sm focus-visible:ring-primary/50">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {STEEL_GRADES.map((g) => (
                            <SelectItem key={g} value={g}>
                              {g}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {getReinforcementFields(elementType).map((key) => (
                <FormField
                  key={key}
                  control={form.control}
                  name={`dimensions.${key}` as `dimensions.length`}
                  render={({ field: f }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold text-muted-foreground uppercase">{fieldLabel(key)}</FormLabel>
                      <FormControl>
                        <Input type="number" {...f} value={f.value ?? ""} className="bg-background/50 font-mono text-sm focus-visible:ring-primary/50" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-between pt-6 border-t border-border/50 mt-8">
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
