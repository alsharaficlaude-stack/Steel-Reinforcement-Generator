import { useState } from "react";
import {
  Element,
  ReinforcementBar,
  BBSResult,
  Settings,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FileDown, FileText, Sheet, FileJson, PenTool, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { computeDrawingModel } from "@/lib/drawing/geometry";
import { buildDrawingDxf } from "@/lib/drawing/dxf";
import { downloadText, safeFileName } from "@/lib/drawing/download";
import {
  exportBbsCsv,
  exportBbsExcel,
  exportReinforcementJson,
} from "@/lib/drawing/bbs-export";
import { exportProductionPdf } from "@/lib/drawing/pdf";

interface Props {
  element: Element;
  bars: ReinforcementBar[];
  bbs?: BBSResult;
  settings?: Settings;
  size?: "sm" | "default";
  // Drawing scale denominator (1:scale). Omit to auto-pick.
  scale?: number;
}

export default function ExportMenu({ element, bars, bbs, settings, size = "sm", scale }: Props) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  const guardBbs = (): BBSResult | null => {
    if (!bbs || bbs.rows.length === 0) {
      toast({
        title: "No BBS data",
        description: "Generate the Bar Bending Schedule first.",
        variant: "destructive",
      });
      return null;
    }
    return bbs;
  };

  const handlePdf = async () => {
    setBusy(true);
    try {
      await exportProductionPdf(element, bars, bbs, settings, scale);
      toast({ title: "Exported", description: "Production drawing PDF downloaded." });
    } catch (e) {
      toast({
        title: "Export failed",
        description: e instanceof Error ? e.message : "Could not generate PDF.",
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDxf = () => {
    const model = computeDrawingModel(element, bars);
    downloadText(
      buildDrawingDxf(model),
      `drawing_${safeFileName(element.name)}.dxf`,
      "application/dxf",
    );
    toast({ title: "Exported", description: "DXF reinforcement drawing downloaded." });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size={size} disabled={busy} className="bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm">
          {busy ? (
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          ) : (
            <FileDown className="w-4 h-4 mr-2" />
          )}
          Export
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56 bg-card border border-border/50 shadow-lg">
        <DropdownMenuLabel className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Drawings</DropdownMenuLabel>
        <DropdownMenuItem onClick={handlePdf} disabled={busy} className="cursor-pointer hover:bg-muted/50 focus:bg-muted/50 transition-colors">
          <FileText className="w-4 h-4 mr-2 text-primary/70" /> Production Drawing (PDF)
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handleDxf} className="cursor-pointer hover:bg-muted/50 focus:bg-muted/50 transition-colors">
          <PenTool className="w-4 h-4 mr-2 text-primary/70" /> Reinforcement (DXF)
        </DropdownMenuItem>
        <DropdownMenuSeparator className="bg-border/30" />
        <DropdownMenuLabel className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Bar Bending Schedule</DropdownMenuLabel>
        <DropdownMenuItem
          onClick={async () => {
            const b = guardBbs();
            if (b) await exportBbsExcel(b, element, settings);
          }}
          className="cursor-pointer hover:bg-muted/50 focus:bg-muted/50 transition-colors"
        >
          <Sheet className="w-4 h-4 mr-2 text-emerald-500/70" /> BBS (Excel)
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => {
            const b = guardBbs();
            if (b) exportBbsCsv(b, element, settings);
          }}
          className="cursor-pointer hover:bg-muted/50 focus:bg-muted/50 transition-colors"
        >
          <Sheet className="w-4 h-4 mr-2 text-blue-500/70" /> BBS (CSV)
        </DropdownMenuItem>
        <DropdownMenuSeparator className="bg-border/30" />
        <DropdownMenuLabel className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Data</DropdownMenuLabel>
        <DropdownMenuItem onClick={() => exportReinforcementJson(element, bars, bbs)} className="cursor-pointer hover:bg-muted/50 focus:bg-muted/50 transition-colors">
          <FileJson className="w-4 h-4 mr-2 text-amber-500/70" /> Reinforcement (JSON)
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
