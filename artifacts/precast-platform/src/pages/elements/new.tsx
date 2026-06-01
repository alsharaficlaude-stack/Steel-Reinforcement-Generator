import { useState } from "react";
import { useLocation, useParams } from "wouter";
import { useCreateElement, ElementElementType, ElementDimensions, ElementInputElementType } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, Box, Check, ChevronRight } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const ELEMENT_TYPES = [
  { id: 'beam', label: 'Beam', icon: Box },
  { id: 'column', label: 'Column', icon: Box },
  { id: 'slab', label: 'Slab', icon: Box },
  { id: 'hollow_core_slab', label: 'Hollow Core Slab', icon: Box },
  { id: 'double_tee', label: 'Double Tee', icon: Box },
  { id: 'wall_panel', label: 'Wall Panel', icon: Box },
  { id: 'sandwich_panel', label: 'Sandwich Panel', icon: Box },
  { id: 'staircase', label: 'Staircase', icon: Box },
  { id: 'pile', label: 'Pile', icon: Box },
  { id: 'pipe', label: 'Pipe', icon: Box },
  { id: 'jacking_pipe', label: 'Jacking Pipe', icon: Box },
  { id: 'box_culvert', label: 'Box Culvert', icon: Box },
  { id: 'manhole_ring', label: 'Manhole Ring', icon: Box },
  { id: 'manhole_base', label: 'Manhole Base', icon: Box },
  { id: 'u_drain', label: 'U-Drain', icon: Box },
  { id: 'l_wall', label: 'L-Wall', icon: Box },
  { id: 'tunnel_segment', label: 'Tunnel Segment', icon: Box },
  { id: 'custom', label: 'Custom', icon: Box },
] as const;

const geometrySchema = z.object({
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
    wallThickness: z.coerce.number().optional(),
    internalWidth: z.coerce.number().optional(),
    internalHeight: z.coerce.number().optional(),
    topSlabThickness: z.coerce.number().optional(),
    bottomSlabThickness: z.coerce.number().optional(),
  })
});

export default function ElementNew() {
  const params = useParams<{ projectId: string }>();
  const projectId = parseInt(params.projectId || "0", 10);
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  
  const [step, setStep] = useState<1 | 2>(1);
  const [selectedType, setSelectedType] = useState<ElementInputElementType | null>(null);

  const createElement = useCreateElement();

  const form = useForm<z.infer<typeof geometrySchema>>({
    resolver: zodResolver(geometrySchema),
    defaultValues: {
      name: "",
      drawingNumber: "",
      concreteGrade: "C40/50",
      cover: 40,
      dimensions: {}
    }
  });

  const onSubmit = (data: z.infer<typeof geometrySchema>) => {
    if (!selectedType) return;
    
    createElement.mutate({
      projectId,
      data: {
        ...data,
        elementType: selectedType,
      }
    }, {
      onSuccess: (element) => {
        toast({ title: "Element Created", description: "Successfully created element." });
        setLocation(`/elements/${element.id}`);
      },
      onError: () => {
        toast({ title: "Error", description: "Failed to create element", variant: "destructive" });
      }
    });
  };

  const getRelevantFields = (type: string) => {
    switch(type) {
      case 'pipe':
      case 'jacking_pipe':
        return ['internalDiameter', 'externalDiameter', 'wallThickness', 'length'];
      case 'box_culvert':
        return ['internalWidth', 'internalHeight', 'wallThickness', 'topSlabThickness', 'bottomSlabThickness', 'length'];
      case 'beam':
        return ['width', 'height', 'length'];
      case 'wall_panel':
        return ['width', 'height', 'thickness'];
      case 'manhole_ring':
      case 'manhole_base':
        return ['internalDiameter', 'externalDiameter', 'height'];
      default:
        return ['length', 'width', 'height', 'thickness'];
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-center space-x-4 mb-8">
        <Button variant="ghost" size="icon" onClick={() => step === 2 ? setStep(1) : setLocation(`/projects/${projectId}`)}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">New Precast Element</h1>
          <p className="text-muted-foreground mt-1">Configure element properties and geometry.</p>
        </div>
      </div>

      <div className="flex items-center mb-8">
        <div className={cn("flex items-center justify-center w-8 h-8 rounded-full border-2 font-bold text-sm", step >= 1 ? "border-primary bg-primary text-primary-foreground" : "border-muted text-muted-foreground")}>1</div>
        <div className={cn("flex-1 h-1 mx-4", step >= 2 ? "bg-primary" : "bg-muted")}></div>
        <div className={cn("flex items-center justify-center w-8 h-8 rounded-full border-2 font-bold text-sm", step >= 2 ? "border-primary bg-primary text-primary-foreground" : "border-muted text-muted-foreground")}>2</div>
      </div>

      {step === 1 && (
        <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
          <h2 className="text-xl font-semibold">Select Element Type</h2>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {ELEMENT_TYPES.map(type => (
              <Card 
                key={type.id}
                className={cn(
                  "cursor-pointer transition-all hover:border-primary/50",
                  selectedType === type.id ? "border-primary bg-primary/5 shadow-md" : "border-border bg-card"
                )}
                onClick={() => setSelectedType(type.id as ElementInputElementType)}
              >
                <CardContent className="p-4 flex flex-col items-center justify-center text-center space-y-3 h-32 relative">
                  {selectedType === type.id && (
                    <div className="absolute top-2 right-2 text-primary">
                      <Check className="w-4 h-4" />
                    </div>
                  )}
                  <type.icon className={cn("w-8 h-8", selectedType === type.id ? "text-primary" : "text-muted-foreground")} />
                  <span className="text-sm font-medium">{type.label}</span>
                </CardContent>
              </Card>
            ))}
          </div>
          <div className="flex justify-end pt-6 border-t border-border">
            <Button 
              disabled={!selectedType} 
              onClick={() => setStep(2)}
              className="gap-2"
            >
              Continue to Geometry <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}

      {step === 2 && selectedType && (
        <Card className="animate-in fade-in slide-in-from-right-4 duration-300">
          <CardHeader>
            <CardTitle>Element Geometry</CardTitle>
            <CardDescription>Enter parameters for {selectedType.replace(/_/g, ' ')}</CardDescription>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Element Name *</FormLabel>
                        <FormControl><Input {...field} /></FormControl>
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
                        <FormControl><Input {...field} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="concreteGrade"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Concrete Grade</FormLabel>
                        <FormControl><Input {...field} /></FormControl>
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
                        <FormControl><Input type="number" {...field} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                
                <h3 className="text-lg font-medium pt-4 border-t border-border">Dimensions (mm)</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {getRelevantFields(selectedType).map(field => (
                    <FormField
                      key={field}
                      control={form.control}
                      name={`dimensions.${field}` as any}
                      render={({ field: formField }) => (
                        <FormItem>
                          <FormLabel className="capitalize">{field.replace(/([A-Z])/g, ' $1').trim()}</FormLabel>
                          <FormControl><Input type="number" {...formField} value={formField.value || ''} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  ))}
                </div>

                <div className="flex justify-end space-x-4 pt-6 border-t border-border">
                  <Button type="button" variant="outline" onClick={() => setStep(1)}>Back</Button>
                  <Button type="submit" disabled={createElement.isPending}>
                    {createElement.isPending ? "Creating..." : "Create Element"}
                  </Button>
                </div>
              </form>
            </Form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
