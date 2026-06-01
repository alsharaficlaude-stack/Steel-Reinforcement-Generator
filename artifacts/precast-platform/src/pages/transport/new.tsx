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
import { ArrowLeft, Truck } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Link } from "wouter";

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
    form.setValue("trailerLength", p.length);
    form.setValue("trailerWidth", p.width);
    form.setValue("deckHeight", p.deck);
    form.setValue("maxPayload", p.payload);
    form.setValue("numAxles", p.axles);
    form.setValue("maxTransportHeight", p.maxH);
    form.setValue("maxTransportWidth", p.maxW);
    if (!form.getValues("trailerName")) form.setValue("trailerName", p.label);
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
        toast({ title: "Transport plan created" });
        navigate(`/transport/${plan.id}`);
      },
      onError: () => toast({ title: "Error", description: "Failed to create plan", variant: "destructive" }),
    });
  };

  return (
    <div className="max-w-2xl mx-auto space-y-8">
      <div className="flex items-center gap-4">
        <Link href="/transport">
          <Button variant="ghost" size="icon">
            <ArrowLeft className="w-5 h-5" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Truck className="w-6 h-6 text-primary" />
            New Transport Plan
          </h1>
          <p className="text-muted-foreground text-sm">Configure your trailer and create a loading plan</p>
        </div>
      </div>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Plan Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <FormField control={form.control} name="name" render={({ field }) => (
                <FormItem>
                  <FormLabel>Plan Name *</FormLabel>
                  <FormControl><Input placeholder="e.g. Delivery Load #1 — Site A" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="notes" render={({ field }) => (
                <FormItem>
                  <FormLabel>Notes</FormLabel>
                  <FormControl><Textarea placeholder="Delivery instructions, route notes, special requirements…" rows={2} {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Trailer Configuration</CardTitle>
              <CardDescription>Select a preset or enter custom dimensions</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div>
                <p className="text-sm font-medium mb-2 text-muted-foreground">Quick Presets</p>
                <div className="flex flex-wrap gap-2">
                  {PRESETS.map((p) => (
                    <Badge
                      key={p.label}
                      variant="outline"
                      className="cursor-pointer hover:bg-primary/10 hover:border-primary transition-colors px-3 py-1.5 text-xs"
                      onClick={() => applyPreset(p)}
                    >
                      {p.label}
                    </Badge>
                  ))}
                </div>
              </div>

              <FormField control={form.control} name="trailerName" render={({ field }) => (
                <FormItem>
                  <FormLabel>Trailer Description</FormLabel>
                  <FormControl><Input placeholder="e.g. Standard Flatbed — XYZ Transport" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />

              <div className="grid grid-cols-2 gap-4">
                <FormField control={form.control} name="trailerLength" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Deck Length (m)</FormLabel>
                    <FormControl><Input type="number" step="0.1" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="trailerWidth" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Deck Width (m)</FormLabel>
                    <FormControl><Input type="number" step="0.05" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="deckHeight" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Deck Height (m)</FormLabel>
                    <FormControl><Input type="number" step="0.05" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="maxPayload" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Max Payload (t)</FormLabel>
                    <FormControl><Input type="number" step="0.5" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="numAxles" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Number of Axles</FormLabel>
                    <FormControl><Input type="number" step="1" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>

              <div className="border-t pt-4">
                <p className="text-sm font-medium mb-3 text-muted-foreground">Overhang & Limits</p>
                <div className="grid grid-cols-2 gap-4">
                  <FormField control={form.control} name="frontOverhang" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Front Overhang (m)</FormLabel>
                      <FormControl><Input type="number" step="0.1" {...field} /></FormControl>
                      <FormDescription className="text-xs">Allowable overhang beyond front axle</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="rearOverhang" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Rear Overhang (m)</FormLabel>
                      <FormControl><Input type="number" step="0.1" {...field} /></FormControl>
                      <FormDescription className="text-xs">Allowable overhang beyond rear axle</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="maxTransportHeight" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Max Height (m)</FormLabel>
                      <FormControl><Input type="number" step="0.1" {...field} /></FormControl>
                      <FormDescription className="text-xs">Deck + load combined</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="maxTransportWidth" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Max Width (m)</FormLabel>
                      <FormControl><Input type="number" step="0.05" {...field} /></FormControl>
                      <FormDescription className="text-xs">Road transport limit</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-end gap-3">
            <Link href="/transport">
              <Button variant="outline" type="button">Cancel</Button>
            </Link>
            <Button type="submit" disabled={createPlan.isPending}>
              {createPlan.isPending ? "Creating…" : "Create Plan & Open Viewer"}
            </Button>
          </div>
        </form>
      </Form>
    </div>
  );
}
