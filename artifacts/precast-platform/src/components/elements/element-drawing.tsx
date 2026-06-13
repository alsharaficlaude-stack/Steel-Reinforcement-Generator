import { useMemo, useState } from "react";
import {
  Element,
  useGetBBS,
  getGetBBSQueryKey,
  useListReinforcement,
  getListReinforcementQueryKey,
  useGetSettings,
  getGetSettingsQueryKey,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DraftingCompass } from "lucide-react";
import { computeDrawingModel } from "@/lib/drawing/geometry";
import { buildDrawingSvg, STANDARD_SCALES } from "@/lib/drawing/svg";
import ExportMenu from "./export-menu";

const AUTO = "auto";

interface Props {
  element: Element;
}

export default function ElementDrawing({ element }: Props) {
  const { data: bars, isLoading: barsLoading } = useListReinforcement(element.id, {
    query: { enabled: !!element.id, queryKey: getListReinforcementQueryKey(element.id) },
  });
  const { data: bbs } = useGetBBS(element.id, {
    query: { enabled: !!element.id, queryKey: getGetBBSQueryKey(element.id) },
  });
  const { data: settings } = useGetSettings({
    query: { queryKey: getGetSettingsQueryKey() },
  });

  const [scaleChoice, setScaleChoice] = useState<string>(AUTO);
  const scale = scaleChoice === AUTO ? undefined : Number(scaleChoice);

  const { svg, viewLabel } = useMemo(() => {
    const model = computeDrawingModel(element, bars ?? []);
    return {
      svg: buildDrawingSvg(model, { companyName: settings?.companyName, scale }),
      viewLabel: model.views.map((v) => v.name).join(" / ") || "Production Views",
    };
  }, [element, bars, settings?.companyName, scale]);

  return (
    <Card className="h-full flex flex-col bg-card/40 backdrop-blur-sm border-border/50 shadow-sm overflow-hidden transition-colors">
      <CardHeader className="flex flex-col sm:flex-row items-start sm:items-center justify-between border-b border-border/30 bg-muted/10 pb-4 pt-5 px-6 gap-4">
        <div className="flex items-center gap-3">
          {settings?.companyLogo && (
            <img
              src={settings.companyLogo}
              alt="Company logo"
              className="h-9 w-9 object-contain rounded-md border border-border/50 bg-background shadow-sm"
            />
          )}
          <div>
            <CardTitle className="text-lg flex items-center gap-2 font-semibold">
              <DraftingCompass className="w-5 h-5 text-primary" /> Production Drawing
            </CardTitle>
            <p className="text-[11px] font-mono text-muted-foreground mt-1 tracking-tight">
              {settings?.companyName ? `${settings.companyName} · ` : ""}{viewLabel} · BS 8666:2020
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Select value={scaleChoice} onValueChange={setScaleChoice}>
            <SelectTrigger className="h-9 w-[120px] text-xs font-mono bg-background/50" aria-label="Drawing scale">
              <SelectValue placeholder="Scale" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={AUTO} className="font-mono text-xs">Scale: Auto</SelectItem>
              {STANDARD_SCALES.map((s) => (
                <SelectItem key={s} value={String(s)} className="font-mono text-xs">
                  Scale 1:{s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <ExportMenu
            element={element}
            bars={bars ?? []}
            bbs={bbs}
            settings={settings}
            scale={scale}
          />
        </div>
      </CardHeader>

      <CardContent className="p-4 md:p-6 flex-1 overflow-auto bg-muted/5 flex flex-col">
        {barsLoading ? (
          <div className="space-y-4 h-full flex flex-col">
            <Skeleton className="h-12 w-[250px] rounded-lg" />
            <Skeleton className="flex-1 w-full rounded-xl border border-border/50" />
          </div>
        ) : (
          <div
            className="mx-auto w-full bg-white rounded-xl shadow-[0_2px_20px_rgba(0,0,0,0.04)] border border-border/80 flex-1 max-w-[1190px] overflow-hidden flex items-center justify-center p-2"
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        )}
      </CardContent>
    </Card>
  );
}
