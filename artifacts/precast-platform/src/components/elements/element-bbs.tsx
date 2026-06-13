import { Element, useGetBBS, useGenerateBBS, getGetBBSQueryKey, useGetSettings, getGetSettingsQueryKey, useListReinforcement, getListReinforcementQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RefreshCw, Table2, Sigma } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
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
    const lbl = "fill-muted-foreground text-[8px] font-mono";
    const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };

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
    return <span className="text-[10px] text-muted-foreground font-mono">SC:{code}</span>;
  };

  return (
    <Card className="h-full flex flex-col bg-card/40 backdrop-blur-sm border-border/50 shadow-sm overflow-hidden">
      <CardHeader className="flex flex-row items-center justify-between border-b border-border/30 bg-muted/10 pb-4">
        <div className="flex items-center gap-4">
          {settings?.companyLogo && (
            <img src={settings.companyLogo} alt="Company logo" className="h-10 w-10 object-contain rounded border border-border/60 bg-background/80 p-1" />
          )}
          <div>
            <CardTitle className="text-lg">Bar Bending Schedule</CardTitle>
            <CardDescription className="font-mono text-xs mt-1">
              {settings?.companyName ? `${settings.companyName} · ` : ""}REF: BS 8666:2020
            </CardDescription>
          </div>
        </div>
        <div className="flex space-x-2">
          <Button variant="outline" size="sm" onClick={handleGenerate} disabled={generateBBS.isPending} className="bg-background/50">
            <RefreshCw className={`w-3.5 h-3.5 mr-2 ${generateBBS.isPending ? 'animate-spin' : ''}`} />
            Compile BBS
          </Button>
          <ExportMenu element={element} bars={bars ?? []} bbs={bbs} settings={settings} />
        </div>
      </CardHeader>
      
      <CardContent className="p-0 flex-1 overflow-auto flex flex-col">
        {isLoading ? (
          <div className="p-6 space-y-4">
            <Skeleton className="h-10 w-full rounded-md"/>
            <Skeleton className="h-[200px] w-full rounded-md"/>
          </div>
        ) : bbs ? (
          <div className="flex flex-col h-full">
            <div className="flex-1 overflow-auto">
              <Table>
                <TableHeader className="bg-muted/30 sticky top-0 z-10 backdrop-blur-md shadow-sm">
                  <TableRow className="border-b border-border/30 hover:bg-transparent">
                    <TableHead className="w-[70px] text-[10px] uppercase tracking-wider font-semibold">Mark</TableHead>
                    <TableHead className="w-[70px] text-[10px] uppercase tracking-wider font-semibold">Zone</TableHead>
                    <TableHead className="w-[80px] text-[10px] uppercase tracking-wider font-semibold">Type</TableHead>
                    <TableHead className="w-[50px] text-[10px] uppercase tracking-wider font-semibold">Dia</TableHead>
                    <TableHead className="w-[60px] text-[10px] uppercase tracking-wider font-semibold text-center">Shape</TableHead>
                    <TableHead className="w-[110px] text-[10px] uppercase tracking-wider font-semibold text-center">Sketch</TableHead>
                    <TableHead className="w-[50px] text-[10px] uppercase tracking-wider font-semibold text-right">Qty</TableHead>
                    <TableHead className="w-[50px] text-[10px] uppercase tracking-wider font-semibold text-right">No.</TableHead>
                    <TableHead className="w-[50px] text-[10px] uppercase tracking-wider font-semibold text-right">Total</TableHead>
                    <TableHead className="w-[80px] text-[10px] uppercase tracking-wider font-semibold text-right">Len (mm)</TableHead>
                    <TableHead className="w-[60px] text-[10px] uppercase tracking-wider font-semibold text-right text-muted-foreground">A</TableHead>
                    <TableHead className="w-[60px] text-[10px] uppercase tracking-wider font-semibold text-right text-muted-foreground">B</TableHead>
                    <TableHead className="w-[60px] text-[10px] uppercase tracking-wider font-semibold text-right text-muted-foreground">C</TableHead>
                    <TableHead className="w-[70px] text-[10px] uppercase tracking-wider font-semibold text-right">Wt/m</TableHead>
                    <TableHead className="w-[80px] text-[10px] uppercase tracking-wider font-semibold text-right text-primary">Wt (kg)</TableHead>
                    <TableHead className="w-[120px] text-[10px] uppercase tracking-wider font-semibold">Remarks</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {bbs.rows.map((row, i) => (
                    <motion.tr 
                      key={i} 
                      className="hover:bg-muted/20 border-b border-border/30 transition-colors"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.02, type: "spring", stiffness: 300, damping: 24 }}
                    >
                      <TableCell className="font-mono font-semibold text-sm">{row.barMark}</TableCell>
                      <TableCell className="text-muted-foreground text-xs truncate max-w-[80px]" title={row.element}>{row.element}</TableCell>
                      <TableCell className="text-[10px] uppercase tracking-wider font-medium text-muted-foreground">{(row.barType ?? "main").replace(/_/g, " ")}</TableCell>
                      <TableCell className="font-mono text-sm">T{row.diameter}</TableCell>
                      <TableCell className="text-center font-mono text-xs">{row.shapeCode}</TableCell>
                      <TableCell className="text-center flex justify-center text-primary/80 py-1">{renderShapeSvg(row.shapeCode, row.dimensionA, row.dimensionB, row.dimensionC)}</TableCell>
                      <TableCell className="text-right font-mono text-xs">{row.quantity}</TableCell>
                      <TableCell className="text-right font-mono text-xs">{row.noOfBars}</TableCell>
                      <TableCell className="text-right font-mono font-medium text-sm">{row.total}</TableCell>
                      <TableCell className="text-right font-mono text-xs">{row.cutLength}</TableCell>
                      <TableCell className="text-right font-mono text-xs text-muted-foreground/70">{row.dimensionA || '-'}</TableCell>
                      <TableCell className="text-right font-mono text-xs text-muted-foreground/70">{row.dimensionB || '-'}</TableCell>
                      <TableCell className="text-right font-mono text-xs text-muted-foreground/70">{row.dimensionC || '-'}</TableCell>
                      <TableCell className="text-right text-muted-foreground font-mono text-xs">{row.unitWeight?.toFixed(3) ?? '-'}</TableCell>
                      <TableCell className="text-right font-mono font-semibold text-primary">{row.totalWeight.toFixed(2)}</TableCell>
                      <TableCell className="text-xs text-muted-foreground truncate max-w-[120px]" title={row.remarks ?? ""}>{row.remarks || '-'}</TableCell>
                    </motion.tr>
                  ))}
                  {bbs.rows.length === 0 && (
                    <TableRow><TableCell colSpan={16} className="text-center py-16 text-muted-foreground border-b-0">
                      <Table2 className="w-8 h-8 mx-auto mb-3 opacity-20" />
                      <p className="text-sm">No reinforcement data to generate BBS.</p>
                    </TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
            
            {/* Footer Summary */}
            {bbs.rows.length > 0 && (
              <div className="bg-muted/10 border-t border-border/30 p-5 flex flex-col md:flex-row justify-between items-center gap-6 shrink-0 backdrop-blur-sm">
                <div className="flex gap-3 items-center flex-wrap flex-1">
                  <div className="flex items-center text-xs font-semibold uppercase tracking-wider text-muted-foreground mr-2">
                    <Sigma className="w-4 h-4 mr-1.5 opacity-70" /> Breakdowns
                  </div>
                  {bbs.summary.byDiameter.map(s => (
                    <div key={s.diameter} className="flex items-center text-xs border border-border/50 px-2 py-1 rounded bg-background/50 shadow-sm">
                      <span className="font-semibold text-foreground mr-1.5">T{s.diameter}</span> 
                      <span className="text-muted-foreground font-mono">{s.totalWeight.toFixed(1)} kg</span>
                    </div>
                  ))}
                </div>
                <div className="bg-primary/5 border border-primary/20 px-6 py-3 rounded-xl text-right shadow-sm flex flex-col min-w-[180px]">
                  <span className="text-[10px] font-bold text-primary/80 uppercase tracking-widest block mb-0.5">Total Element Steel</span>
                  <span className="text-2xl font-mono font-bold text-primary tracking-tight">{bbs.summary.totalWeight.toFixed(2)} <span className="text-xs font-sans font-medium text-primary/70">kg</span></span>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center text-muted-foreground p-12">
            <div className="text-center max-w-sm">
              <Table2 className="w-12 h-12 mx-auto mb-4 opacity-20" />
              <h3 className="text-lg font-medium text-foreground mb-1">BBS Not Compiled</h3>
              <p className="text-sm mb-6">The schedule must be generated based on current reinforcement data.</p>
              <Button onClick={handleGenerate} disabled={generateBBS.isPending} className="shadow-sm">
                {generateBBS.isPending ? "Compiling..." : "Compile Now"}
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
