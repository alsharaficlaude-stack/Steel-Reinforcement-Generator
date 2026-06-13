import { useCreateTransportPlan } from "@workspace/api-client-react";
import { useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Truck, Check } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Link } from "wouter";
import { motion } from "framer-motion";
import { useState } from "react";

const PRESETS = [
  { label: "Standard Flatbed", length: 12.3, width: 2.4, deck: 1.1, payload: 28, axles: 3, maxH: 4.5, maxW: 2.55 },
  { label: "Extendable Low-Loader", length: 18.0, width: 2.5, deck: 0.85, payload: 45, axles: 4, maxH: 4.5, maxW: 2.55 },
  { label: "Step-Frame Low-Loader", length: 13.6, width: 2.5, deck: 0.7, payload: 32, axles: 3, maxH: 4.8, maxW: 2.55 },
  { label: "Semi-Trailer (B-Double)", length: 14.6, width: 2.5, deck: 1.2, payload: 22, axles: 3, maxH: 4.3, maxW: 2.55 },
];

const schema = z.object({
  name: z.string().min(1, "Plan name is required"),
  trailerName: z.string().optional(),
  trailerLength: z.coerce.number().min(3).max(30),
  trailerWidth: z.coerce.number().min(1).max(5),
  deckHeight: z.coerce.number().min(0.3).max(2),
  maxPayload: z.coerce.number().min(1).max(200),
  numAxles: z.coerce.number().int().min(1).max(8),
  frontOverhang: z.coerce.number().min(0).max(5).optional(),
  rearOverhang: z.coerce.number().min(0).max(5).optional(),
  maxTransportHeight: z.coerce.number().min(2).max(6).optional(),
  maxTransportWidth: z.coerce.number().min(2).max(6).optional(),
  notes: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

export default function NewTransportPlan() {
  const createPlan = useCreateTransportPlan();
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const [activePreset, setActivePreset] = useState<string | null>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: "",
      trailerName: "",
      trailerLength: 12.3,
      trailerWidth: 2.4,
      deckHeight: 1.1,
      maxPayload: 28,
      numAxles: 3,
      frontOverhang: 1.0,
      rearOverhang: 1.5,
      maxTransportHeight: 4.5,
      maxTransportWidth: 2.55,
      notes: "",
    },
  });

  const applyPreset = (p: typeof PRESETS[0]) => {
    setActivePreset(p.label);
    form.setValue("trailerLength", p.length);
    form.setValue("trailerWidth", p.width);
    form.setValue("deckHeight", p.deck);
    form.setValue("maxPayload", p.payload);
    form.setValue("numAxles", p.axles);
    form.setValue("maxTransportHeight", p.maxH);
    form.setValue("maxTransportWidth", p.maxW);
    form.setValue("trailerName", p.label);
  };

  const onSubmit = (values: FormValues) => {
    createPlan.mutate({
      data: {
        name: values.name,
        trailerConfig: {
          trailerLength: values.trailerLength,
          trailerWidth: values.trailerWidth,
          deckHeight: values.deckHeight,
          maxPayload: values.maxPayload,
          numAxles: values.numAxles,
          trailerName: values.trailerName || undefined,
          frontOverhang: values.frontOverhang,
          rearOverhang: values.rearOverhang,
          maxTransportHeight: values.maxTransportHeight,
          maxTransportWidth: values.maxTransportWidth,
        },
        placements: [],
        notes: values.notes || undefined,
      },
    }, {
      onSuccess: (plan) => {
        toast({ title: "Transport plan created", description: "Opening 3D viewer..." });
        navigate(`/transport/${plan.id}`);
      },
      onError: () => toast({ title: "Error", description: "Failed to create plan", variant: "destructive" }),
    });
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 15 },
    show: { opacity: 1, y: 0, transition: { type: "spring" as const, stiffness: 300, damping: 24 } }
  };

  return (
    <motion.div 
      className="max-w-3xl mx-auto space-y-6 pb-10"
      initial="hidden"
      animate="show"
      variants={itemVariants}
    >
      <div className="flex items-center space-x-4 mb-4">
        <Link href="/transport">
          <Button variant="ghost" size="icon" className="hover:bg-accent/50 transition-colors">
            <ArrowLeft className="w-4 h-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground flex items-center">
            <Truck className="w-7 h-7 mr-3 text-primary opacity-80" />
            New Transport Plan
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">Configure your trailer geometry and metadata.</p>
        </div>
      </div>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          <Card className="bg-card/40 backdrop-blur-sm border-border/50 shadow-sm overflow-hidden relative">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary to-primary/20"></div>
            <CardHeader className="border-b border-border/30 pb-4">
              <CardTitle className="text-lg">Plan Details</CardTitle>
            </CardHeader>
            <CardContent className="pt-6 space-y-5">
              <FormField control={form.control} name="name" render={({ field }) => (
                <FormItem>
                  <FormLabel>Plan Name <span className="text-destructive">*</span></FormLabel>
                  <FormControl><Input placeholder="e.g. Delivery Load #1 — Site A" className="bg-background/50 focus-visible:ring-1 focus-visible:border-border" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="notes" render={({ field }) => (
                <FormItem>
                  <FormLabel>Notes</FormLabel>
                  <FormControl><Textarea placeholder="Delivery instructions, route notes, special requirements…" rows={3} className="bg-background/50 focus-visible:ring-1 focus-visible:border-border resize-none" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </CardContent>
          </Card>

          <Card className="bg-card/40 backdrop-blur-sm border-border/50 shadow-sm">
            <CardHeader className="border-b border-border/30 pb-4">
              <CardTitle className="text-lg">Trailer Configuration</CardTitle>
              <CardDescription>Select a standard layout or define custom geometry.</CardDescription>
            </CardHeader>
            <CardContent className="pt-6 space-y-6">
              <div>
                <p className="text-sm font-medium mb-3 text-foreground">Quick Presets</p>
                <div className="flex flex-wrap gap-2">
                  {PRESETS.map((p) => (
                    <Badge
                      key={p.label}
                      variant={activePreset === p.label ? "default" : "outline"}
                      className={`cursor-pointer transition-colors px-3 py-1.5 text-xs ${activePreset === p.label ? "" : "hover:bg-primary/10 hover:border-primary bg-background/50"}`}
                      onClick={() => applyPreset(p)}
                    >
                      {activePreset === p.label && <Check className="w-3 h-3 mr-1.5" />}
                      {p.label}
                    </Badge>
                  ))}
                </div>
              </div>

              <FormField control={form.control} name="trailerName" render={({ field }) => (
                <FormItem>
                  <FormLabel>Trailer Description</FormLabel>
                  <FormControl><Input placeholder="e.g. Standard Flatbed — XYZ Transport" className="bg-background/50 focus-visible:ring-1 focus-visible:border-border" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />

              <div className="grid grid-cols-2 md:grid-cols-3 gap-5">
                <FormField control={form.control} name="trailerLength" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Deck Length (m)</FormLabel>
                    <FormControl><Input type="number" step="0.1" className="font-mono bg-background/50" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="trailerWidth" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Deck Width (m)</FormLabel>
                    <FormControl><Input type="number" step="0.05" className="font-mono bg-background/50" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="deckHeight" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Deck Height (m)</FormLabel>
                    <FormControl><Input type="number" step="0.05" className="font-mono bg-background/50" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="maxPayload" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Max Payload (t)</FormLabel>
                    <FormControl><Input type="number" step="0.5" className="font-mono bg-background/50" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="numAxles" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Number of Axles</FormLabel>
                    <FormControl><Input type="number" step="1" className="font-mono bg-background/50" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>

              <div className="border-t border-border/40 pt-5">
                <p className="text-sm font-medium mb-4 text-foreground">Overhang & Limits</p>
                <div className="grid grid-cols-2 gap-5">
                  <FormField control={form.control} name="frontOverhang" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Front Overhang (m)</FormLabel>
                      <FormControl><Input type="number" step="0.1" className="font-mono bg-background/50" {...field} /></FormControl>
                      <FormDescription className="text-[10px] opacity-70">Beyond front axle</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="rearOverhang" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Rear Overhang (m)</FormLabel>
                      <FormControl><Input type="number" step="0.1" className="font-mono bg-background/50" {...field} /></FormControl>
                      <FormDescription className="text-[10px] opacity-70">Beyond rear axle</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="maxTransportHeight" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Max Height (m)</FormLabel>
                      <FormControl><Input type="number" step="0.1" className="font-mono bg-background/50" {...field} /></FormControl>
                      <FormDescription className="text-[10px] opacity-70">Deck + load combined</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="maxTransportWidth" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Max Width (m)</FormLabel>
                      <FormControl><Input type="number" step="0.05" className="font-mono bg-background/50" {...field} /></FormControl>
                      <FormDescription className="text-[10px] opacity-70">Road transport limit</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-end gap-3 pt-2">
            <Link href="/transport">
              <Button variant="outline" type="button" className="bg-background/50">Cancel</Button>
            </Link>
            <Button type="submit" disabled={createPlan.isPending} className="font-medium">
              {createPlan.isPending ? "Creating…" : "Create Plan & Open Viewer"}
            </Button>
          </div>
        </form>
      </Form>
    </motion.div>
  );
}
