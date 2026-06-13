import {
  Element,
  useListReinforcement,
  useCreateReinforcementBar,
  useDeleteReinforcementBar,
  useAiSuggestReinforcement,
  getListReinforcementQueryKey,
  getGetMaterialTakeoffQueryKey,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Plus, Trash2, RefreshCw, AlertTriangle, Hammer } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Form, FormControl, FormField, FormItem, FormLabel } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";

interface Props {
  element: Element;
}

const rebarSchema = z.object({
  barMark:    z.string().min(1, "Mark required"),
  barType:    z.enum(["main", "stirrup", "mesh", "circular", "link", "distribution"]),
  diameter:   z.coerce.number().min(6),
  quantity:   z.coerce.number().min(1),
  shapeCode:  z.string().min(1),
  zone:       z.string().optional(),
  spacing:    z.coerce.number().optional(),
  dimensionA: z.coerce.number().optional(),
  dimensionB: z.coerce.number().optional(),
  dimensionC: z.coerce.number().optional(),
  dimensionD: z.coerce.number().optional(),
});

const BAR_TYPE_COLORS: Record<string, string> = {
  main: "bg-orange-500/10 text-orange-500 border-orange-500/20",
  stirrup: "bg-blue-500/10 text-blue-500 border-blue-500/20",
  link: "bg-blue-500/10 text-blue-500 border-blue-500/20",
  circular: "bg-blue-500/10 text-blue-500 border-blue-500/20",
  mesh: "bg-emerald-500/10 text-emerald-500 border-emerald-500/20",
  distribution: "bg-purple-500/10 text-purple-500 border-purple-500/20",
};

