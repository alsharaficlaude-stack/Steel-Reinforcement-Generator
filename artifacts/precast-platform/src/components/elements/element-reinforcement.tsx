import {
  Element,
  useListReinforcement,
  useCreateReinforcementBar,
  useDeleteReinforcementBar,
  useAiSuggestReinforcement,
  getListReinforcementQueryKey,
  getGetMaterialTakeoffQueryKey,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Plus, Trash2, RefreshCw, AlertTriangle } from "lucide-react";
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
  main: "bg-orange-500/20 text-orange-400 border-orange-500/30",
  stirrup: "bg-blue-500/20 text-blue-400 border-blue-500/30",
  link: "bg-blue-500/20 text-blue-400 border-blue-500/30",
  circular: "bg-blue-500/20 text-blue-400 border-blue-500/30",
  mesh: "bg-green-500/20 text-green-400 border-green-500/30",
  distribution: "bg-purple-500/20 text-purple-400 border-purple-500/30",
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
    <Card className="h-full flex flex-col bg-card border-border">
      <CardHeader className="flex flex-row items-center justify-between flex-shrink-0 pb-3">
        <div>
          <CardTitle>Reinforcement Detailing</CardTitle>
          {rebars.length > 0 && (
            <p className="text-xs text-muted-foreground mt-1">
              {rebars.length} bar marks · Total {totalWeight.toFixed(1)} kg steel
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button size="sm" variant="outline" className="gap-2" disabled={suggestReinf.isPending}>
                <RefreshCw className={`w-4 h-4 ${suggestReinf.isPending ? "animate-spin" : ""}`} />
                {suggestReinf.isPending ? "Generating…" : "Regenerate"}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle className="flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-yellow-500" />
                  Regenerate Reinforcement
                </AlertDialogTitle>
                <AlertDialogDescription>
                  This will delete all {rebars.length} existing bar marks and automatically generate new ones
                  based on the element's current dimensions and concrete grade. Any manual edits will be lost.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleRegenerate}>Regenerate</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm" className="gap-2"><Plus className="w-4 h-4" /> Add Bar</Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl">
              <DialogHeader>
                <DialogTitle>Add Reinforcement Bar</DialogTitle>
              </DialogHeader>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                  <div className="grid grid-cols-3 gap-4">
                    <FormField control={form.control} name="barMark" render={({ field }) => (
                      <FormItem><FormLabel>Mark</FormLabel><FormControl><Input {...field} /></FormControl></FormItem>
                    )} />
                    <FormField control={form.control} name="barType" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Type</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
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
                      <FormItem><FormLabel>Dia (mm)</FormLabel><FormControl>
                        <Select onValueChange={(v) => field.onChange(Number(v))} defaultValue={String(field.value)}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {[6, 8, 10, 12, 16, 20, 25, 32, 40].map(d => (
                              <SelectItem key={d} value={String(d)}>T{d}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </FormControl></FormItem>
                    )} />
                    <FormField control={form.control} name="quantity" render={({ field }) => (
                      <FormItem><FormLabel>Qty</FormLabel><FormControl><Input type="number" {...field} /></FormControl></FormItem>
                    )} />
                    <FormField control={form.control} name="shapeCode" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Shape Code</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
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
                      <FormItem><FormLabel>Zone</FormLabel><FormControl><Input {...field} value={field.value ?? ""} /></FormControl></FormItem>
                    )} />
                  </div>
                  <div className="grid grid-cols-4 gap-4 pt-3 border-t border-border">
                    {(["dimensionA", "dimensionB", "dimensionC", "dimensionD"] as const).map(dim => (
                      <FormField key={dim} control={form.control} name={dim} render={({ field }) => (
                        <FormItem>
                          <FormLabel>{dim.replace("dimension", "")} (mm)</FormLabel>
                          <FormControl><Input type="number" {...field} value={field.value ?? ""} /></FormControl>
                        </FormItem>
                      )} />
                    ))}
                  </div>
                  <FormField control={form.control} name="spacing" render={({ field }) => (
                    <FormItem className="max-w-[150px]"><FormLabel>Spacing (mm)</FormLabel><FormControl><Input type="number" {...field} value={field.value ?? ""} /></FormControl></FormItem>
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
          <TableHeader className="bg-muted/40 sticky top-0">
            <TableRow>
              <TableHead className="w-16">Mark</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Dia</TableHead>
              <TableHead>Qty</TableHead>
              <TableHead>Shape</TableHead>
              <TableHead>Zone</TableHead>
              <TableHead className="text-right">A</TableHead>
              <TableHead className="text-right">B</TableHead>
              <TableHead className="text-right">Cut L (mm)</TableHead>
              <TableHead className="text-right">Wt (kg)</TableHead>
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              [...Array(4)].map((_, i) => (
                <TableRow key={i}>
                  <TableCell><Skeleton className="h-4 w-8" /></TableCell>
                  <TableCell colSpan={9}><Skeleton className="h-4 w-full" /></TableCell>
                </TableRow>
              ))
            ) : rebars.length === 0 ? (
              <TableRow>
                <TableCell colSpan={11} className="text-center py-12 text-muted-foreground">
                  <div className="flex flex-col items-center gap-3">
                    <p className="text-sm">No reinforcement bars defined.</p>
                    <p className="text-xs">Click <strong>Regenerate</strong> to auto-generate from element dimensions, or <strong>Add Bar</strong> to add manually.</p>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              rebars.map(r => (
                <TableRow key={r.id} className="hover:bg-muted/30">
                  <TableCell className="font-mono font-bold text-sm">{r.barMark}</TableCell>
                  <TableCell>
                    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${BAR_TYPE_COLORS[r.barType ?? "main"] ?? ""}`}>
                      {r.barType}
                    </span>
                  </TableCell>
                  <TableCell className="font-mono text-sm">T{r.diameter}</TableCell>
                  <TableCell className="font-mono text-sm">{r.quantity}</TableCell>
                  <TableCell className="font-mono text-sm">{r.shapeCode}</TableCell>
                  <TableCell className="text-xs text-muted-foreground max-w-[120px] truncate">{r.zone || "—"}</TableCell>
                  <TableCell className="text-right font-mono text-xs">{r.dimensionA ?? "—"}</TableCell>
                  <TableCell className="text-right font-mono text-xs">{r.dimensionB ?? "—"}</TableCell>
                  <TableCell className="text-right font-mono text-xs">{r.cutLength?.toFixed(0) ?? "—"}</TableCell>
                  <TableCell className="text-right font-mono text-sm font-medium text-blue-400">
                    {r.totalWeight ? r.totalWeight.toFixed(2) : "—"}
                  </TableCell>
                  <TableCell>
                    <Button variant="ghost" size="icon" onClick={() => handleDelete(r.id)}
                      className="text-destructive hover:bg-destructive/10 h-7 w-7">
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
