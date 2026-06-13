import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { AlertTriangle, CheckCircle2, XCircle, Activity, Info } from "lucide-react";

type PlacedElement = {
  id: string;
  dims: { length: number; width: number; height: number; weightTonnes: number };
  x: number;
  y: number;
  z: number;
  rotationDeg: number;
};

type TrailerConfig = {
  trailerLength: number;
  trailerWidth: number;
  deckHeight: number;
  maxPayload: number;
  numAxles: number;
  maxTransportHeight?: number;
  maxTransportWidth?: number;
  frontOverhang?: number;
  rearOverhang?: number;
};

type Warning = { level: "warning" | "error"; code: string; message: string };

function effectiveDims(el: PlacedElement) {
  const rotated = el.rotationDeg === 90 || el.rotationDeg === 270;
  return {
    length: rotated ? el.dims.width : el.dims.length,
    width: rotated ? el.dims.length : el.dims.width,
  };
}

function calcChecks(trailer: TrailerConfig, placements: PlacedElement[]) {
  if (placements.length === 0) {
    return {
      totalWeightTonnes: 0, cgX: trailer.trailerLength / 2, cgY: trailer.trailerWidth / 2,
      frontAxleLoadTonnes: 0, rearAxleLoadTonnes: 0, trailerUtilizationPct: 0,
      transportWidthM: 0, transportHeightM: trailer.deckHeight, transportLengthM: 0,
      warnings: [] as Warning[], safeForTransport: true,
    };
  }

  let totalWeight = 0, weightedX = 0, weightedY = 0;
  let maxExtentX = 0, maxExtentY = 0, maxLoadH = 0, totalFootprint = 0;

  for (const el of placements) {
    const ed = effectiveDims(el);
    totalWeight += el.dims.weightTonnes;
    weightedX += (el.x + ed.length / 2) * el.dims.weightTonnes;
    weightedY += (el.y + ed.width / 2) * el.dims.weightTonnes;
    maxExtentX = Math.max(maxExtentX, el.x + ed.length);
    maxExtentY = Math.max(maxExtentY, el.y + ed.width);
    maxLoadH = Math.max(maxLoadH, el.z + el.dims.height);
    totalFootprint += ed.length * ed.width;
  }

  const cgX = totalWeight > 0 ? weightedX / totalWeight : trailer.trailerLength / 2;
  const cgY = totalWeight > 0 ? weightedY / totalWeight : trailer.trailerWidth / 2;
  const rearAxle = totalWeight > 0 ? (cgX / trailer.trailerLength) * totalWeight : 0;
  const frontAxle = totalWeight - rearAxle;
  const trailerArea = trailer.trailerLength * trailer.trailerWidth;
  const utilizationPct = trailerArea > 0 ? Math.min(100, Math.round((totalFootprint / trailerArea) * 100)) : 0;
  const transportHeight = trailer.deckHeight + maxLoadH;
  const warnings: Warning[] = [];
  const maxH = trailer.maxTransportHeight ?? 4.5;
  const maxW = trailer.maxTransportWidth ?? 2.55;
  const overhang = (trailer.frontOverhang ?? 0) + (trailer.rearOverhang ?? 0);

  if (totalWeight > trailer.maxPayload) warnings.push({ level: "error", code: "OVERWEIGHT", message: `${totalWeight.toFixed(1)}t exceeds ${trailer.maxPayload}t capacity` });
  if (maxExtentY > maxW) warnings.push({ level: "error", code: "OVER_WIDTH", message: `Width ${maxExtentY.toFixed(2)}m exceeds ${maxW}m limit` });
  if (transportHeight > maxH) warnings.push({ level: "error", code: "OVER_HEIGHT", message: `Height ${transportHeight.toFixed(2)}m exceeds ${maxH}m limit` });
  if (maxExtentX > trailer.trailerLength + overhang + 0.001) warnings.push({ level: "error", code: "OVER_LENGTH", message: `Load extends beyond allowable overhang` });
  
  const cgXFrac = cgX / trailer.trailerLength;
  if (cgXFrac < 0.3 || cgXFrac > 0.7) warnings.push({ level: "warning", code: "CG_LONG", message: `Longitudinal CG outside middle 40% (${(cgXFrac*100).toFixed(0)}%)` });
  if (Math.abs(cgY - trailer.trailerWidth / 2) > trailer.trailerWidth * 0.12) warnings.push({ level: "warning", code: "CG_LAT", message: `Lateral CG offset from centreline` });

  // Collision detection (simplified bounding box)
  for (let i = 0; i < placements.length; i++) {
    for (let j = i + 1; j < placements.length; j++) {
      const a = placements[i]; const b = placements[j];
      const ea = effectiveDims(a); const eb = effectiveDims(b);
      // If they are on the same Z plane roughly
      if (Math.abs(a.z - b.z) < 0.05) {
        if (a.x < b.x + eb.length - 0.02 && a.x + ea.length > b.x + 0.02 &&
            a.y < b.y + eb.width - 0.02 && a.y + ea.width > b.y + 0.02) {
          warnings.push({ level: "error", code: "OVERLAP", message: `Elements are physically overlapping` });
          i = placements.length; break; // break both loops
        }
      }
    }
  }

  return {
    totalWeightTonnes: Math.round(totalWeight * 100) / 100,
    cgX: Math.round(cgX * 100) / 100,
    cgY: Math.round(cgY * 100) / 100,
    frontAxleLoadTonnes: Math.round(frontAxle * 100) / 100,
    rearAxleLoadTonnes: Math.round(rearAxle * 100) / 100,
    trailerUtilizationPct: utilizationPct,
    transportWidthM: Math.round(maxExtentY * 100) / 100,
    transportHeightM: Math.round(transportHeight * 100) / 100,
    transportLengthM: Math.round(maxExtentX * 100) / 100,
    warnings,
    safeForTransport: warnings.filter((w) => w.level === "error").length === 0,
  };
}