export default function ElementReinforcement({ element }: Props) {
  const { data: rebars = [], isLoading } = useListReinforcement(element.id, {
    query: { enabled: !!element.id, queryKey: getListReinforcementQueryKey(element.id) },
  });

  const createRebar   = useCreateReinforcementBar();
  const deleteRebar   = useDeleteReinforcementBar();
  const suggestReinf  = useAiSuggestReinforcement();
  const { toast }     = useToast();
  const queryClient   = useQueryClient();
  const [open, setOpen] = useState(false);

  const form = useForm<z.infer<typeof rebarSchema>>({
    resolver: zodResolver(rebarSchema),
    defaultValues: { barMark: "", barType: "main", diameter: 12, quantity: 1, shapeCode: "00" },
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: getListReinforcementQueryKey(element.id) });
    queryClient.invalidateQueries({ queryKey: getGetMaterialTakeoffQueryKey(element.id) });
  };

  const onSubmit = (data: z.infer<typeof rebarSchema>) => {
    createRebar.mutate(
      { elementId: element.id, data: data as any },
      {
        onSuccess: () => {
          toast({ title: "Bar Added" });
          invalidate();
          setOpen(false);
          form.reset();
        },
        onError: () => toast({ title: "Error", description: "Failed to add bar", variant: "destructive" }),
      }
    );
  };

  const handleDelete = (id: number) => {
    deleteRebar.mutate({ barId: id }, {
      onSuccess: () => { toast({ title: "Bar Deleted" }); invalidate(); },
    });
  };

  const handleRegenerate = () => {
    suggestReinf.mutate(
      { data: { elementId: element.id, regenerate: true } },
      {
        onSuccess: () => {
          toast({ title: "Reinforcement Regenerated", description: "All bars recreated from element dimensions." });
          invalidate();
        },
        onError: () => toast({ title: "Error", description: "Regeneration failed", variant: "destructive" }),
      }
    );
  };

  const totalWeight = rebars.reduce((sum, r) => sum + (r.totalWeight ?? 0), 0);

  return (
    <Card className="h-full flex flex-col bg-card/40 backdrop-blur-sm border-border/50 shadow-sm overflow-hidden">
      <CardHeader className="flex flex-row items-center justify-between border-b border-border/30 bg-muted/10 pb-4">
        <div>
          <CardTitle className="text-lg">Reinforcement Schedule</CardTitle>
          <CardDescription>Manage rebars, links, and meshes</CardDescription>
        </div>
        <div className="flex gap-2 items-center">
          {rebars.length > 0 && (
            <Badge variant="outline" className="hidden sm:inline-flex bg-background font-mono text-xs border-border/60 mr-2">
              Total {totalWeight.toFixed(1)} kg
            </Badge>
          )}
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button size="sm" variant="outline" className="gap-2 bg-background/50" disabled={suggestReinf.isPending}>
                <RefreshCw className={`w-3.5 h-3.5 ${suggestReinf.isPending ? "animate-spin" : ""}`} />
                {suggestReinf.isPending ? "Generating…" : "Auto-Generate"}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle className="flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-amber-500" />
                  Regenerate Reinforcement
                </AlertDialogTitle>
                <AlertDialogDescription>
                  This will delete all {rebars.length} existing bar marks and automatically generate new ones
                  based on the element's current dimensions and concrete grade. Any manual edits will be lost.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleRegenerate} className="bg-amber-600 hover:bg-amber-700 text-white">Regenerate</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm" className="gap-2 shadow-sm"><Plus className="w-3.5 h-3.5" /> Add Bar</Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl bg-card border-border/50">
              <DialogHeader>
                <DialogTitle>Add Reinforcement Bar</DialogTitle>
              </DialogHeader>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                  <div className="grid grid-cols-3 gap-4">
                    <FormField control={form.control} name="barMark" render={({ field }) => (
                      <FormItem><FormLabel className="text-xs">Mark</FormLabel><FormControl><Input className="bg-background/50 h-9" {...field} /></FormControl></FormItem>
                    )} />
                    <FormField control={form.control} name="barType" render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs">Type</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl><SelectTrigger className="bg-background/50 h-9"><SelectValue /></SelectTrigger></FormControl>
                          <SelectContent>
                            <SelectItem value="main">Main</SelectItem>
                            <SelectItem value="stirrup">Stirrup</SelectItem>
                            <SelectItem value="link">Link</SelectItem>
                            <SelectItem value="circular">Circular</SelectItem>
                            <SelectItem value="mesh">Mesh</SelectItem>
                            <SelectItem value="distribution">Distribution</SelectItem>
                          </SelectContent>
                        </Select>
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="diameter" render={({ field }) => (
                      <FormItem><FormLabel className="text-xs">Dia (mm)</FormLabel><FormControl>
                        <Select onValueChange={(v) => field.onChange(Number(v))} defaultValue={String(field.value)}>
                          <SelectTrigger className="bg-background/50 h-9"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {[6, 8, 10, 12, 16, 20, 25, 32, 40].map(d => (
                              <SelectItem key={d} value={String(d)}>T{d}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </FormControl></FormItem>
                    )} />
                    <FormField control={form.control} name="quantity" render={({ field }) => (
                      <FormItem><FormLabel className="text-xs">Qty</FormLabel><FormControl><Input type="number" className="bg-background/50 h-9" {...field} /></FormControl></FormItem>
                    )} />
                    <FormField control={form.control} name="shapeCode" render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs">Shape Code</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl><SelectTrigger className="bg-background/50 h-9"><SelectValue /></SelectTrigger></FormControl>
                          <SelectContent>
                            <SelectItem value="00">00 — Straight</SelectItem>
                            <SelectItem value="11">11 — L-shape</SelectItem>
                            <SelectItem value="21">21 — Z-shape</SelectItem>
                            <SelectItem value="25">25 — U-bar</SelectItem>
                            <SelectItem value="32">32 — Rectangular link</SelectItem>
                            <SelectItem value="33">33 — Rectangular closed link</SelectItem>
                            <SelectItem value="41">41 — S-shape</SelectItem>
                            <SelectItem value="60">60 — Ring</SelectItem>
                            <SelectItem value="98">98 — Circular</SelectItem>
                          </SelectContent>
                        </Select>
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="zone" render={({ field }) => (
                      <FormItem><FormLabel className="text-xs">Zone</FormLabel><FormControl><Input className="bg-background/50 h-9" {...field} value={field.value ?? ""} /></FormControl></FormItem>
                    )} />
                  </div>
                  <div className="grid grid-cols-4 gap-4 pt-4 border-t border-border/40">
                    {(["dimensionA", "dimensionB", "dimensionC", "dimensionD"] as const).map(dim => (
                      <FormField key={dim} control={form.control} name={dim} render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs">{dim.replace("dimension", "")} (mm)</FormLabel>
                          <FormControl><Input type="number" className="bg-background/50 h-9 font-mono" {...field} value={field.value ?? ""} /></FormControl>
                        </FormItem>
                      )} />
                    ))}
                  </div>
                  <FormField control={form.control} name="spacing" render={({ field }) => (
                    <FormItem className="max-w-[150px]"><FormLabel className="text-xs">Spacing (mm)</FormLabel><FormControl><Input type="number" className="bg-background/50 h-9 font-mono" {...field} value={field.value ?? ""} /></FormControl></FormItem>
                  )} />
                  <Button type="submit" className="w-full" disabled={createRebar.isPending}>
                    {createRebar.isPending ? "Saving…" : "Save Bar"}
                  </Button>
                </form>
              </Form>
            </DialogContent>
          </Dialog>
        </div>
      </CardHeader>

      <CardContent className="flex-1 overflow-auto p-0">
        <Table>
          <TableHeader className="bg-muted/30 sticky top-0 backdrop-blur-md z-10 shadow-sm border-b border-border/30">
            <TableRow className="border-none hover:bg-transparent">
              <TableHead className="w-20 text-xs uppercase tracking-wider font-semibold">Mark</TableHead>
              <TableHead className="text-xs uppercase tracking-wider font-semibold">Type</TableHead>
              <TableHead className="text-xs uppercase tracking-wider font-semibold">Dia</TableHead>
              <TableHead className="text-xs uppercase tracking-wider font-semibold text-right">Qty</TableHead>
              <TableHead className="text-xs uppercase tracking-wider font-semibold text-center">Shape</TableHead>
              <TableHead className="text-xs uppercase tracking-wider font-semibold">Zone</TableHead>
              <TableHead className="text-right text-xs uppercase tracking-wider font-semibold">A</TableHead>
              <TableHead className="text-right text-xs uppercase tracking-wider font-semibold">B</TableHead>
              <TableHead className="text-right text-xs uppercase tracking-wider font-semibold">Cut (mm)</TableHead>
              <TableHead className="text-right text-xs uppercase tracking-wider font-semibold">Wt (kg)</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              [...Array(6)].map((_, i) => (
                <TableRow key={i} className="border-b border-border/30">
                  <TableCell><Skeleton className="h-4 w-10" /></TableCell>
                  <TableCell colSpan={10}><Skeleton className="h-4 w-full" /></TableCell>
                </TableRow>
              ))
            ) : rebars.length === 0 ? (
              <TableRow>
                <TableCell colSpan={11} className="text-center py-16 text-muted-foreground border-b-0">
                  <div className="flex flex-col items-center gap-3 opacity-60">
                    <Hammer className="w-10 h-10 mb-2" />
                    <p className="text-sm font-medium text-foreground">No reinforcement bars defined</p>
                    <p className="text-xs">Click <strong>Auto-Generate</strong> or <strong>Add Bar</strong> to begin detailing.</p>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              rebars.map((r, i) => (
                <motion.tr 
                  key={r.id} 
                  className="hover:bg-muted/30 border-b border-border/30 group transition-colors"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.03, type: "spring", stiffness: 300, damping: 24 }}
                >
                  <TableCell className="font-mono font-semibold text-sm">{r.barMark}</TableCell>
                  <TableCell>
                    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium uppercase tracking-wider border ${BAR_TYPE_COLORS[r.barType ?? "main"] ?? ""}`}>
                      {r.barType}
                    </span>
                  </TableCell>
                  <TableCell className="font-mono text-sm">T{r.diameter}</TableCell>
                  <TableCell className="font-mono text-sm text-right">{r.quantity}</TableCell>
                  <TableCell className="font-mono text-sm text-center">{r.shapeCode}</TableCell>
                  <TableCell className="text-xs text-muted-foreground max-w-[120px] truncate" title={r.zone ?? ""}>{r.zone || "—"}</TableCell>
                  <TableCell className="text-right font-mono text-xs text-muted-foreground">{r.dimensionA ?? "—"}</TableCell>
                  <TableCell className="text-right font-mono text-xs text-muted-foreground">{r.dimensionB ?? "—"}</TableCell>
                  <TableCell className="text-right font-mono text-xs">{r.cutLength?.toFixed(0) ?? "—"}</TableCell>
                  <TableCell className="text-right font-mono text-sm font-medium">
                    {r.totalWeight ? r.totalWeight.toFixed(2) : "—"}
                  </TableCell>
                  <TableCell className="text-right pr-4">
                    <Button variant="ghost" size="icon" onClick={() => handleDelete(r.id)}
                      className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 h-7 w-7 opacity-0 group-hover:opacity-100 transition-opacity">
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </TableCell>
                </motion.tr>
              ))
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
