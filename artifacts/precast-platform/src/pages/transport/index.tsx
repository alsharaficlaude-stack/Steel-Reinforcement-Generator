import { useListTransportPlans, useDeleteTransportPlan, getListTransportPlansQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Plus, Truck, Trash2, ArrowRight, CalendarDays, Package, MapPin } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { motion } from "framer-motion";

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

  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.05 }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 15 },
    show: { opacity: 1, y: 0, transition: { type: "spring" as const, stiffness: 300, damping: 24 } }
  };

  return (
    <div className="space-y-8 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-foreground flex items-center">
            <Truck className="w-8 h-8 mr-3 text-primary opacity-80" />
            Transport Planning
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Visualize and optimize trailer loading for precast element delivery.
          </p>
        </div>
        <Link href="/transport/new">
          <Button className="gap-2 shadow-sm font-medium">
            <Plus className="h-4 w-4" />
            New Transport Plan
          </Button>
        </Link>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-56 rounded-xl bg-card/40" />
          ))}
        </div>
      ) : plans?.length === 0 ? (
        <motion.div 
          className="flex flex-col items-center justify-center py-24 text-center border rounded-xl border-dashed border-border bg-card/20 text-muted-foreground"
          variants={itemVariants}
          initial="hidden"
          animate="show"
        >
          <div className="w-20 h-20 rounded-full bg-muted/50 flex items-center justify-center mb-6">
            <Truck className="w-10 h-10 text-muted-foreground/50" />
          </div>
          <h3 className="text-xl font-medium text-foreground mb-2">No transport plans yet</h3>
          <p className="text-sm mb-6 max-w-sm">
            Create your first transport plan to start arranging precast elements on a trailer.
          </p>
          <Link href="/transport/new">
            <Button>
              <Plus className="w-4 h-4 mr-2" />
              Create Transport Plan
            </Button>
          </Link>
        </motion.div>
      ) : (
        <motion.div 
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 lg:gap-6"
          variants={containerVariants}
          initial="hidden"
          animate="show"
        >
          {plans?.map((plan) => {
            const cfg = plan.trailerConfig as { trailerLength?: number; trailerWidth?: number; maxPayload?: number; trailerName?: string };
            const placements = (plan.placements as unknown[]) ?? [];
            return (
              <motion.div key={plan.id} variants={itemVariants}>
                <Card className="bg-card/40 backdrop-blur-sm border-border/50 hover:border-primary/40 hover:bg-card hover:shadow-md transition-all group h-full flex flex-col relative overflow-hidden">
                  <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-primary/60 to-primary/10 transform -translate-y-full group-hover:translate-y-0 transition-transform duration-300"></div>
                  <CardHeader className="pb-3 px-5 pt-5">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded bg-primary/10 flex items-center justify-center flex-shrink-0">
                          <Truck className="w-5 h-5 text-primary" />
                        </div>
                        <div>
                          <CardTitle className="text-base font-semibold group-hover:text-primary transition-colors line-clamp-1">{plan.name}</CardTitle>
                          {cfg.trailerName ? (
                            <CardDescription className="text-xs mt-0.5 line-clamp-1">{cfg.trailerName}</CardDescription>
                          ) : (
                            <CardDescription className="text-xs mt-0.5">Custom Trailer</CardDescription>
                          )}
                        </div>
                      </div>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="ghost" size="icon" className="opacity-0 group-hover:opacity-100 h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-all -mt-1 -mr-2">
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent className="bg-card/95 backdrop-blur-md border-border/50">
                          <AlertDialogHeader>
                            <AlertDialogTitle>Delete transport plan?</AlertDialogTitle>
                            <AlertDialogDescription>This will permanently remove the transport plan and all its placements.</AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel className="bg-background/50">Cancel</AlertDialogCancel>
                            <AlertDialogAction onClick={() => handleDelete(plan.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                              Delete
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </CardHeader>
                  <CardContent className="px-5 pb-5 flex-1 flex flex-col">
                    <div className="grid grid-cols-2 gap-3 text-sm mb-4 border-t border-border/40 pt-4">
                      <div>
                        <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">Dimensions</p>
                        <p className="font-mono font-medium">
                          {cfg.trailerLength ?? "—"}m × {cfg.trailerWidth ?? "—"}m
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">Max Payload</p>
                        <p className="font-mono font-medium text-foreground">
                          {cfg.maxPayload ?? "—"}<span className="text-muted-foreground font-sans text-xs">t</span>
                        </p>
                      </div>
                    </div>
                    
                    <div className="space-y-2.5 mt-auto">
                      <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
                        <Package className="w-4 h-4 opacity-70" />
                        <span>
                          <strong className="text-foreground font-medium font-mono mr-1">{placements.length}</strong> 
                          element{placements.length !== 1 ? "s" : ""} placed
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
                        <CalendarDays className="w-4 h-4 opacity-70" />
                        <span>{new Date(plan.updatedAt).toLocaleDateString()}</span>
                      </div>
                    </div>
                    
                    {plan.notes && (
                      <p className="text-xs text-muted-foreground mt-3 p-2 bg-background/50 rounded border border-border/30 line-clamp-2 italic">
                        "{plan.notes}"
                      </p>
                    )}
                    
                    <div className="mt-5 pt-4 border-t border-border/40">
                      <Link href={`/transport/${plan.id}`}>
                        <Button variant="outline" size="sm" className="w-full group-hover:bg-primary group-hover:text-primary-foreground group-hover:border-primary transition-all duration-300">
                          Open 3D Viewer
                          <ArrowRight className="w-3.5 h-3.5 ml-2" />
                        </Button>
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </motion.div>
      )}
    </div>
  );
}
