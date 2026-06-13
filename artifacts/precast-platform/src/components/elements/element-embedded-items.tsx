import { Element, useListEmbeddedItems, useCreateEmbeddedItem, useDeleteEmbeddedItem, getListEmbeddedItemsQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Plus, Trash2, Layers, Tag } from "lucide-react";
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
import { motion } from "framer-motion";
import { Badge } from "@/components/ui/badge";

interface Props {
  element: Element;
}

const itemSchema = z.object({
  itemType: z.enum(['ferrule', 'threaded_insert', 'connection_plate', 'lifting_anchor', 'dowel', 'custom']),
  description: z.string().min(1),
  quantity: z.coerce.number().min(1),
  positionX: z.coerce.number().optional(),
  positionY: z.coerce.number().optional(),
  positionZ: z.coerce.number().optional(),
});

export default function ElementEmbeddedItems({ element }: Props) {
  const { data: items, isLoading } = useListEmbeddedItems(element.id, {
    query: { enabled: !!element.id, queryKey: getListEmbeddedItemsQueryKey(element.id) }
  });
  
  const createItem = useCreateEmbeddedItem();
  const deleteItem = useDeleteEmbeddedItem();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);

  const form = useForm<z.infer<typeof itemSchema>>({
    resolver: zodResolver(itemSchema),
    defaultValues: { itemType: "ferrule", description: "", quantity: 1 }
  });

  const onSubmit = (data: z.infer<typeof itemSchema>) => {
    createItem.mutate({
      elementId: element.id,
      data: data as any
    }, {
      onSuccess: () => {
        toast({ title: "Success", description: "Embedded item added" });
        queryClient.invalidateQueries({ queryKey: getListEmbeddedItemsQueryKey(element.id) });
        setOpen(false);
        form.reset();
      }
    });
  };

  const handleDelete = (id: number) => {
    deleteItem.mutate({ itemId: id }, {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: getListEmbeddedItemsQueryKey(element.id) })
    });
  };

  return (
    <Card className="h-full flex flex-col bg-card/40 backdrop-blur-sm border-border/50 shadow-sm transition-colors">
      <CardHeader className="flex flex-row items-center justify-between flex-shrink-0 border-b border-border/30 bg-muted/10 py-5">
        <div>
          <CardTitle className="flex items-center text-lg"><Layers className="w-5 h-5 mr-2 text-primary" /> Embedded Items</CardTitle>
          <CardDescription className="mt-1">Manage cast-in components, plates, and inserts.</CardDescription>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" className="shadow-sm font-medium"><Plus className="w-4 h-4 mr-2"/> Add Item</Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle className="flex items-center text-lg"><Tag className="w-5 h-5 mr-2 text-primary" /> New Embedded Item</DialogTitle>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5 pt-4">
                <div className="grid gap-5">
                  <FormField control={form.control} name="itemType" render={({field}) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold text-muted-foreground uppercase">Component Type</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl><SelectTrigger className="bg-background/50"><SelectValue/></SelectTrigger></FormControl>
                        <SelectContent>
                          <SelectItem value="ferrule">Ferrule</SelectItem>
                          <SelectItem value="threaded_insert">Threaded Insert</SelectItem>
                          <SelectItem value="connection_plate">Connection Plate</SelectItem>
                          <SelectItem value="dowel">Dowel</SelectItem>
                          <SelectItem value="lifting_anchor">Lifting Anchor</SelectItem>
                          <SelectItem value="custom">Custom</SelectItem>
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="description" render={({field}) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold text-muted-foreground uppercase">Description / Spec</FormLabel>
                      <FormControl><Input {...field} className="bg-background/50"/></FormControl>
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="quantity" render={({field}) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold text-muted-foreground uppercase">Quantity</FormLabel>
                      <FormControl><Input type="number" {...field} className="bg-background/50 font-mono text-sm"/></FormControl>
                    </FormItem>
                  )} />
                </div>
                
                <div className="p-4 bg-muted/30 rounded-xl border border-border/50">
                  <h4 className="text-xs font-semibold text-muted-foreground uppercase mb-3">Position Coordinates (Optional)</h4>
                  <div className="grid grid-cols-3 gap-3">
                    <FormField control={form.control} name="positionX" render={({field}) => (
                      <FormItem>
                        <FormLabel className="text-[10px] text-muted-foreground uppercase">X (mm)</FormLabel>
                        <FormControl><Input type="number" {...field} value={field.value||''} className="h-8 font-mono text-xs"/></FormControl>
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="positionY" render={({field}) => (
                      <FormItem>
                        <FormLabel className="text-[10px] text-muted-foreground uppercase">Y (mm)</FormLabel>
                        <FormControl><Input type="number" {...field} value={field.value||''} className="h-8 font-mono text-xs"/></FormControl>
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="positionZ" render={({field}) => (
                      <FormItem>
                        <FormLabel className="text-[10px] text-muted-foreground uppercase">Z (mm)</FormLabel>
                        <FormControl><Input type="number" {...field} value={field.value||''} className="h-8 font-mono text-xs"/></FormControl>
                      </FormItem>
                    )} />
                  </div>
                </div>
                <div className="pt-2 flex justify-end">
                  <Button type="submit" className="w-full shadow-sm">Save Component</Button>
                </div>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </CardHeader>
      
      <CardContent className="p-0 flex-1 overflow-auto bg-card">
        <Table>
          <TableHeader className="bg-muted/30 sticky top-0 backdrop-blur-md border-b border-border/50">
            <TableRow className="hover:bg-transparent">
              <TableHead className="font-semibold h-10 text-xs uppercase tracking-wider w-[180px]">Type</TableHead>
              <TableHead className="font-semibold h-10 text-xs uppercase tracking-wider">Description</TableHead>
              <TableHead className="font-semibold h-10 text-xs uppercase tracking-wider w-[80px]">Qty</TableHead>
              <TableHead className="font-semibold h-10 text-xs uppercase tracking-wider w-[160px]">Pos (X,Y,Z)</TableHead>
              <TableHead className="h-10 w-[60px]"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
               <TableRow><TableCell colSpan={5}><Skeleton className="h-12 w-full mx-2 my-2"/></TableCell></TableRow>
            ) : items?.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={5} className="h-64 text-center">
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="flex flex-col items-center justify-center text-muted-foreground"
                  >
                    <div className="w-16 h-16 rounded-full bg-muted/50 flex items-center justify-center mb-4">
                      <Layers className="h-8 w-8 opacity-40 text-foreground" />
                    </div>
                    <p className="font-medium text-foreground">No embedded components</p>
                    <p className="text-sm mt-1">Add items to include them in material takeoff.</p>
                  </motion.div>
                </TableCell>
              </TableRow>
            ) : (
              items?.map((i, index) => (
                <TableRow key={i.id} className="group hover:bg-accent/50 transition-colors border-b border-border/40">
                  <TableCell className="py-3">
                    <Badge variant="outline" className="capitalize font-medium bg-background text-[11px]">
                      {i.itemType.replace('_', ' ')}
                    </Badge>
                  </TableCell>
                  <TableCell className="py-3 font-medium">{i.description}</TableCell>
                  <TableCell className="py-3">
                    <span className="bg-muted px-2 py-1 rounded-md text-xs font-mono font-medium border border-border/50">{i.quantity}</span>
                  </TableCell>
                  <TableCell className="py-3 font-mono text-[11px] text-muted-foreground tracking-tight">
                    {i.positionX ?? '-'}, {i.positionY ?? '-'}, {i.positionZ ?? '-'}
                  </TableCell>
                  <TableCell className="py-3 text-right">
                    <Button variant="ghost" size="icon" onClick={() => handleDelete(i.id)} className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 h-8 w-8 transition-colors opacity-0 group-hover:opacity-100">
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
