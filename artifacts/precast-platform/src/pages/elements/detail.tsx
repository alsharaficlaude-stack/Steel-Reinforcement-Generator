import { useGetElement, getGetElementQueryKey } from "@workspace/api-client-react";
import { useParams, Link, useLocation } from "wouter";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Box, DraftingCompass, Table2, Layers, Cpu, Anchor, Pencil, FileText } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { motion } from "framer-motion";
import ElementOverview from "@/components/elements/element-overview";
import ElementReinforcement from "@/components/elements/element-reinforcement";
import ElementBBS from "@/components/elements/element-bbs";
import ElementDrawing from "@/components/elements/element-drawing";
import ElementLifting from "@/components/elements/element-lifting";
import ElementEmbeddedItems from "@/components/elements/element-embedded-items";
import ElementAIAssistant from "@/components/elements/element-ai-assistant";

export default function ElementDetail() {
  const params = useParams<{ elementId: string }>();
  const elementId = parseInt(params.elementId || "0", 10);
  const [, setLocation] = useLocation();

  const { data: element, isLoading } = useGetElement(elementId, {
    query: { enabled: !!elementId, queryKey: getGetElementQueryKey(elementId) }
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-1/3" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-[600px] w-full" />
      </div>
    );
  }

  if (!element) {
    return (
      <div className="p-12 text-center">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-destructive/10 text-destructive mb-4">
          <FileText className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-semibold text-foreground mb-2">Element Not Found</h2>
        <p className="text-muted-foreground mb-6">The requested element does not exist or has been removed.</p>
        <Button onClick={() => setLocation("/elements")}>Return to Library</Button>
      </div>
    );
  }

  return (
    <motion.div 
      className="space-y-6 h-[calc(100vh-8rem)] flex flex-col"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring" as const, stiffness: 300, damping: 24 }}
    >
      <div className="flex items-center justify-between flex-shrink-0 bg-card/40 backdrop-blur-sm p-4 rounded-xl border border-border/50 shadow-sm">
        <div className="flex items-center space-x-4">
          <Button variant="ghost" size="icon" className="hover:bg-background h-10 w-10" onClick={() => setLocation(element.projectId != null ? `/projects/${element.projectId}` : "/elements")}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <div className="flex items-center space-x-3">
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">{element.name}</h1>
              <span className="px-2.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 text-[10px] font-medium uppercase tracking-wider">
                {element.elementType.replace(/_/g, ' ')}
              </span>
            </div>
            <p className="text-muted-foreground mt-1 font-mono text-xs flex items-center space-x-2">
              <span>{element.drawingNumber ? `DWG: ${element.drawingNumber}` : 'NO DWG'}</span>
              <span className="text-border">•</span>
              <span>REV {element.revision}</span>
              <span className="text-border">•</span>
              <span>GRADE {element.concreteGrade}</span>
            </p>
          </div>
        </div>
        <Button variant="outline" className="bg-background/50 h-9" onClick={() => setLocation(`/elements/${element.id}/edit`)}>
          <Pencil className="h-4 w-4 mr-2" /> Edit Specs
        </Button>
      </div>

      <Tabs defaultValue="overview" className="flex-1 flex flex-col min-h-0">
        <TabsList className="bg-card/40 backdrop-blur-sm border border-border/50 justify-start p-1 h-auto flex-wrap rounded-xl shadow-sm inline-flex w-fit">
          <TabsTrigger value="overview" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground rounded-lg px-4 py-2 text-sm"><Box className="w-4 h-4 mr-2 opacity-70"/> Overview</TabsTrigger>
          <TabsTrigger value="reinforcement" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground rounded-lg px-4 py-2 text-sm"><DraftingCompass className="w-4 h-4 mr-2 opacity-70"/> Reinforcement</TabsTrigger>
          <TabsTrigger value="bbs" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground rounded-lg px-4 py-2 text-sm"><Table2 className="w-4 h-4 mr-2 opacity-70"/> BBS</TabsTrigger>
          <TabsTrigger value="drawing" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground rounded-lg px-4 py-2 text-sm"><FileText className="w-4 h-4 mr-2 opacity-70"/> Drawing</TabsTrigger>
          <TabsTrigger value="lifting" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground rounded-lg px-4 py-2 text-sm"><Anchor className="w-4 h-4 mr-2 opacity-70"/> Lifting</TabsTrigger>
          <TabsTrigger value="embedded" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground rounded-lg px-4 py-2 text-sm"><Layers className="w-4 h-4 mr-2 opacity-70"/> Embedded</TabsTrigger>
          <TabsTrigger value="ai" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground rounded-lg px-4 py-2 text-sm"><Cpu className="w-4 h-4 mr-2 opacity-70"/> AI Assistant</TabsTrigger>
        </TabsList>
        
        <div className="flex-1 mt-4 overflow-y-auto min-h-0 pb-12">
          <TabsContent value="overview" className="h-full m-0 data-[state=active]:animate-in data-[state=active]:fade-in-50 data-[state=active]:slide-in-from-bottom-2 duration-300">
            <ElementOverview element={element} />
          </TabsContent>
          <TabsContent value="reinforcement" className="h-full m-0 data-[state=active]:animate-in data-[state=active]:fade-in-50 data-[state=active]:slide-in-from-bottom-2 duration-300">
            <ElementReinforcement element={element} />
          </TabsContent>
          <TabsContent value="bbs" className="h-full m-0 data-[state=active]:animate-in data-[state=active]:fade-in-50 data-[state=active]:slide-in-from-bottom-2 duration-300">
            <ElementBBS element={element} />
          </TabsContent>
          <TabsContent value="drawing" className="h-full m-0 data-[state=active]:animate-in data-[state=active]:fade-in-50 data-[state=active]:slide-in-from-bottom-2 duration-300">
            <ElementDrawing element={element} />
          </TabsContent>
          <TabsContent value="lifting" className="h-full m-0 data-[state=active]:animate-in data-[state=active]:fade-in-50 data-[state=active]:slide-in-from-bottom-2 duration-300">
            <ElementLifting element={element} />
          </TabsContent>
          <TabsContent value="embedded" className="h-full m-0 data-[state=active]:animate-in data-[state=active]:fade-in-50 data-[state=active]:slide-in-from-bottom-2 duration-300">
            <ElementEmbeddedItems element={element} />
          </TabsContent>
          <TabsContent value="ai" className="h-full m-0 data-[state=active]:animate-in data-[state=active]:fade-in-50 data-[state=active]:slide-in-from-bottom-2 duration-300">
            <ElementAIAssistant element={element} />
          </TabsContent>
        </div>
      </Tabs>
    </motion.div>
  );
}
