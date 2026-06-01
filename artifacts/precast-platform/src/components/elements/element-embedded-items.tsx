import { Element, useListEmbeddedItems, useCreateEmbeddedItem, useDeleteEmbeddedItem, getListEmbeddedItemsQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Plus, Trash2, Layers } from "lucide-react";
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
    <Card className="h-full flex flex-col bg-card border-border">
      <CardHeader className="flex flex-row items-center justify-between flex-shrink-0 border-b border-border">
        <CardTitle>Embedded Items</CardTitle>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm"><Plus className="w-4 h-4 mr-2"/> Add Item</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add Embedded Item</DialogTitle>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField control={form.control} name="itemType" render={({field}) => (
                  <FormItem>
                    <FormLabel>Type</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl><SelectTrigger><SelectValue/></SelectTrigger></FormControl>
                      <SelectContent>
                        <SelectItem value="ferrule">Ferrule</SelectItem>
                        <SelectItem value="threaded_insert">Threaded Insert</SelectItem>
                        <SelectItem value="connection_plate">Connection Plate</SelectItem>
                        <SelectItem value="dowel">Dowel</SelectItem>
                        <SelectItem value="custom">Custom</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormItem>
                )} />
                <FormField control={form.control} name="description" render={({field}) => (
                  <FormItem><FormLabel>Description</FormLabel><FormControl><Input {...field}/></FormControl></FormItem>
                )} />
                <FormField control={form.control} name="quantity" render={({field}) => (
                  <FormItem><FormLabel>Quantity</FormLabel><FormControl><Input type="number" {...field}/></FormControl></FormItem>
                )} />
                <div className="grid grid-cols-3 gap-2">
                   <FormField control={form.control} name="positionX" render={({field}) => (
                    <FormItem><FormLabel>X</FormLabel><FormControl><Input type="number" {...field} value={field.value||''}/></FormControl></FormItem>
                  )} />
                   <FormField control={form.control} name="positionY" render={({field}) => (
                    <FormItem><FormLabel>Y</FormLabel><FormControl><Input type="number" {...field} value={field.value||''}/></FormControl></FormItem>
                  )} />
                   <FormField control={form.control} name="positionZ" render={({field}) => (
                    <FormItem><FormLabel>Z</FormLabel><FormControl><Input type="number" {...field} value={field.value||''}/></FormControl></FormItem>
                  )} />
                </div>
                <Button type="submit" className="w-full">Save</Button>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent className="p-0 flex-1 overflow-auto">
        <Table>
          <TableHeader className="bg-muted/50 sticky top-0">
            <TableRow>
              <TableHead>Type</TableHead>
              <TableHead>Description</TableHead>
              <TableHead>Qty</TableHead>
              <TableHead>Pos (X,Y,Z)</TableHead>
              <TableHead></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
               <TableRow><TableCell colSpan={5}><Skeleton className="h-8 w-full"/></TableCell></TableRow>
            ) : items?.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="h-64 text-center">
                  <div className="flex flex-col items-center justify-center text-muted-foreground">
                    <Layers className="h-10 w-10 mb-2 opacity-20" />
                    <p>No embedded items added.</p>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              items?.map(i => (
                <TableRow key={i.id}>
                  <TableCell className="capitalize font-medium">{i.itemType.replace('_', ' ')}</TableCell>
                  <TableCell>{i.description}</TableCell>
                  <TableCell>{i.quantity}</TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {i.positionX ?? '-'}, {i.positionY ?? '-'}, {i.positionZ ?? '-'}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="icon" onClick={() => handleDelete(i.id)} className="text-destructive">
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
