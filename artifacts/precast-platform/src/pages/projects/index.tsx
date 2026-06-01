import { useListProjects } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link } from "wouter";
import { Plus, Search, Building2, Calendar, LayoutGrid } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { useState } from "react";
import { format } from "date-fns";

export default function ProjectsList() {
  const { data: projects, isLoading } = useListProjects();
  const [searchTerm, setSearchTerm] = useState("");

  const filteredProjects = projects?.filter(p => 
    p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.projectNumber?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.clientName?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Projects</h1>
          <p className="text-muted-foreground mt-1">Manage your engineering projects and precast elements.</p>
        </div>
        <Link href="/projects/new">
          <Button className="gap-2">
            <Plus className="h-4 w-4" />
            New Project
          </Button>
        </Link>
      </div>

      <div className="flex items-center space-x-4 bg-card p-4 rounded-lg border border-border">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input 
            placeholder="Search projects by name, number or client..." 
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
          {filteredProjects?.map(project => (
            <Link key={project.id} href={`/projects/${project.id}`}>
              <div className="group border border-border bg-card hover:border-primary/50 hover:shadow-md transition-all rounded-lg p-6 flex flex-col h-full cursor-pointer relative overflow-hidden">
                {/* Accent line on hover */}
                <div className="absolute top-0 left-0 w-full h-1 bg-primary transform -translate-y-full group-hover:translate-y-0 transition-transform"></div>
                
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h3 className="font-semibold text-lg group-hover:text-primary transition-colors line-clamp-1">{project.name}</h3>
                    <p className="text-sm text-muted-foreground mt-1 font-mono">{project.projectNumber || 'No Ref'}</p>
                  </div>
                  <Badge variant={project.status === 'active' ? 'default' : 'secondary'} className="capitalize">
                    {project.status}
                  </Badge>
                </div>
                
                <div className="space-y-3 flex-1">
                  <div className="flex items-center text-sm text-muted-foreground">
                    <Building2 className="h-4 w-4 mr-2" />
                    <span className="truncate">{project.clientName || 'Unknown Client'}</span>
                  </div>
                  <div className="flex items-center text-sm text-muted-foreground">
                    <Calendar className="h-4 w-4 mr-2" />
                    <span>{format(new Date(project.updatedAt), 'MMM d, yyyy')}</span>
                  </div>
                  <div className="flex items-center text-sm text-muted-foreground">
                    <LayoutGrid className="h-4 w-4 mr-2" />
                    <span>{project.elementCount} elements</span>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-border flex items-center justify-between">
                  <Badge variant="outline" className="bg-background text-xs font-mono">{project.concreteStandard}</Badge>
                  <span className="text-sm text-primary font-medium opacity-0 group-hover:opacity-100 transition-opacity flex items-center">
                    Open Project <ArrowRight className="ml-1 w-4 h-4" />
                  </span>
                </div>
              </div>
            </Link>
          ))}
          {filteredProjects?.length === 0 && (
            <div className="col-span-full p-12 text-center border rounded-lg border-dashed text-muted-foreground">
              <Building2 className="h-12 w-12 mx-auto mb-4 opacity-20" />
              <h3 className="text-lg font-medium text-foreground">No projects found</h3>
              <p className="mt-1">Try adjusting your search query or create a new project.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ArrowRight(props: any) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
  )
}
