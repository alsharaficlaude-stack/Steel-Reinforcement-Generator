import { Element, useGetLiftingDesign, useSaveLiftingDesign, getGetLiftingDesignQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { CheckCircle2, XCircle, Anchor } from "lucide-react";
import { useEffect } from "react";

interface Props {
  element: Element;
}

const liftingSchema = z.object({
  liftingMethod: z.enum(['vertical', 'tilting', 'horizontal', 'inclined']),
  numberOfLiftPoints: z.coerce.number().min(1).max(8),
  anchorType: z.string().min(1),
  slingAngle: z.coerce.number().min(0).max(90),
  safetyFactor: z.coerce.number().min(1),
});

export default function ElementLifting({ element }: Props) {
  const { data: design, isLoading } = useGetLiftingDesign(element.id, {
    query: { enabled: !!element.id, queryKey: getGetLiftingDesignQueryKey(element.id) }
  });
  
  const saveDesign = useSaveLiftingDesign();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const form = useForm<z.infer<typeof liftingSchema>>({
    resolver: zodResolver(liftingSchema),
    defaultValues: {
      liftingMethod: "vertical",
      numberOfLiftPoints: 4,
      anchorType: "Spherical Head",
      slingAngle: 60,
      safetyFactor: 3,
    }
  });

  useEffect(() => {
    if (design) {
      form.reset({
        liftingMethod: design.liftingMethod,
        numberOfLiftPoints: design.numberOfLiftPoints,
        anchorType: design.anchorType,
        slingAngle: design.slingAngle,
        safetyFactor: design.safetyFactor,
      });
    }
  }, [design, form]);

  const onSubmit = (data: z.infer<typeof liftingSchema>) => {
    saveDesign.mutate({
      data: {
        ...data,
        elementId: element.id
      } as any
    }, {
      onSuccess: () => {
        toast({ title: "Success", description: "Lifting design saved and calculated." });
        queryClient.invalidateQueries({ queryKey: getGetLiftingDesignQueryKey(element.id) });
      },
      onError: () => toast({ title: "Error", description: "Calculation failed", variant: "destructive" })
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 h-full">
      <Card className="bg-card border-border overflow-y-auto">
        <CardHeader>
          <CardTitle>Lifting Parameters</CardTitle>
          <CardDescription>Configure lift method and anchors to calculate loads.</CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <FormField control={form.control} name="liftingMethod" render={({field}) => (
                <FormItem>
                  <FormLabel>Lifting Method</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl><SelectTrigger><SelectValue/></SelectTrigger></FormControl>
                    <SelectContent>
                      <SelectItem value="vertical">Vertical</SelectItem>
                      <SelectItem value="tilting">Tilting</SelectItem>
                      <SelectItem value="horizontal">Horizontal</SelectItem>
                    </SelectContent>
                  </Select>
                </FormItem>
              )} />
              
              <div className="grid grid-cols-2 gap-4">
                <FormField control={form.control} name="numberOfLiftPoints" render={({field}) => (
                  <FormItem><FormLabel>Lift Points</FormLabel><FormControl><Input type="number" {...field}/></FormControl></FormItem>
                )} />
                <FormField control={form.control} name="slingAngle" render={({field}) => (
                  <FormItem><FormLabel>Sling Angle (°)</FormLabel><FormControl><Input type="number" {...field}/></FormControl></FormItem>
                )} />
                <FormField control={form.control} name="anchorType" render={({field}) => (
                  <FormItem className="col-span-2"><FormLabel>Anchor Type</FormLabel><FormControl><Input {...field}/></FormControl></FormItem>
                )} />
                <FormField control={form.control} name="safetyFactor" render={({field}) => (
                  <FormItem><FormLabel>Safety Factor (FoS)</FormLabel><FormControl><Input type="number" step="0.1" {...field}/></FormControl></FormItem>
                )} />
              </div>
              
              <Button type="submit" className="w-full" disabled={saveDesign.isPending}>
                {saveDesign.isPending ? "Calculating..." : "Calculate Loads"}
              </Button>
            </form>
          </Form>
        </CardContent>
      </Card>

      <Card className="bg-card border-border bg-slate-900/40">
        <CardHeader>
          <CardTitle>Calculation Results</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-4"><Skeleton className="h-12 w-full"/><Skeleton className="h-32 w-full"/></div>
          ) : design ? (
            <div className="space-y-6">
              <div className={`p-4 border rounded-lg flex items-center gap-4 ${design.safetyCheck ? 'bg-emerald-950/30 border-emerald-900/50 text-emerald-500' : 'bg-red-950/30 border-red-900/50 text-red-500'}`}>
                {design.safetyCheck ? <CheckCircle2 className="w-8 h-8" /> : <XCircle className="w-8 h-8" />}
                <div>
                  <h3 className="font-bold text-lg">{design.safetyCheck ? 'Design Passed' : 'Design Failed'}</h3>
                  <p className="text-sm opacity-80">Anchor capacity is {design.safetyCheck ? 'sufficient' : 'insufficient'} for max calculated load.</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 bg-background border border-border rounded-lg">
                  <p className="text-xs text-muted-foreground font-medium mb-1">Total Weight</p>
                  <p className="text-2xl font-mono">{design.totalWeight.toFixed(1)} <span className="text-sm">kg</span></p>
                </div>
                <div className="p-4 bg-background border border-border rounded-lg">
                  <p className="text-xs text-muted-foreground font-medium mb-1">Dynamic Factor</p>
                  <p className="text-2xl font-mono">{design.dynamicFactor.toFixed(2)}</p>
                </div>
                <div className="p-4 bg-background border border-border rounded-lg">
                  <p className="text-xs text-muted-foreground font-medium mb-1">Max Sling Force</p>
                  <p className="text-2xl font-mono text-amber-500">{design.slingForce.toFixed(1)} <span className="text-sm">kN</span></p>
                </div>
                <div className="p-4 bg-background border border-border rounded-lg">
                  <p className="text-xs text-muted-foreground font-medium mb-1">Anchor Capacity</p>
                  <p className="text-2xl font-mono text-primary">{design.anchorCapacity.toFixed(1)} <span className="text-sm">kN</span></p>
                </div>
              </div>

              <div className="p-6 border border-border rounded-lg bg-background flex flex-col items-center justify-center text-center">
                <Anchor className="w-12 h-12 text-muted-foreground mb-4 opacity-50" />
                <p className="text-sm font-medium">Load per Anchor: <span className="text-primary font-bold">{design.loadPerAnchor.toFixed(1)} kN</span></p>
                <p className="text-xs text-muted-foreground mt-2">Assuming uniform distribution across {design.numberOfLiftPoints} points at {design.slingAngle}° sling angle.</p>
              </div>
            </div>
          ) : (
            <div className="text-center py-12 text-muted-foreground">
              Run calculation to see results.
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
