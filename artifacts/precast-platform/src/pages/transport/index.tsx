import { useListTransportPlans, useDeleteTransportPlan, getListTransportPlansQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Plus, Truck, Trash2, ArrowRight, CalendarDays, Package } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export default function TransportList() {
  const { data: plans, isLoading } = useListTransportPlans();
  const deletePlan = useDeleteTransportPlan();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const handleDelete = (id: number) => {
    deletePlan.mutate({ planId: id }, {
      onSuccess: () => {
        toast({ title: "Plan deleted" });
        queryClient.invalidateQueries({ queryKey: getListTransportPlansQueryKey() });
      },
    });
  };

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-3">
            <Truck className="w-8 h-8 text-primary" />
            Transport Planning
          </h1>
          <p className="text-muted-foreground mt-1">
            Visualize and optimize trailer loading for precast element delivery
          </p>
        </div>
        <Link href="/transport/new">
          <Button>
            <Plus className="w-4 h-4 mr-2" />
            New Transport Plan
          </Button>
        </Link>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-48 rounded-xl" />
          ))}
        </div>
      ) : plans?.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <div className="w-20 h-20 rounded-full bg-muted flex items-center justify-center mb-6">
            <Truck className="w-10 h-10 text-muted-foreground" />
          </div>
          <h3 className="text-xl font-semibold mb-2">No transport plans yet</h3>
          <p className="text-muted-foreground mb-6 max-w-sm">
            Create your first transport plan to start arranging precast elements on a trailer.
          </p>
          <Link href="/transport/new">
            <Button>
              <Plus className="w-4 h-4 mr-2" />
              Create Transport Plan
            </Button>
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {plans?.map((plan) => {
            const cfg = plan.trailerConfig as { trailerLength?: number; trailerWidth?: number; maxPayload?: number; trailerName?: string };
            const placements = (plan.placements as unknown[]) ?? [];
            return (
              <Card key={plan.id} className="hover:border-primary/50 transition-colors group">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center">
                        <Truck className="w-5 h-5 text-primary" />
                      </div>
                      <div>
                        <CardTitle className="text-base">{plan.name}</CardTitle>
                        {cfg.trailerName && (
                          <CardDescription className="text-xs">{cfg.trailerName}</CardDescription>
                        )}
                      </div>
                    </div>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="ghost" size="icon" className="opacity-0 group-hover:opacity-100 h-7 w-7 text-muted-foreground hover:text-destructive">
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Delete transport plan?</AlertDialogTitle>
                          <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction onClick={() => handleDelete(plan.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                            Delete
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div className="flex items-center gap-1.5 text-muted-foreground">
                      <span className="font-medium text-foreground">{cfg.trailerLength ?? "—"}m</span>
                      <span>× {cfg.trailerWidth ?? "—"}m</span>
                    </div>
                    <div className="text-muted-foreground text-right">
                      <span className="font-medium text-foreground">{cfg.maxPayload ?? "—"}</span>t payload
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Package className="w-4 h-4 text-muted-foreground" />
                    <span className="text-sm text-muted-foreground">
                      <span className="font-medium text-foreground">{placements.length}</span> element{placements.length !== 1 ? "s" : ""} placed
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <CalendarDays className="w-3.5 h-3.5" />
                    {new Date(plan.updatedAt).toLocaleDateString()}
                  </div>
                  {plan.notes && (
                    <p className="text-xs text-muted-foreground line-clamp-2">{plan.notes}</p>
                  )}
                  <Link href={`/transport/${plan.id}`}>
                    <Button variant="outline" size="sm" className="w-full mt-1 group-hover:border-primary/50">
                      Open Viewer
                      <ArrowRight className="w-3.5 h-3.5 ml-2" />
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
