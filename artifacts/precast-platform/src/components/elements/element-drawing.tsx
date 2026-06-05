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
    <Card className="h-full flex flex-col bg-card border-border shadow-sm overflow-hidden">
      <CardHeader className="flex flex-row items-center justify-between border-b border-border bg-muted/20">
        <div className="flex items-center gap-3">
          {settings?.companyLogo && (
            <img
              src={settings.companyLogo}
              alt="Company logo"
              className="h-9 w-9 object-contain rounded-sm border border-border bg-background"
            />
          )}
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <DraftingCompass className="w-5 h-5" /> Production Drawing
            </CardTitle>
            <p className="text-xs text-muted-foreground mt-1">
              {settings?.companyName ? `${settings.companyName} · ` : ""}{viewLabel} · BS 8666:2020
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Select value={scaleChoice} onValueChange={setScaleChoice}>
            <SelectTrigger className="h-8 w-[120px] text-xs" aria-label="Drawing scale">
              <SelectValue placeholder="Scale" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={AUTO}>Scale: Auto</SelectItem>
              {STANDARD_SCALES.map((s) => (
                <SelectItem key={s} value={String(s)}>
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

      <CardContent className="p-4 flex-1 overflow-auto bg-muted/10">
        {barsLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-8 w-1/3" />
            <Skeleton className="h-96 w-full" />
          </div>
        ) : (
          <div
            className="mx-auto bg-white rounded-md shadow-sm border border-border max-w-[1190px]"
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        )}
      </CardContent>
    </Card>
  );
}
