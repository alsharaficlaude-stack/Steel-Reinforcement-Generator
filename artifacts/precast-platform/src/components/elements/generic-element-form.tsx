import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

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
      return ["internalWidth", "internalHeight", "wallThickness", "topSlabThickness", "bottomSlabThickness", "length", "openingCount", "openingDiameter", "openingElevation"];
    case "rectangular_utility_chamber":
      return ["internalWidth", "internalHeight", "wallThickness", "baseThickness", "length", "openingCount", "openingDiameter", "openingElevation"];
    case "pipe_headwall":
      return ["width", "height", "wallThickness", "baseThickness", "length", "openingCount", "openingDiameter", "openingElevation"];
    case "beam":
      return ["width", "height", "length"];
    case "wall_panel":
    case "sandwich_panel":
      return ["width", "height", "thickness"];
    case "manhole_ring":
    case "cone_section":
      return ["internalDiameter", "externalDiameter", "topDiameter", "height", "openingCount", "openingDiameter", "openingElevation"];
    case "manhole_base":
    case "catch_pit":
    case "chamber":
      return ["internalDiameter", "externalDiameter", "height", "baseThickness", "openingCount", "openingDiameter", "openingElevation"];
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

/** Optional reinforcement-rule overrides shown for chamber-type elements. Blank = auto per BS8666. */
export function getReinforcementFields(type: string): string[] {
  if (CIRCULAR_CHAMBERS.includes(type)) {
    const fields = ["verticalBarDia", "verticalBarSpacing", "ringBarDia", "ringSpacing"];
    if (BASE_CHAMBERS.includes(type)) fields.push("baseTopMeshDia", "baseBottomMeshDia", "shearNibWidth", "shearNibHeight", "nibBarDia");
    return fields;
  }
  if (BOX_CHAMBERS.includes(type)) {
    return ["verticalBarDia", "verticalBarSpacing", "ringBarDia", "ringSpacing", "baseTopMeshDia", "baseBottomMeshDia", "shearNibWidth", "shearNibHeight", "nibBarDia"];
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

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Element Name *</FormLabel>
                <FormControl>
                  <Input {...field} />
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
                <FormLabel>Drawing Number</FormLabel>
                <FormControl>
                  <Input {...field} value={field.value ?? ""} />
                </FormControl>
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="concreteGrade"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Concrete Grade</FormLabel>
                <FormControl>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <SelectTrigger>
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
                <FormLabel>Cover (mm)</FormLabel>
                <FormControl>
                  <Input type="number" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <h3 className="text-sm font-medium pt-4 border-t border-border text-muted-foreground uppercase tracking-wide">
          Dimensions (mm)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {getRelevantFields(elementType).map((key) => (
            <FormField
              key={key}
              control={form.control}
              name={`dimensions.${key}` as `dimensions.length`}
              render={({ field: f }) => (
                <FormItem>
                  <FormLabel>{fieldLabel(key)}</FormLabel>
                  <FormControl>
                    <Input type="number" {...f} value={f.value ?? ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          ))}
        </div>

        {getReinforcementFields(elementType).length > 0 && (
          <>
            <h3 className="text-sm font-medium pt-4 border-t border-border text-muted-foreground uppercase tracking-wide">
              Reinforcement Rules (optional — blank = auto per BS8666)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <FormField
                control={form.control}
                name="dimensions.steelGrade"
                render={({ field: f }) => (
                  <FormItem>
                    <FormLabel>Steel Grade</FormLabel>
                    <FormControl>
                      <Select onValueChange={f.onChange} value={f.value ?? STEEL_GRADES[1]}>
                        <SelectTrigger>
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
                      <FormLabel>{fieldLabel(key)}</FormLabel>
                      <FormControl>
                        <Input type="number" {...f} value={f.value ?? ""} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ))}
            </div>
          </>
        )}

        <div className="flex justify-between pt-6 border-t border-border">
          <Button type="button" variant="outline" onClick={onBack}>
            Back
          </Button>
          <Button type="submit" disabled={isPending}>
            {isPending ? pendingLabel : submitLabel}
          </Button>
        </div>
      </form>
    </Form>
  );
}
