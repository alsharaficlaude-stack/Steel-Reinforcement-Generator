import { Element, useListReinforcement, useCreateReinforcementBar, useDeleteReinforcementBar, getListReinforcementQueryKey, ReinforcementBarInputBarType } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Plus, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

interface Props {
  element: Element;
}

const rebarSchema = z.object({
  barMark: z.string().min(1, "Mark required"),
  barType: z.enum(['main', 'stirrup', 'mesh', 'circular', 'link', 'distribution']),
  diameter: z.coerce.number().min(6, "Invalid dia"),
  quantity: z.coerce.number().min(1, "Invalid qty"),
  shapeCode: z.string().min(1, "Required"),
  zone: z.string().optional(),
  spacing: z.coerce.number().optional(),
  dimensionA: z.coerce.number().optional(),
  dimensionB: z.coerce.number().optional(),
  dimensionC: z.coerce.number().optional(),
  dimensionD: z.coerce.number().optional(),
});

export default function ElementReinforcement({ element }: Props) {
  const { data: rebars, isLoading } = useListReinforcement(element.id, {
    query: { enabled: !!element.id, queryKey: getListReinforcementQueryKey(element.id) }
  });
  
  const createRebar = useCreateReinforcementBar();
  const deleteRebar = useDeleteReinforcementBar();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);

  const form = useForm<z.infer<typeof rebarSchema>>({
    resolver: zodResolver(rebarSchema),
    defaultValues: {
      barMark: "", barType: "main", diameter: 12, quantity: 1, shapeCode: "00",
    }
  });

  const onSubmit = (data: z.infer<typeof rebarSchema>) => {
    createRebar.mutate({
      data: {
        ...data,
        elementId: element.id
      } as any
    }, {
      onSuccess: () => {
        toast({ title: "Success", description: "Rebar added" });
        queryClient.invalidateQueries({ queryKey: getListReinforcementQueryKey(element.id) });
        setOpen(false);
        form.reset();
      },
      onError: () => toast({ title: "Error", description: "Failed to add rebar", variant: "destructive" })
    });
  };

  const handleDelete = (id: number) => {
    deleteRebar.mutate({ id }, {
      onSuccess: () => {
        toast({ title: "Success", description: "Rebar deleted" });
        queryClient.invalidateQueries({ queryKey: getListReinforcementQueryKey(element.id) });
      }
    });
  };

  return (
    <Card className="h-full flex flex-col bg-card border-border">
      <CardHeader className="flex flex-row items-center justify-between flex-shrink-0">
        <CardTitle>Reinforcement Detailing</CardTitle>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm"><Plus className="w-4 h-4 mr-2"/> Add Bar</Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>Add Reinforcement Bar</DialogTitle>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <div className="grid grid-cols-3 gap-4">
                  <FormField control={form.control} name="barMark" render={({field}) => (
                    <FormItem><FormLabel>Mark</FormLabel><FormControl><Input {...field}/></FormControl></FormItem>
                  )} />
                  <FormField control={form.control} name="barType" render={({field}) => (
                    <FormItem>
                      <FormLabel>Type</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl><SelectTrigger><SelectValue/></SelectTrigger></FormControl>
                        <SelectContent>
                          <SelectItem value="main">Main</SelectItem>
                          <SelectItem value="stirrup">Stirrup</SelectItem>
                          <SelectItem value="link">Link</SelectItem>
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="diameter" render={({field}) => (
                    <FormItem><FormLabel>Dia (mm)</FormLabel><FormControl><Input type="number" {...field}/></FormControl></FormItem>
                  )} />
                  <FormField control={form.control} name="quantity" render={({field}) => (
                    <FormItem><FormLabel>Qty</FormLabel><FormControl><Input type="number" {...field}/></FormControl></FormItem>
                  )} />
                  <FormField control={form.control} name="shapeCode" render={({field}) => (
                    <FormItem><FormLabel>Shape Code</FormLabel><FormControl><Input {...field}/></FormControl></FormItem>
                  )} />
                </div>
                <div className="grid grid-cols-4 gap-4 pt-4 border-t">
                  <FormField control={form.control} name="dimensionA" render={({field}) => (
                    <FormItem><FormLabel>A (mm)</FormLabel><FormControl><Input type="number" {...field} value={field.value||''}/></FormControl></FormItem>
                  )} />
                  <FormField control={form.control} name="dimensionB" render={({field}) => (
                    <FormItem><FormLabel>B (mm)</FormLabel><FormControl><Input type="number" {...field} value={field.value||''}/></FormControl></FormItem>
                  )} />
                  <FormField control={form.control} name="dimensionC" render={({field}) => (
                    <FormItem><FormLabel>C (mm)</FormLabel><FormControl><Input type="number" {...field} value={field.value||''}/></FormControl></FormItem>
                  )} />
                </div>
                <Button type="submit" className="w-full">Save Bar</Button>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent className="flex-1 overflow-auto">
        <Table>
          <TableHeader className="bg-muted/50 sticky top-0">
            <TableRow>
              <TableHead>Mark</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Dia</TableHead>
              <TableHead>Qty</TableHead>
              <TableHead>Shape</TableHead>
              <TableHead>A</TableHead>
              <TableHead>B</TableHead>
              <TableHead>C</TableHead>
              <TableHead className="text-right">Total Wt (kg)</TableHead>
              <TableHead></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              [...Array(3)].map((_, i) => (
                <TableRow key={i}>
                  <TableCell><Skeleton className="h-4 w-8"/></TableCell>
                  <TableCell colSpan={9}><Skeleton className="h-4 w-full"/></TableCell>
                </TableRow>
              ))
            ) : rebars?.length === 0 ? (
              <TableRow><TableCell colSpan={10} className="text-center py-8 text-muted-foreground">No reinforcement data</TableCell></TableRow>
            ) : (
              rebars?.map(r => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">{r.barMark}</TableCell>
                  <TableCell className="capitalize">{r.barType}</TableCell>
                  <TableCell>T{r.diameter}</TableCell>
                  <TableCell>{r.quantity}</TableCell>
                  <TableCell>{r.shapeCode}</TableCell>
                  <TableCell>{r.dimensionA || '-'}</TableCell>
                  <TableCell>{r.dimensionB || '-'}</TableCell>
                  <TableCell>{r.dimensionC || '-'}</TableCell>
                  <TableCell className="text-right font-mono">
                    {r.totalWeight ? r.totalWeight.toFixed(2) : '-'}
                  </TableCell>
                  <TableCell>
                    <Button variant="ghost" size="icon" onClick={() => handleDelete(r.id)} className="text-destructive hover:bg-destructive/10">
                      <Trash2 className="w-4 h-4"/>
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