interface Props {
  trailer: TrailerConfig;
  placements: PlacedElement[];
}

export function TransportChecksPanel({ trailer, placements }: Props) {
  const checks = calcChecks(trailer, placements);
  const payloadPct = trailer.maxPayload > 0 ? Math.min(100, Math.round((checks.totalWeightTonnes / trailer.maxPayload) * 100)) : 0;

  const Stat = ({ label, value, unit, highlight = false }: { label: string; value: string | number; unit?: string; highlight?: boolean }) => (
    <div className={`flex items-center justify-between py-2 border-b border-border/40 last:border-0 ${highlight ? 'text-primary font-medium' : ''}`}>
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={`text-xs font-mono ${highlight ? 'font-bold' : 'font-medium'}`}>{value}{unit ? ` ${unit}` : ""}</span>
    </div>
  );

  return (
    <div className="space-y-6 text-sm">
      <div className="flex flex-col gap-3">
        {placements.length > 0 ? (
          checks.safeForTransport ? (
            <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-md p-3 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-emerald-500">Safe for Transport</p>
                <p className="text-xs text-emerald-500/80 mt-0.5">All compliance checks passed.</p>
              </div>
            </div>
          ) : (
            <div className="bg-destructive/10 border border-destructive/20 rounded-md p-3 flex items-start gap-3">
              <XCircle className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-destructive">Transport Violation</p>
                <p className="text-xs text-destructive/80 mt-0.5">Critical issues found in current arrangement.</p>
              </div>
            </div>
          )
        ) : (
          <div className="bg-muted/40 border border-border/50 rounded-md p-3 flex items-center gap-3">
            <Info className="w-5 h-5 text-muted-foreground shrink-0" />
            <p className="text-xs text-muted-foreground">Trailer empty. Add elements to begin analysis.</p>
          </div>
        )}

        {checks.warnings.length > 0 && (
          <div className="space-y-2 mt-1">
            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Active Alerts</p>
            <div className="space-y-1.5">
              {checks.warnings.map((w, i) => (
                <div key={i} className={`flex items-start gap-2.5 rounded border px-3 py-2 text-xs ${w.level === "error" ? "bg-destructive/5 border-destructive/20 text-destructive" : "bg-amber-500/5 border-amber-500/20 text-amber-500"}`}>
                  {w.level === "error" ? <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" /> : <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
                  <span className="leading-snug">{w.message}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="space-y-2 bg-background/50 rounded-md border border-border/50 p-3">
        <div className="flex justify-between items-end mb-1.5">
          <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Payload Utilization</span>
          <span className="font-mono text-xs font-bold">{checks.totalWeightTonnes}t / {trailer.maxPayload}t</span>
        </div>
        <Progress 
          value={payloadPct} 
          className={`h-2.5 ${payloadPct > 100 ? "bg-destructive/20" : "bg-muted"}`} 
          indicatorClassName={payloadPct > 100 ? "bg-destructive" : payloadPct > 85 ? "bg-amber-500" : "bg-primary"}
        />
        <div className="flex justify-between items-center mt-1">
          <span className="text-[10px] text-muted-foreground">Volume efficiency: {checks.trailerUtilizationPct}%</span>
          <span className={`text-[10px] font-mono font-medium ${payloadPct > 100 ? 'text-destructive' : 'text-muted-foreground'}`}>{payloadPct}% used</span>
        </div>
      </div>

      <div className="space-y-0 bg-background/30 rounded-md border border-border/40 p-1 px-3">
        <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider pt-2 pb-1 flex items-center gap-1.5">
          <Activity className="w-3 h-3" /> Mass Distribution
        </p>
        <Stat label="Total Mass" value={checks.totalWeightTonnes} unit="t" highlight={checks.totalWeightTonnes > 0} />
        <Stat label="Front Axle Bias" value={checks.frontAxleLoadTonnes} unit="t" />
        <Stat label="Rear Axle Bias" value={checks.rearAxleLoadTonnes} unit="t" />
        <Stat label="Center of Gravity X" value={checks.cgX} unit="m" />
        <Stat label="Center of Gravity Y" value={Math.abs(checks.cgY - trailer.trailerWidth / 2).toFixed(2)} unit="m offset" />
      </div>

      <div className="space-y-0 bg-background/30 rounded-md border border-border/40 p-1 px-3">
        <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider pt-2 pb-1">Bounding Volume</p>
        <Stat label="Transport Length" value={checks.transportLengthM} unit="m" />
        <Stat label="Transport Width" value={checks.transportWidthM} unit="m" />
        <Stat label="Transport Height" value={checks.transportHeightM} unit="m" />
      </div>
    </div>
  );
}
