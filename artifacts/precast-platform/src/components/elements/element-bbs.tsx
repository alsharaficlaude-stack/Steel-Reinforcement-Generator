import { Element, useGetBBS, useGenerateBBS, getGetBBSQueryKey, useGetSettings, getGetSettingsQueryKey, useListReinforcement, getListReinforcementQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RefreshCw, Table2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import ExportMenu from "./export-menu";

interface Props {
  element: Element;
}

export default function ElementBBS({ element }: Props) {
  const { data: bbs, isLoading } = useGetBBS(element.id, {
    query: { enabled: !!element.id, queryKey: getGetBBSQueryKey(element.id) }
  });
  
  const { data: settings } = useGetSettings({
    query: { queryKey: getGetSettingsQueryKey() },
  });
  const { data: bars } = useListReinforcement(element.id, {
    query: { enabled: !!element.id, queryKey: getListReinforcementQueryKey(element.id) },
  });
  const generateBBS = useGenerateBBS();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const handleGenerate = () => {
    generateBBS.mutate({ elementId: element.id }, {
      onSuccess: () => {
        toast({ title: "Success", description: "BBS Generated successfully" });
        queryClient.invalidateQueries({ queryKey: getGetBBSQueryKey(element.id) });
      },
      onError: () => toast({ title: "Error", description: "Failed to generate BBS", variant: "destructive" })
    });
  };

  const renderShapeSvg = (shapeCode: string, a?: number|null, b?: number|null, c?: number|null) => {
    const code = String(shapeCode ?? "").padStart(2, "0");
    const lbl = "fill-muted-foreground text-[7px] font-mono";
    const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 2.5, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };

    // Straight bar
    if (code === "00" || code === "01") {
      return (
        <svg viewBox="0 0 100 24" className="w-16 h-5">
          <line x1="8" y1="12" x2="92" y2="12" {...stroke} />
          <text x="50" y="22" textAnchor="middle" className={lbl}>A{a ? ` ${a}` : ""}</text>
        </svg>
      );
    }
    // Single 90° bend (L / tie)
    if (["11", "12", "13", "14", "15"].includes(code)) {
      return (
        <svg viewBox="0 0 80 56" className="w-12 h-9">
          <polyline points="10,10 70,10 70,46" {...stroke} />
          <text x="40" y="8" textAnchor="middle" className={lbl}>A</text>
          <text x="78" y="30" textAnchor="end" className={lbl}>B</text>
        </svg>
      );
    }
    // Two-bend crank / Z
    if (["21", "22", "23"].includes(code)) {
      return (
        <svg viewBox="0 0 90 56" className="w-14 h-9">
          <polyline points="8,12 60,12 60,44 84,44" {...stroke} />
          <text x="34" y="9" textAnchor="middle" className={lbl}>A</text>
          <text x="68" y="32" textAnchor="start" className={lbl}>B</text>
          <text x="72" y="54" textAnchor="middle" className={lbl}>C</text>
        </svg>
      );
    }
    // U-bar
    if (code === "25" || code === "26") {
      return (
        <svg viewBox="0 0 80 56" className="w-12 h-9">
          <polyline points="14,8 14,46 66,46 66,8" {...stroke} />
          <text x="8" y="30" textAnchor="end" className={lbl}>A</text>
          <text x="40" y="54" textAnchor="middle" className={lbl}>B</text>
        </svg>
      );
    }
    // Open three-bend shapes (matches backend A+B+C+D − 3·bend)
    if (["31", "32", "34", "35", "36", "41"].includes(code)) {
      return (
        <svg viewBox="0 0 90 64" className="w-14 h-10">
          <polyline points="8,16 8,52 60,52 60,16 84,16" {...stroke} />
          <text x="4" y="36" textAnchor="end" className={lbl}>A</text>
          <text x="34" y="62" textAnchor="middle" className={lbl}>B</text>
          <text x="64" y="36" textAnchor="start" className={lbl}>C</text>
        </svg>
      );
    }
    // Closed rectangular link / stirrup (matches backend perimeter + hooks)
    if (code === "33" || code === "51") {
      return (
        <svg viewBox="0 0 70 70" className="w-11 h-11">
          <rect x="12" y="12" width="46" height="46" rx="3" {...stroke} />
          {/* anchorage hook */}
          <polyline points="52,12 60,4" {...stroke} strokeWidth={2} />
          <text x="35" y="10" textAnchor="middle" className={lbl}>A</text>
          <text x="8" y="38" textAnchor="end" className={lbl}>B</text>
        </svg>
      );
    }
    // Circular ring / helix
    if (["60", "75", "98", "99"].includes(code)) {
      return (
        <svg viewBox="0 0 60 60" className="w-10 h-10">
          <circle cx="30" cy="30" r="22" {...stroke} />
          <text x="30" y="33" textAnchor="middle" className={lbl}>⌀A</text>
        </svg>
      );
    }
    return <span className="text-xs text-muted-foreground">SC:{code}</span>;
  };

  return (
    <Card className="h-full flex flex-col bg-card border-border shadow-sm overflow-hidden">
      <CardHeader className="flex flex-row items-center justify-between border-b border-border bg-muted/20">
        <div className="flex items-center gap-3">
          {settings?.companyLogo && (
            <img src={settings.companyLogo} alt="Company logo" className="h-9 w-9 object-contain rounded-sm border border-border bg-background" />
          )}
          <div>
            <CardTitle className="text-lg">Bar Bending Schedule</CardTitle>
            <p className="text-xs text-muted-foreground mt-1">
              {settings?.companyName ? `${settings.companyName} · ` : ""}Ref: BS 8666:2020
            </p>
          </div>
        </div>
        <div className="flex space-x-2">
          <Button variant="outline" size="sm" onClick={handleGenerate} disabled={generateBBS.isPending}>
            <RefreshCw className={`w-4 h-4 mr-2 ${generateBBS.isPending ? 'animate-spin' : ''}`} />
            Regenerate
          </Button>
          <ExportMenu element={element} bars={bars ?? []} bbs={bbs} settings={settings} />
        </div>
      </CardHeader>
      
      <CardContent className="p-0 flex-1 overflow-auto flex flex-col">
        {isLoading ? (
          <div className="p-6 space-y-4"><Skeleton className="h-8 w-full"/><Skeleton className="h-32 w-full"/></div>
        ) : bbs ? (
          <div className="flex flex-col h-full">
            <div className="flex-1 overflow-auto">
              <Table className="border-b border-border">
                <TableHeader className="bg-muted/80 sticky top-0 z-10 shadow-sm">
                  <TableRow className="border-b border-border">
                    <TableHead className="w-[80px] font-bold">Bar Mark</TableHead>
                    <TableHead className="w-[80px] font-bold">Zone</TableHead>
                    <TableHead className="w-[90px] font-bold">Bar Type</TableHead>
                    <TableHead className="w-[60px] font-bold">Dia</TableHead>
                    <TableHead className="w-[80px] font-bold text-center">Shape</TableHead>
                    <TableHead className="w-[100px] font-bold text-center">Shape Sketch</TableHead>
                    <TableHead className="w-[60px] font-bold text-right">Qty</TableHead>
                    <TableHead className="w-[60px] font-bold text-right">No.</TableHead>
                    <TableHead className="w-[60px] font-bold text-right">Total</TableHead>
                    <TableHead className="w-[100px] font-bold text-right">Length (mm)</TableHead>
                    <TableHead className="w-[80px] font-bold text-right">A</TableHead>
                    <TableHead className="w-[80px] font-bold text-right">B</TableHead>
                    <TableHead className="w-[80px] font-bold text-right">C</TableHead>
                    <TableHead className="w-[90px] font-bold text-right">Unit Wt (kg/m)</TableHead>
                    <TableHead className="w-[100px] font-bold text-right">Weight (kg)</TableHead>
                    <TableHead className="w-[160px] font-bold">Remarks</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {bbs.rows.map((row, i) => (
                    <TableRow key={i} className="hover:bg-muted/30">
                      <TableCell className="font-semibold">{row.barMark}</TableCell>
                      <TableCell className="text-muted-foreground text-xs">{row.element}</TableCell>
                      <TableCell className="text-xs capitalize">{(row.barType ?? "main").replace(/_/g, " ")}</TableCell>
                      <TableCell>T{row.diameter}</TableCell>
                      <TableCell className="text-center font-mono">{row.shapeCode}</TableCell>
                      <TableCell className="text-center flex justify-center text-primary">{renderShapeSvg(row.shapeCode, row.dimensionA, row.dimensionB, row.dimensionC)}</TableCell>
                      <TableCell className="text-right">{row.quantity}</TableCell>
                      <TableCell className="text-right">{row.noOfBars}</TableCell>
                      <TableCell className="text-right font-medium">{row.total}</TableCell>
                      <TableCell className="text-right font-mono">{row.cutLength}</TableCell>
                      <TableCell className="text-right text-muted-foreground">{row.dimensionA || '-'}</TableCell>
                      <TableCell className="text-right text-muted-foreground">{row.dimensionB || '-'}</TableCell>
                      <TableCell className="text-right text-muted-foreground">{row.dimensionC || '-'}</TableCell>
                      <TableCell className="text-right text-muted-foreground font-mono">{row.unitWeight?.toFixed(3) ?? '-'}</TableCell>
                      <TableCell className="text-right font-semibold text-primary">{row.totalWeight.toFixed(2)}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{row.remarks || '-'}</TableCell>
                    </TableRow>
                  ))}
                  {bbs.rows.length === 0 && (
                    <TableRow><TableCell colSpan={16} className="text-center py-12 text-muted-foreground">No reinforcement data to generate BBS.</TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
            
            {/* Footer Summary */}
            {bbs.rows.length > 0 && (
              <div className="bg-muted/20 border-t border-border p-4 flex flex-col md:flex-row justify-between items-center gap-4 shrink-0">
                <div className="flex gap-6 items-center flex-wrap">
                  <span className="text-sm font-bold text-muted-foreground">SUMMARY:</span>
                  {bbs.summary.byDiameter.map(s => (
                    <span key={s.diameter} className="text-sm border border-border px-2 py-1 rounded bg-background">
                      <span className="font-semibold text-foreground">T{s.diameter}:</span> <span className="text-primary font-mono">{s.totalWeight.toFixed(1)} kg</span>
                    </span>
                  ))}
                </div>
                <div className="bg-primary/10 border border-primary/20 px-6 py-2 rounded-lg text-right">
                  <span className="text-xs font-bold text-primary uppercase tracking-wider block">Total Sheet Weight</span>
                  <span className="text-2xl font-black text-primary tracking-tight">{bbs.summary.totalWeight.toFixed(2)} <span className="text-sm font-normal">kg</span></span>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center text-muted-foreground">
            <div className="text-center">
              <Table2 className="w-12 h-12 mx-auto mb-4 opacity-20" />
              <p>BBS not generated yet.</p>
              <Button onClick={handleGenerate} className="mt-4" disabled={generateBBS.isPending}>Generate Now</Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
