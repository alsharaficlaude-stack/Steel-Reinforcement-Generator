import { useGetProject, useListElements, getGetProjectQueryKey, getListElementsQueryKey } from "@workspace/api-client-react";
import { useParams, Link } from "wouter";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Plus, ArrowLeft, Building2, MapPin, FileText, Settings, Boxes, Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { format } from "date-fns";

export default function ProjectDetail() {
  const params = useParams<{ projectId: string }>();
  const projectId = parseInt(params.projectId || "0", 10);

  const { data: project, isLoading: isLoadingProject } = useGetProject(projectId, {
    query: { enabled: !!projectId, queryKey: getGetProjectQueryKey(projectId) }
  });

  const { data: elements, isLoading: isLoadingElements } = useListElements(projectId, {
    query: { enabled: !!projectId, queryKey: getListElementsQueryKey(projectId) }
  });

  if (isLoadingProject) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-1/3" />
        <Skeleton className="h-32 w-full" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[...Array(6)].map((_, i) => <Skeleton key={i} className="h-24 w-full" />)}
        </div>
      </div>
    );
  }

  if (!project) {
    return <div className="text-center p-12 text-destructive">Project not found</div>;
  }

  return (
    <div className="space-y-8">
      <div>
        <div className="flex items-center space-x-4 mb-4">
          <Link href="/projects">
            <Button variant="ghost" size="icon">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div className="flex items-center space-x-3">
            <Badge variant="outline" className="font-mono text-xs">{project.projectNumber || 'No Ref'}</Badge>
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
            <Button variant="outline" size="sm">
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
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="bg-card border-border shadow-sm">
          <CardContent className="p-4 flex items-center space-x-4">
            <div className="w-10 h-10 rounded bg-accent flex items-center justify-center text-muted-foreground">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Client</p>
              <p className="text-sm font-semibold truncate">{project.clientName || 'Not specified'}</p>
            </div>
          </CardContent>
        </Card>
        
        <Card className="bg-card border-border shadow-sm">
          <CardContent className="p-4 flex items-center space-x-4">
            <div className="w-10 h-10 rounded bg-accent flex items-center justify-center text-muted-foreground">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Location</p>
              <p className="text-sm font-semibold truncate">{project.location || 'Not specified'}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border-border shadow-sm">
          <CardContent className="p-4 flex items-center space-x-4">
            <div className="w-10 h-10 rounded bg-accent flex items-center justify-center text-muted-foreground">
              <Boxes className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Total Elements</p>
              <p className="text-sm font-semibold">{project.elementCount}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border-border shadow-sm">
          <CardContent className="p-4 flex items-center space-x-4">
            <div className="w-10 h-10 rounded bg-accent flex items-center justify-center text-muted-foreground">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Last Updated</p>
              <p className="text-sm font-semibold">{format(new Date(project.updatedAt), 'MMM d, yyyy')}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-4">
        <h2 className="text-xl font-bold tracking-tight border-b border-border pb-2">Precast Elements</h2>
        
        {isLoadingElements ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-32 w-full" />)}
          </div>
        ) : elements && elements.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {elements.map(element => (
              <Link key={element.id} href={`/elements/${element.id}`}>
                <Card className="bg-card border-border hover:border-primary/50 hover:shadow-md transition-all cursor-pointer group h-full">
                  <CardContent className="p-5">
                    <div className="flex justify-between items-start mb-3">
                      <div>
                        <h3 className="font-semibold text-lg group-hover:text-primary transition-colors">{element.name}</h3>
                        <p className="text-xs text-muted-foreground font-mono mt-1">
                          {element.drawingNumber || 'No DWG'} • Rev {element.revision}
                        </p>
                      </div>
                      <Badge variant="secondary" className="capitalize text-xs">
                        {element.elementType.replace(/_/g, ' ')}
                      </Badge>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-2 mt-4 text-sm border-t border-border pt-4">
                      <div>
                        <p className="text-xs text-muted-foreground">Grade</p>
                        <p className="font-medium">{element.concreteGrade}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Cover</p>
                        <p className="font-medium">{element.cover} mm</p>
                      </div>
                      {element.concreteVolume != null && (
                        <div>
                          <p className="text-xs text-muted-foreground">Volume</p>
                          <p className="font-medium">{element.concreteVolume.toFixed(2)} m³</p>
                        </div>
                      )}
                      {element.steelWeight != null && (
                        <div>
                          <p className="text-xs text-muted-foreground">Steel</p>
                          <p className="font-medium">{element.steelWeight.toLocaleString()} kg</p>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        ) : (
          <div className="text-center py-16 border rounded-lg border-dashed border-border bg-card/50">
            <FileText className="h-12 w-12 mx-auto text-muted-foreground/30 mb-4" />
            <h3 className="text-lg font-medium text-foreground">No elements yet</h3>
            <p className="text-muted-foreground mt-1 mb-6">Create the first precast element for this project.</p>
            <Link href={`/projects/${projectId}/elements/new`}>
              <Button>
                <Plus className="h-4 w-4 mr-2" />
                Create Element
              </Button>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
