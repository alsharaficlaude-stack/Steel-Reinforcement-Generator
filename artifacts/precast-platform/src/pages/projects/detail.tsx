import { useGetProject, useListElements, getGetProjectQueryKey, getListElementsQueryKey } from "@workspace/api-client-react";
import { useParams, Link } from "wouter";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Plus, ArrowLeft, Building2, MapPin, FileText, Settings, Boxes, Clock, ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { format } from "date-fns";
import { motion } from "framer-motion";

export default function ProjectDetail() {
  const params = useParams<{ projectId: string }>();
  const projectId = parseInt(params.projectId || "0", 10);

  const { data: project, isLoading: isLoadingProject } = useGetProject(projectId, {
    query: { enabled: !!projectId, queryKey: getGetProjectQueryKey(projectId) }
  });

  const { data: elements, isLoading: isLoadingElements } = useListElements(projectId, {
    query: { enabled: !!projectId, queryKey: getListElementsQueryKey(projectId) }
  });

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

  if (isLoadingProject) {
    return (
      <div className="space-y-6 animate-in fade-in duration-700">
        <Skeleton className="h-10 w-1/3" />
        <Skeleton className="h-32 w-full rounded-xl" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24 w-full rounded-xl" />)}
        </div>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] text-center">
        <Building2 className="w-12 h-12 text-destructive mb-4 opacity-50" />
        <h2 className="text-xl font-semibold mb-2">Project not found</h2>
        <p className="text-muted-foreground">The project you are looking for does not exist or has been removed.</p>
        <Link href="/projects" className="mt-6">
          <Button variant="outline"><ArrowLeft className="w-4 h-4 mr-2" /> Back to Projects</Button>
        </Link>
      </div>
    );
  }

  return (
    <motion.div 
      className="space-y-8 pb-10"
      variants={containerVariants}
      initial="hidden"
      animate="show"
    >
      <motion.div variants={itemVariants}>
        <div className="flex items-center space-x-4 mb-4">
          <Link href="/projects">
            <Button variant="ghost" size="icon" className="hover:bg-accent/50 transition-colors">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div className="flex items-center space-x-3">
            <Badge variant="outline" className="font-mono text-xs bg-card/40">{project.projectNumber || 'No Ref'}</Badge>
            <Badge variant={project.status === 'active' ? 'default' : 'secondary'} className="capitalize">{project.status}</Badge>
            <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20">{project.concreteStandard}</Badge>
          </div>
        </div>
        
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-foreground">{project.name}</h1>
            {project.description && (
              <p className="text-muted-foreground mt-2 max-w-3xl">{project.description}</p>
            )}
          </div>
          <div className="flex items-center space-x-3">
            <Button variant="outline" size="sm" className="bg-card/40 border-border/50">
              <Settings className="h-4 w-4 mr-2" />
              Settings
            </Button>
            <Link href={`/projects/${projectId}/elements/new`}>
              <Button size="sm" className="gap-2">
                <Plus className="h-4 w-4" />
                New Element
              </Button>
            </Link>
          </div>
        </div>
      </motion.div>

      <motion.div variants={itemVariants} className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="bg-card/40 backdrop-blur-sm border-border/50 shadow-sm hover:border-primary/30 transition-colors">
          <CardContent className="p-4 flex items-center space-x-4">
            <div className="w-10 h-10 rounded bg-primary/10 flex items-center justify-center text-primary">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Client</p>
              <p className="text-sm font-semibold truncate">{project.clientName || 'Not specified'}</p>
            </div>
          </CardContent>
        </Card>
        
        <Card className="bg-card/40 backdrop-blur-sm border-border/50 shadow-sm hover:border-primary/30 transition-colors">
          <CardContent className="p-4 flex items-center space-x-4">
            <div className="w-10 h-10 rounded bg-emerald-500/10 flex items-center justify-center text-emerald-500">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Location</p>
              <p className="text-sm font-semibold truncate">{project.location || 'Not specified'}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card/40 backdrop-blur-sm border-border/50 shadow-sm hover:border-primary/30 transition-colors">
          <CardContent className="p-4 flex items-center space-x-4">
            <div className="w-10 h-10 rounded bg-blue-500/10 flex items-center justify-center text-blue-500">
              <Boxes className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Total Elements</p>
              <p className="text-sm font-semibold font-mono">{project.elementCount}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card/40 backdrop-blur-sm border-border/50 shadow-sm hover:border-primary/30 transition-colors">
          <CardContent className="p-4 flex items-center space-x-4">
            <div className="w-10 h-10 rounded bg-amber-500/10 flex items-center justify-center text-amber-500">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Last Updated</p>
              <p className="text-sm font-semibold">{format(new Date(project.updatedAt), 'MMM d, yyyy')}</p>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      <motion.div variants={itemVariants} className="space-y-4 pt-4">
        <div className="flex items-center justify-between border-b border-border/50 pb-2">
          <h2 className="text-xl font-bold tracking-tight">Precast Elements</h2>
        </div>
        
        {isLoadingElements ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-40 w-full rounded-xl bg-card/40" />)}
          </div>
        ) : elements && elements.length > 0 ? (
          <motion.div 
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
            variants={containerVariants}
            initial="hidden"
            animate="show"
          >
            {elements.map((element, index) => (
              <motion.div key={element.id} variants={itemVariants}>
                <Link href={`/elements/${element.id}`}>
                  <Card className="bg-card/40 backdrop-blur-sm border border-border/50 hover:border-primary/40 hover:bg-card hover:shadow-md transition-all cursor-pointer group h-full relative overflow-hidden">
                    <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-primary to-primary/30 transform -translate-y-full group-hover:translate-y-0 transition-transform duration-300"></div>
                    <CardContent className="p-5">
                      <div className="flex justify-between items-start mb-3">
                        <div>
                          <h3 className="font-semibold text-lg group-hover:text-primary transition-colors">{element.name}</h3>
                          <p className="text-xs text-muted-foreground font-mono mt-1 bg-muted/50 px-1.5 py-0.5 rounded inline-block">
                            {element.drawingNumber || 'No DWG'} • Rev {element.revision}
                          </p>
                        </div>
                        <Badge variant="secondary" className="capitalize text-[10px] bg-background">
                          {element.elementType.replace(/_/g, ' ')}
                        </Badge>
                      </div>
                      
                      <div className="grid grid-cols-2 gap-3 mt-4 text-sm border-t border-border/40 pt-4">
                        <div>
                          <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">Grade</p>
                          <p className="font-medium font-mono text-sm">{element.concreteGrade}</p>
                        </div>
                        <div>
                          <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">Cover</p>
                          <p className="font-medium font-mono text-sm">{element.cover} <span className="text-xs text-muted-foreground font-sans">mm</span></p>
                        </div>
                        {element.concreteVolume != null && (
                          <div>
                            <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">Volume</p>
                            <p className="font-medium font-mono text-sm">{element.concreteVolume.toFixed(2)} <span className="text-xs text-muted-foreground font-sans">m³</span></p>
                          </div>
                        )}
                        {element.steelWeight != null && (
                          <div>
                            <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">Steel</p>
                            <p className="font-medium font-mono text-sm">{element.steelWeight.toLocaleString()} <span className="text-xs text-muted-foreground font-sans">kg</span></p>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              </motion.div>
            ))}
          </motion.div>
        ) : (
          <div className="text-center py-16 border rounded-xl border-dashed border-border bg-card/20 text-muted-foreground">
            <FileText className="h-12 w-12 mx-auto mb-4 opacity-20" />
            <h3 className="text-lg font-medium text-foreground">No elements yet</h3>
            <p className="text-muted-foreground mt-1 mb-6 text-sm">Create the first precast element for this project.</p>
            <Link href={`/projects/${projectId}/elements/new`}>
              <Button>
                <Plus className="h-4 w-4 mr-2" />
                Create Element
              </Button>
            </Link>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}
