import { useMemo } from "react";
import { useParams, useLocation } from "wouter";
import {
  useGetElement,
  useUpdateElement,
  getGetElementQueryKey,
  getListAllElementsQueryKey,
  getListElementsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, Boxes } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { motion } from "framer-motion";
import GenericElementForm, { type GeometryValues } from "@/components/elements/generic-element-form";
import PipeElementForm, { type PipeFormValues } from "@/components/elements/pipe-element-form";

export default function ElementEdit() {
  const params = useParams<{ elementId: string }>();
  const elementId = parseInt(params.elementId || "0", 10);
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: element, isLoading } = useGetElement(elementId, {
    query: { enabled: !!elementId, queryKey: getGetElementQueryKey(elementId) },
  });

  const updateElement = useUpdateElement();

  const isPipeType = element?.elementType === "pipe" || element?.elementType === "jacking_pipe";

  const genericValues = useMemo<GeometryValues>(() => {
    const d = (element?.dimensions ?? {}) as Record<string, number | null | undefined>;
    return {
      name: element?.name ?? "",
      drawingNumber: element?.drawingNumber ?? "",
      concreteGrade: element?.concreteGrade ?? "C40/50",
      cover: element?.cover ?? 40,
      dimensions: {
        length: d.length ?? undefined,
        width: d.width ?? undefined,
        height: d.height ?? undefined,
        thickness: d.thickness ?? undefined,
        internalDiameter: d.internalDiameter ?? undefined,
        externalDiameter: d.externalDiameter ?? undefined,
        wallThickness: d.wallThickness ?? undefined,
        internalWidth: d.internalWidth ?? undefined,
        internalHeight: d.internalHeight ?? undefined,
        topSlabThickness: d.topSlabThickness ?? undefined,
        bottomSlabThickness: d.bottomSlabThickness ?? undefined,
      },
    };
  }, [element]);

  const pipeInitial = useMemo<Partial<PipeFormValues>>(() => {
    if (!element) return {};
    const d = element.dimensions as Record<string, unknown>;
    return {
      name: element.name,
      drawingNumber: element.drawingNumber ?? "",
      concreteGrade: element.concreteGrade,
      revision: element.revision,
      pipeType: d.pipeType as PipeFormValues["pipeType"],
      pipeStandard: d.pipeStandard as PipeFormValues["pipeStandard"],
      pipeClass: d.pipeClass as string,
      geometryMode: "id_od",
      internalDiameter: d.internalDiameter as number,
      externalDiameter: d.externalDiameter as number,
      wallThickness: d.wallThickness as number,
      effectiveLength: (d.effectiveLength ?? d.length) as number,
      overallLength: d.overallLength as number,
      wallType: d.wallType as PipeFormValues["wallType"],
      c1Cover: d.c1Cover as number,
      c1CircumDia: d.c1CircumDia as number,
      c1CircumLayers: d.c1CircumLayers as number,
      c1CircumSpacing: d.c1CircumSpacing as number,
      c1LongDia: d.c1LongDia as number,
      c1LongQty: d.c1LongQty as number,
      c1LongDistMethod: d.c1LongDistMethod as string,
      c2Cover: d.c2Cover as number,
      c2CircumDia: d.c2CircumDia as number,
      c2CircumLayers: d.c2CircumLayers as number,
      c2CircumSpacing: d.c2CircumSpacing as number,
      c2LongDia: d.c2LongDia as number,
      c2LongQty: d.c2LongQty as number,
      c2LongDistMethod: d.c2LongDistMethod as string,
      c3Cover: d.c3Cover as number,
      c3CircumDia: d.c3CircumDia as number,
      c3CircumLayers: d.c3CircumLayers as number,
      c3CircumSpacing: d.c3CircumSpacing as number,
      c3LongDia: d.c3LongDia as number,
      c3LongQty: d.c3LongQty as number,
      c3LongDistMethod: d.c3LongDistMethod as string,
      distributionLayout: d.distributionLayout as PipeFormValues["distributionLayout"],
      crownExtraReinf: d.crownExtraReinf as boolean,
      invertExtraReinf: d.invertExtraReinf as boolean,
      springlineExtraReinf: d.springlineExtraReinf as boolean,
      jointType: d.jointType as PipeFormValues["jointType"],
      liftPoints: d.liftPoints as number,
      anchorType: d.anchorType as string,
      anchorCapacity: d.anchorCapacity as number,
    };
  }, [element]);

  const goToDetail = () => setLocation(`/elements/${elementId}`);

  const onSaved = () => {
    queryClient.invalidateQueries({ queryKey: getGetElementQueryKey(elementId) });
    queryClient.invalidateQueries({ queryKey: getListAllElementsQueryKey() });
    if (element?.projectId != null) {
      queryClient.invalidateQueries({ queryKey: getListElementsQueryKey(element.projectId) });
    }
    toast({ title: "Element Updated" });
    goToDetail();
  };
  const onError = () =>
    toast({ title: "Error", description: "Failed to update element", variant: "destructive" });

  const onGenericSubmit = (data: GeometryValues) => {
    const existingDims = (element?.dimensions ?? {}) as Record<string, unknown>;
    const mergedDimensions = {
      ...existingDims,
      ...(data.dimensions as Record<string, unknown>),
    } as GeometryValues["dimensions"];
    updateElement.mutate(
      { elementId, data: { ...data, dimensions: mergedDimensions } },
      { onSuccess: onSaved, onError },
    );
  };

  const onPipeSubmit = (
    dimensions: Record<string, unknown>,
    meta: { name: string; drawingNumber?: string; concreteGrade: string; cover: number },
  ) => {
    updateElement.mutate(
      {
        elementId,
        data: {
          name: meta.name,
          drawingNumber: meta.drawingNumber,
          concreteGrade: meta.concreteGrade,
          cover: meta.cover,
          dimensions: dimensions as GeometryValues["dimensions"],
        },
      },
      { onSuccess: onSaved, onError },
    );
  };

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto space-y-8 animate-in fade-in duration-500">
        <div className="space-y-2">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-5 w-48" />
        </div>
        <Skeleton className="h-[600px] w-full rounded-xl" />
      </div>
    );
  }

  if (!element) {
    return <div className="p-12 text-center text-destructive font-medium border border-destructive/20 bg-destructive/5 rounded-xl">Element not found or you don't have access.</div>;
  }

  return (
    <motion.div 
      className="max-w-5xl mx-auto space-y-6 pb-16"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 300, damping: 24 }}
    >
      <div className="flex items-center space-x-4 mb-8">
        <Button variant="ghost" size="icon" onClick={goToDetail} className="shrink-0 hover:bg-card">
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="text-3xl font-semibold tracking-tight flex items-center">
            <Boxes className="w-8 h-8 mr-3 text-primary opacity-80" />
            Edit Element
          </h1>
          <p className="text-muted-foreground mt-1 text-sm flex items-center">
            <span className="font-medium text-foreground mr-2">{element.name}</span>
            <span className="text-border mr-2">•</span>
            <span className="capitalize font-mono text-[11px] bg-muted/50 px-1.5 py-0.5 rounded border border-border/50">{element.elementType.replace(/_/g, " ")}</span>
          </p>
        </div>
      </div>

      {isPipeType ? (
        <Card className="bg-card/40 backdrop-blur-sm border-border/50 shadow-sm overflow-hidden">
          <CardHeader className="pb-0 border-b border-border/30 bg-muted/10">
            <CardTitle className="flex items-center gap-3 text-lg">
              {element.elementType === "jacking_pipe" ? "Jacking Pipe Specification" : "Reinforced Concrete Pipe Specification"}
            </CardTitle>
            <CardDescription className="pb-4">
              Update pipe specification — classification, geometry, cage reinforcement, joint and lifting details.
            </CardDescription>
          </CardHeader>
          <PipeElementForm
            elementType={element.elementType as "pipe" | "jacking_pipe"}
            onSubmit={onPipeSubmit}
            isPending={updateElement.isPending}
            onBack={goToDetail}
            initialValues={pipeInitial}
            submitLabel="Save Changes"
            pendingLabel="Saving…"
          />
        </Card>
      ) : (
        <Card className="bg-card/40 backdrop-blur-sm border-border/50 shadow-sm overflow-hidden">
          <CardHeader className="border-b border-border/30 bg-muted/10">
            <CardTitle className="text-lg">Element Geometry</CardTitle>
            <CardDescription>Update parameters for {element.elementType.replace(/_/g, " ")}</CardDescription>
          </CardHeader>
          <CardContent className="pt-6">
            <GenericElementForm
              elementType={element.elementType}
              values={genericValues}
              onSubmit={onGenericSubmit}
              isPending={updateElement.isPending}
              onBack={goToDetail}
              submitLabel="Save Changes"
              pendingLabel="Saving…"
            />
          </CardContent>
        </Card>
      )}
    </motion.div>
  );
}
