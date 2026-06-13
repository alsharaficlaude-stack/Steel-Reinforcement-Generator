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
import { CheckCircle2, XCircle, Anchor, Calculator, ArrowUpRight } from "lucide-react";
import { useEffect } from "react";
import { motion } from "framer-motion";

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
      elementId: element.id,
      data: data as any
    }, {
      onSuccess: () => {
        toast({ title: "Success", description: "Lifting design saved and calculated." });
        queryClient.invalidateQueries({ queryKey: getGetLiftingDesignQueryKey(element.id) });
      },
      onError: () => toast({ title: "Error", description: "Calculation failed", variant: "destructive" })
    });
  };

  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.1 }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 15 },
    show: { opacity: 1, y: 0, transition: { type: "spring" as const, stiffness: 300, damping: 24 } }
  };

  return (
    <motion.div 
      className="grid grid-cols-1 xl:grid-cols-2 gap-6 h-full pb-8"
      variants={containerVariants}
      initial="hidden"
      animate="show"
    >
      <motion.div variants={itemVariants} className="h-full">
        <Card className="bg-card/40 backdrop-blur-sm border-border/50 shadow-sm h-full flex flex-col">
          <CardHeader className="border-b border-border/30 bg-muted/10">
            <CardTitle className="flex items-center text-lg"><Anchor className="w-5 h-5 mr-2 text-primary" /> Lifting Parameters</CardTitle>
            <CardDescription>Configure lift method and anchors to calculate loads.</CardDescription>
          </CardHeader>
          <CardContent className="flex-1 overflow-y-auto p-6">
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <FormField control={form.control} name="liftingMethod" render={({field}) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold text-muted-foreground uppercase">Lifting Method</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl><SelectTrigger className="bg-background/50"><SelectValue/></SelectTrigger></FormControl>
                      <SelectContent>
                        <SelectItem value="vertical">Vertical</SelectItem>
                        <SelectItem value="tilting">Tilting</SelectItem>
                        <SelectItem value="horizontal">Horizontal</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormItem>
                )} />
                
                <div className="grid grid-cols-2 gap-5">
                  <FormField control={form.control} name="numberOfLiftPoints" render={({field}) => (
                    <FormItem><FormLabel className="text-xs font-semibold text-muted-foreground uppercase">Lift Points</FormLabel><FormControl><Input type="number" {...field} className="font-mono text-sm bg-background/50"/></FormControl></FormItem>
                  )} />
                  <FormField control={form.control} name="slingAngle" render={({field}) => (
                    <FormItem><FormLabel className="text-xs font-semibold text-muted-foreground uppercase">Sling Angle (°)</FormLabel><FormControl><Input type="number" {...field} className="font-mono text-sm bg-background/50"/></FormControl></FormItem>
                  )} />
                  <FormField control={form.control} name="anchorType" render={({field}) => (
                    <FormItem className="col-span-2"><FormLabel className="text-xs font-semibold text-muted-foreground uppercase">Anchor Type</FormLabel><FormControl><Input {...field} className="bg-background/50"/></FormControl></FormItem>
                  )} />
                  <FormField control={form.control} name="safetyFactor" render={({field}) => (
                    <FormItem className="col-span-2"><FormLabel className="text-xs font-semibold text-muted-foreground uppercase">Safety Factor (FoS)</FormLabel><FormControl><Input type="number" step="0.1" {...field} className="font-mono text-sm bg-background/50"/></FormControl></FormItem>
                  )} />
                </div>
                
                <Button type="submit" className="w-full shadow-sm mt-4" disabled={saveDesign.isPending}>
                  {saveDesign.isPending ? "Calculating..." : <><Calculator className="w-4 h-4 mr-2" /> Calculate Loads</>}
                </Button>
              </form>
            </Form>
          </CardContent>
        </Card>
      </motion.div>

      <motion.div variants={itemVariants} className="h-full">
        <Card className="bg-card border-border/50 shadow-sm h-full flex flex-col relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent pointer-events-none" />
          <CardHeader className="border-b border-border/30 z-10 relative">
            <CardTitle className="text-lg">Calculation Results</CardTitle>
          </CardHeader>
          <CardContent className="flex-1 p-6 z-10 relative flex flex-col">
            {isLoading ? (
              <div className="space-y-4 w-full">
                <Skeleton className="h-20 w-full rounded-xl"/>
                <div className="grid grid-cols-2 gap-4">
                  <Skeleton className="h-24 w-full rounded-xl"/>
                  <Skeleton className="h-24 w-full rounded-xl"/>
                  <Skeleton className="h-24 w-full rounded-xl"/>
                  <Skeleton className="h-24 w-full rounded-xl"/>
                </div>
              </div>
            ) : design ? (
              <div className="space-y-6 flex-1 flex flex-col">
                <div className={`p-5 border rounded-xl flex items-center gap-4 transition-colors ${design.safetyCheck ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400' : 'bg-destructive/10 border-destructive/30 text-destructive'}`}>
                  {design.safetyCheck ? <CheckCircle2 className="w-8 h-8 shrink-0" /> : <XCircle className="w-8 h-8 shrink-0" />}
                  <div>
                    <h3 className="font-bold text-lg leading-none mb-1">{design.safetyCheck ? 'Design Passed' : 'Design Failed'}</h3>
                    <p className="text-sm opacity-90 leading-tight">Anchor capacity is {design.safetyCheck ? 'sufficient' : 'insufficient'} for max calculated load.</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="p-4 bg-background/60 backdrop-blur-sm border border-border/50 rounded-xl shadow-sm">
                    <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">Total Weight</p>
                    <p className="text-3xl font-semibold tracking-tight">{design.totalWeight.toFixed(1)} <span className="text-sm font-medium text-muted-foreground">kg</span></p>
                  </div>
                  <div className="p-4 bg-background/60 backdrop-blur-sm border border-border/50 rounded-xl shadow-sm">
                    <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">Dynamic Factor</p>
                    <p className="text-3xl font-semibold tracking-tight">{design.dynamicFactor.toFixed(2)}</p>
                  </div>
                  <div className="p-4 bg-background/60 backdrop-blur-sm border border-border/50 rounded-xl shadow-sm group">
                    <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">Max Sling Force</p>
                    <p className="text-3xl font-semibold tracking-tight text-amber-500 flex items-center">
                      {design.slingForce.toFixed(1)} <span className="text-sm font-medium ml-1">kN</span>
                      <ArrowUpRight className="w-4 h-4 ml-auto opacity-0 group-hover:opacity-100 transition-opacity" />
                    </p>
                  </div>
                  <div className="p-4 bg-background/60 backdrop-blur-sm border border-border/50 rounded-xl shadow-sm group">
                    <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">Anchor Capacity</p>
                    <p className="text-3xl font-semibold tracking-tight text-primary flex items-center">
                      {design.anchorCapacity.toFixed(1)} <span className="text-sm font-medium ml-1">kN</span>
                      <ArrowUpRight className="w-4 h-4 ml-auto opacity-0 group-hover:opacity-100 transition-opacity" />
                    </p>
                  </div>
                </div>

                <div className="mt-auto pt-6">
                  <div className="p-6 border border-border/60 rounded-xl bg-background/80 backdrop-blur-md shadow-sm flex flex-col items-center justify-center text-center relative overflow-hidden">
                    <div className="absolute top-0 right-0 p-4 opacity-10">
                      <Anchor className="w-24 h-24 text-primary" />
                    </div>
                    <div className="relative z-10">
                      <p className="text-sm font-medium text-muted-foreground mb-2">Calculated Load per Anchor</p>
                      <p className="text-4xl font-bold tracking-tight text-foreground">{design.loadPerAnchor.toFixed(1)} <span className="text-lg text-muted-foreground font-medium">kN</span></p>
                      <p className="text-xs text-muted-foreground mt-3 bg-muted/50 px-3 py-1.5 rounded-full inline-block border border-border/50">
                        Uniform distribution across {design.numberOfLiftPoints} points @ {design.slingAngle}°
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-12 text-muted-foreground">
                <Calculator className="w-12 h-12 mb-4 opacity-20" />
                <p>Run calculation to see rigorous structural results.</p>
              </div>
            )}
          </CardContent>
        </Card>
      </motion.div>
    </motion.div>
  );
}
