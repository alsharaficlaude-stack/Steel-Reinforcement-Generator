import { Element, useGetBBS, useGenerateBBS, getGetBBSQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RefreshCw, FileDown, Table2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";

interface Props {
  element: Element;
}

export default function ElementBBS({ element }: Props) {
  const { data: bbs, isLoading } = useGetBBS(element.id, {
    query: { enabled: !!element.id, queryKey: getGetBBSQueryKey(element.id) }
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
    if (shapeCode === '00') {
      return <svg viewBox="0 0 100 20" className="w-16 h-4"><line x1="10" y1="10" x2="90" y2="10" stroke="currentColor" strokeWidth="2"/></svg>;
    }
    if (shapeCode === '21') {
      return <svg viewBox="0 0 100 40" className="w-16 h-8"><polyline points="10,10 90,10 90,30" fill="none" stroke="currentColor" strokeWidth="2"/></svg>;
    }
    if (shapeCode === '51') {
      return <svg viewBox="0 0 100 100" className="w-12 h-12"><rect x="10" y="10" width="80" height="80" fill="none" stroke="currentColor" strokeWidth="2"/></svg>;
    }
    return <span className="text-xs text-muted-foreground">SC:{shapeCode}</span>;
  };

  return (
    <Card className="h-full flex flex-col bg-card border-border shadow-sm overflow-hidden">
      <CardHeader className="flex flex-row items-center justify-between border-b border-border bg-muted/20">
        <div>
          <CardTitle className="text-lg">Bar Bending Schedule</CardTitle>
          <p className="text-xs text-muted-foreground mt-1">Ref: BS 8666:2020</p>
        </div>
        <div className="flex space-x-2">
          <Button variant="outline" size="sm" onClick={handleGenerate} disabled={generateBBS.isPending}>
            <RefreshCw className={`w-4 h-4 mr-2 ${generateBBS.isPending ? 'animate-spin' : ''}`} />
            Regenerate
          </Button>
          <Button size="sm">
            <FileDown className="w-4 h-4 mr-2" />
            Export PDF
          </Button>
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
                    <TableHead className="w-[100px] font-bold text-right">Weight (kg)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {bbs.rows.map((row, i) => (
                    <TableRow key={i} className="hover:bg-muted/30">
                      <TableCell className="font-semibold">{row.barMark}</TableCell>
                      <TableCell className="text-muted-foreground text-xs">{row.element}</TableCell>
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
                      <TableCell className="text-right font-semibold text-primary">{row.totalWeight.toFixed(2)}</TableCell>
                    </TableRow>
                  ))}
                  {bbs.rows.length === 0 && (
                    <TableRow><TableCell colSpan={13} className="text-center py-12 text-muted-foreground">No reinforcement data to generate BBS.</TableCell></TableRow>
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
