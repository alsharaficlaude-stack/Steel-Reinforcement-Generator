import { useListProjects } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link } from "wouter";
import { Plus, Search, Building2, Calendar, LayoutGrid, ArrowRight, FolderKanban } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { useState } from "react";
import { format } from "date-fns";
import { motion } from "framer-motion";

export default function ProjectsList() {
  const { data: projects, isLoading } = useListProjects();
  const [searchTerm, setSearchTerm] = useState("");

  const filteredProjects = projects?.filter(p => 
    p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.projectNumber?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.clientName?.toLowerCase().includes(searchTerm.toLowerCase())
  );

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
            <FolderKanban className="w-8 h-8 mr-3 text-primary opacity-80" />
            Projects Library
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">Manage engineering projects and structural portfolios.</p>
        </div>
        <Link href="/projects/new">
          <Button className="gap-2 shadow-sm font-medium">
            <Plus className="h-4 w-4" />
            Initialize Project
          </Button>
        </Link>
      </div>

      <div className="flex items-center space-x-4 bg-card/40 backdrop-blur-sm p-2 rounded-xl border border-border/50 shadow-sm">
        <div className="relative flex-1 max-w-xl">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input 
            placeholder="Search by ID, name, or client designation..." 
            className="pl-10 bg-background/50 border-transparent focus-visible:ring-1 focus-visible:border-border h-10 text-sm"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 lg:gap-6">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="border border-border/50 bg-card/40 rounded-xl p-5 space-y-4">
              <div className="flex justify-between">
                <Skeleton className="h-6 w-2/3" />
                <Skeleton className="h-5 w-16" />
              </div>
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
          {filteredProjects?.map(project => (
            <motion.div key={project.id} variants={itemVariants}>
              <Link href={`/projects/${project.id}`}>
                <div className="group border border-border/50 bg-card/40 backdrop-blur-sm hover:border-primary/40 hover:bg-card hover:shadow-md transition-all rounded-xl p-5 flex flex-col h-full cursor-pointer relative overflow-hidden">
                  <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-primary to-primary/30 transform -translate-y-full group-hover:translate-y-0 transition-transform duration-300"></div>
                  
                  <div className="flex justify-between items-start mb-4">
                    <div className="pr-3">
                      <h3 className="font-semibold text-base group-hover:text-primary transition-colors line-clamp-1" title={project.name}>{project.name}</h3>
                      <div className="flex items-center mt-1.5 space-x-2">
                        <span className="text-xs font-mono text-muted-foreground bg-muted/50 px-1.5 py-0.5 rounded">{project.projectNumber || 'UNASSIGNED'}</span>
                        <Badge variant={project.status === 'active' ? 'default' : 'secondary'} className="capitalize text-[10px] h-5 px-1.5">
                          {project.status}
                        </Badge>
                      </div>
                    </div>
                  </div>
                  
                  <div className="space-y-2.5 flex-1 mt-2">
                    <div className="flex items-center text-sm text-muted-foreground">
                      <Building2 className="h-3.5 w-3.5 mr-2.5 opacity-70" />
                      <span className="truncate">{project.clientName || 'Internal'}</span>
                    </div>
                    <div className="flex items-center text-sm text-muted-foreground">
                      <LayoutGrid className="h-3.5 w-3.5 mr-2.5 opacity-70" />
                      <span><strong className="text-foreground font-medium">{project.elementCount}</strong> elements</span>
                    </div>
                    <div className="flex items-center text-sm text-muted-foreground">
                      <Calendar className="h-3.5 w-3.5 mr-2.5 opacity-70" />
                      <span>{format(new Date(project.updatedAt), 'MMM d, yyyy')}</span>
                    </div>
                  </div>

                  <div className="mt-5 pt-4 border-t border-border/40 flex items-center justify-between">
                    <Badge variant="outline" className="bg-transparent border-border/60 text-[10px] font-mono text-muted-foreground">
                      {project.concreteStandard}
                    </Badge>
                    <span className="text-xs text-primary font-medium opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300 flex items-center">
                      Inspect <ArrowRight className="ml-1 w-3 h-3" />
                    </span>
                  </div>
                </div>
              </Link>
            </motion.div>
          ))}
          
          {filteredProjects?.length === 0 && (
            <div className="col-span-full py-16 text-center border rounded-xl border-dashed border-border bg-card/20 text-muted-foreground">
              <FolderKanban className="h-12 w-12 mx-auto mb-4 opacity-20" />
              <h3 className="text-lg font-medium text-foreground">No projects matching criteria</h3>
              <p className="mt-1 text-sm">Adjust search parameters or initialize a new project.</p>
            </div>
          )}
        </motion.div>
      )}
    </div>
  );
}
