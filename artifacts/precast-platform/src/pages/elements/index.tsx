import { useListAllElements } from "@workspace/api-client-react";
import type { ElementWithProject } from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Search, Boxes, Building2, FileText, Weight, Plus, ArrowRight } from "lucide-react";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";

const TYPE_META: Record<string, { label: string; icon: string }> = {
  beam: { label: "Beam", icon: "▬" },
  column: { label: "Column", icon: "▮" },
  slab: { label: "Slab", icon: "▭" },
  hollow_core_slab: { label: "Hollow Core Slab", icon: "▭" },
  double_tee: { label: "Double Tee", icon: "⊓" },
  wall_panel: { label: "Wall Panel", icon: "▯" },
  sandwich_panel: { label: "Sandwich Panel", icon: "▯" },
  staircase: { label: "Staircase", icon: "╱" },
  pile: { label: "Pile", icon: "▮" },
  pipe: { label: "Pipe", icon: "○" },
  jacking_pipe: { label: "Jacking Pipe", icon: "⊙" },
  box_culvert: { label: "Box Culvert", icon: "□" },
  manhole_ring: { label: "Manhole Ring", icon: "◎" },
  manhole_base: { label: "Manhole Base", icon: "◎" },
  cone_section: { label: "Cone Section", icon: "◭" },
  catch_pit: { label: "Catch Pit", icon: "◉" },
  chamber: { label: "Chamber", icon: "◍" },
  rectangular_utility_chamber: { label: "Rect. Utility Chamber", icon: "▣" },
  pipe_headwall: { label: "Pipe Headwall", icon: "◰" },
  u_drain: { label: "U-Drain", icon: "⊔" },
  l_wall: { label: "L-Wall", icon: "⌐" },
  tunnel_segment: { label: "Tunnel Segment", icon: "◠" },
  custom: { label: "Custom", icon: "+" },
};

function typeMeta(type: string) {
  return (
    TYPE_META[type] ?? {
      label: type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
      icon: "▢",
    }
  );
}

export default function ElementsLibrary() {
  const { data: elements, isLoading } = useListAllElements();
  const [searchTerm, setSearchTerm] = useState("");

  const filtered = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    if (!q) return elements;
    return elements?.filter(
      (el) =>
        el.name.toLowerCase().includes(q) ||
        typeMeta(el.elementType).label.toLowerCase().includes(q) ||
        (el.drawingNumber ?? "").toLowerCase().includes(q) ||
        (el.projectName ?? "standalone").toLowerCase().includes(q),
    );
  }, [elements, searchTerm]);

  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.05 }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 10 },
    show: { opacity: 1, y: 0, transition: { type: "spring" as const, stiffness: 300, damping: 24 } }
  };

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-foreground flex items-center">
            <Boxes className="w-8 h-8 mr-3 text-primary opacity-80" />
            Elements Library
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Every precast element across all projects and standalone designs.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {!isLoading && elements && (
            <Badge variant="outline" className="text-sm font-mono bg-background">
              {elements.length} element{elements.length === 1 ? "" : "s"}
            </Badge>
          )}
          <Link href="/elements/new">
            <Button className="gap-2 shadow-sm font-medium">
              <Plus className="h-4 w-4" /> New Element
            </Button>
          </Link>
        </div>
      </div>

      <div className="flex items-center space-x-4 bg-card/40 backdrop-blur-sm p-2 rounded-xl border border-border/50 shadow-sm">
        <div className="relative flex-1 max-w-xl">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by name, type, drawing number or project..."
            className="pl-10 bg-background/50 border-transparent focus-visible:ring-1 focus-visible:border-border h-10 text-sm"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 lg:gap-6">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="border border-border/50 bg-card/40 rounded-xl p-5 space-y-4">
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="h-4 w-1/3" />
              <div className="space-y-2 mt-4 pt-4 border-t border-border/30">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-4/5" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <motion.div 
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 lg:gap-6"
          variants={containerVariants}
          initial="hidden"
          animate="show"
        >
          {filtered?.map((el: ElementWithProject) => {
            const meta = typeMeta(el.elementType);
            return (
              <motion.div key={el.id} variants={itemVariants}>
                <Link href={`/elements/${el.id}`}>
                  <div className="group border border-border/50 bg-card/40 backdrop-blur-sm hover:border-primary/40 hover:bg-card hover:shadow-md transition-all rounded-xl p-5 flex flex-col h-full cursor-pointer relative overflow-hidden">
                    <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-primary to-primary/30 transform -translate-y-full group-hover:translate-y-0 transition-transform duration-300"></div>

                    <div className="flex justify-between items-start mb-4">
                      <div className="flex items-center gap-3 min-w-0 pr-3">
                        <span className="text-2xl text-primary/80 leading-none w-7 text-center flex-shrink-0 group-hover:text-primary transition-colors">
                          {meta.icon}
                        </span>
                        <div className="min-w-0">
                          <h3 className="font-semibold text-base group-hover:text-primary transition-colors line-clamp-1" title={el.name}>
                            {el.name}
                          </h3>
                          <p className="text-xs text-muted-foreground mt-0.5">{meta.label}</p>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2.5 flex-1 mt-2">
                      <div className="flex items-center text-sm text-muted-foreground">
                        <Building2 className="h-3.5 w-3.5 mr-2.5 opacity-70" />
                        {el.projectId ? (
                          <span className="truncate">{el.projectName ?? "Unknown Project"}</span>
                        ) : (
                          <span className="italic">Standalone element</span>
                        )}
                      </div>
                      <div className="flex items-center text-sm text-muted-foreground">
                        <FileText className="h-3.5 w-3.5 mr-2.5 opacity-70" />
                        <span className="font-mono truncate text-xs">{el.drawingNumber || "No drawing no."}</span>
                      </div>
                      {el.totalWeight != null && (
                        <div className="flex items-center text-sm text-muted-foreground">
                          <Weight className="h-3.5 w-3.5 mr-2.5 opacity-70" />
                          <span className="font-mono text-xs"><strong className="text-foreground font-medium">{el.totalWeight.toFixed(2)}</strong> t</span>
                        </div>
                      )}
                    </div>

                    <div className="mt-5 pt-4 border-t border-border/40 flex items-center justify-between">
                      {el.concreteGrade ? (
                        <Badge variant="outline" className="bg-transparent border-border/60 text-[10px] font-mono text-muted-foreground">
                          {el.concreteGrade}
                        </Badge>
                      ) : (
                        <span />
                      )}
                      <span className="text-xs text-primary font-medium opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300 flex items-center">
                        Inspect <ArrowRight className="ml-1 w-3 h-3" />
                      </span>
                    </div>
                  </div>
                </Link>
              </motion.div>
            );
          })}
          {filtered?.length === 0 && (
            <div className="col-span-full py-16 text-center border rounded-xl border-dashed border-border bg-card/20 text-muted-foreground">
              <Boxes className="h-12 w-12 mx-auto mb-4 opacity-20" />
              <h3 className="text-lg font-medium text-foreground">No elements found</h3>
              <p className="mt-1 text-sm">
                {elements && elements.length > 0
                  ? "Try adjusting your search query."
                  : "Create elements within a project or as standalone designs to see them here."}
              </p>
            </div>
          )}
        </motion.div>
      )}
    </div>
  );
}
