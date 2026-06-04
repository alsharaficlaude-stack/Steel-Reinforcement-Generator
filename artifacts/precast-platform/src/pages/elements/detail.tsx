import { useGetElement, getGetElementQueryKey } from "@workspace/api-client-react";
import { useParams, Link, useLocation } from "wouter";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Box, DraftingCompass, Table2, Layers, Cpu, Anchor, Pencil, FileText } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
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
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (!element) {
    return <div className="p-12 text-center text-destructive">Element not found.</div>;
  }

  return (
    <div className="space-y-6 h-[calc(100vh-8rem)] flex flex-col">
      <div className="flex items-center justify-between flex-shrink-0">
        <div className="flex items-center space-x-4">
          <Button variant="ghost" size="icon" onClick={() => setLocation(element.projectId != null ? `/projects/${element.projectId}` : "/elements")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <div className="flex items-center space-x-3">
              <h1 className="text-3xl font-bold tracking-tight text-foreground">{element.name}</h1>
              <span className="px-2.5 py-0.5 rounded-full bg-secondary text-secondary-foreground text-xs font-medium capitalize">
                {element.elementType.replace(/_/g, ' ')}
              </span>
            </div>
            <p className="text-muted-foreground mt-1 font-mono text-sm">
              {element.drawingNumber ? `DWG: ${element.drawingNumber}` : 'No DWG'} • Rev {element.revision} • Grade {element.concreteGrade}
            </p>
          </div>
        </div>
        <Button variant="outline" onClick={() => setLocation(`/elements/${element.id}/edit`)}>
          <Pencil className="h-4 w-4 mr-2" /> Edit Input
        </Button>
      </div>

      <Tabs defaultValue="overview" className="flex-1 flex flex-col min-h-0">
        <TabsList className="bg-card border border-border justify-start p-1 h-auto flex-wrap">
          <TabsTrigger value="overview" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><Box className="w-4 h-4 mr-2"/> Overview</TabsTrigger>
          <TabsTrigger value="reinforcement" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><DraftingCompass className="w-4 h-4 mr-2"/> Reinforcement</TabsTrigger>
          <TabsTrigger value="bbs" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><Table2 className="w-4 h-4 mr-2"/> BBS</TabsTrigger>
          <TabsTrigger value="drawing" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><FileText className="w-4 h-4 mr-2"/> Drawing</TabsTrigger>
          <TabsTrigger value="lifting" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><Anchor className="w-4 h-4 mr-2"/> Lifting</TabsTrigger>
          <TabsTrigger value="embedded" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><Layers className="w-4 h-4 mr-2"/> Embedded Items</TabsTrigger>
          <TabsTrigger value="ai" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><Cpu className="w-4 h-4 mr-2"/> AI Assistant</TabsTrigger>
        </TabsList>
        
        <div className="flex-1 mt-4 overflow-y-auto min-h-0 pb-12">
          <TabsContent value="overview" className="h-full m-0">
            <ElementOverview element={element} />
          </TabsContent>
          <TabsContent value="reinforcement" className="h-full m-0">
            <ElementReinforcement element={element} />
          </TabsContent>
          <TabsContent value="bbs" className="h-full m-0">
            <ElementBBS element={element} />
          </TabsContent>
          <TabsContent value="drawing" className="h-full m-0">
            <ElementDrawing element={element} />
          </TabsContent>
          <TabsContent value="lifting" className="h-full m-0">
            <ElementLifting element={element} />
          </TabsContent>
          <TabsContent value="embedded" className="h-full m-0">
            <ElementEmbeddedItems element={element} />
          </TabsContent>
          <TabsContent value="ai" className="h-full m-0">
            <ElementAIAssistant element={element} />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}
