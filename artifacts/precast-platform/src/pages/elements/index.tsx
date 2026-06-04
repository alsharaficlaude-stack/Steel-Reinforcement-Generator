import { useListAllElements } from "@workspace/api-client-react";
import type { ElementWithProject } from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Search, Boxes, Building2, FileText, Weight, Plus } from "lucide-react";
import { useMemo, useState } from "react";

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

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Elements Library</h1>
          <p className="text-muted-foreground mt-1">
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
            <Button className="gap-2">
              <Plus className="h-4 w-4" /> New Element
            </Button>
          </Link>
        </div>
      </div>

      <div className="flex items-center space-x-4 bg-card p-4 rounded-lg border border-border">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by name, type, drawing number or project..."
            className="pl-10"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="border rounded-lg p-6 space-y-4">
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="h-4 w-1/3" />
              <div className="flex gap-2">
                <Skeleton className="h-5 w-16" />
                <Skeleton className="h-5 w-20" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filtered?.map((el: ElementWithProject) => {
            const meta = typeMeta(el.elementType);
            return (
              <Link key={el.id} href={`/elements/${el.id}`}>
                <div className="group border border-border bg-card hover:border-primary/50 hover:shadow-md transition-all rounded-lg p-6 flex flex-col h-full cursor-pointer relative overflow-hidden">
                  <div className="absolute top-0 left-0 w-full h-1 bg-primary transform -translate-y-full group-hover:translate-y-0 transition-transform"></div>

                  <div className="flex justify-between items-start mb-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-2xl text-primary leading-none w-7 text-center flex-shrink-0">
                        {meta.icon}
                      </span>
                      <div className="min-w-0">
                        <h3 className="font-semibold text-lg group-hover:text-primary transition-colors line-clamp-1">
                          {el.name}
                        </h3>
                        <p className="text-sm text-muted-foreground mt-0.5">{meta.label}</p>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3 flex-1">
                    <div className="flex items-center text-sm text-muted-foreground">
                      <Building2 className="h-4 w-4 mr-2 flex-shrink-0" />
                      {el.projectId ? (
                        <span className="truncate">{el.projectName ?? "Unknown Project"}</span>
                      ) : (
                        <span className="italic">Standalone element</span>
                      )}
                    </div>
                    <div className="flex items-center text-sm text-muted-foreground">
                      <FileText className="h-4 w-4 mr-2 flex-shrink-0" />
                      <span className="font-mono truncate">{el.drawingNumber || "No drawing no."}</span>
                    </div>
                    {el.totalWeight != null && (
                      <div className="flex items-center text-sm text-muted-foreground">
                        <Weight className="h-4 w-4 mr-2 flex-shrink-0" />
                        <span>{el.totalWeight.toFixed(2)} t</span>
                      </div>
                    )}
                  </div>

                  <div className="mt-6 pt-4 border-t border-border flex items-center justify-between">
                    {el.concreteGrade ? (
                      <Badge variant="outline" className="bg-background text-xs font-mono">
                        {el.concreteGrade}
                      </Badge>
                    ) : (
                      <span />
                    )}
                    <span className="text-sm text-primary font-medium opacity-0 group-hover:opacity-100 transition-opacity flex items-center">
                      Open Element <ArrowRight className="ml-1 w-4 h-4" />
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
          {filtered?.length === 0 && (
            <div className="col-span-full p-12 text-center border rounded-lg border-dashed text-muted-foreground">
              <Boxes className="h-12 w-12 mx-auto mb-4 opacity-20" />
              <h3 className="text-lg font-medium text-foreground">No elements found</h3>
              <p className="mt-1">
                {elements && elements.length > 0
                  ? "Try adjusting your search query."
                  : "Create elements within a project or as standalone designs to see them here."}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ArrowRight(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </svg>
  );
}
