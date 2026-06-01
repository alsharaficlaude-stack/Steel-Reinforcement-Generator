import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { AlertTriangle, CheckCircle2, XCircle, Activity } from "lucide-react";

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
  if (maxExtentY > maxW) warnings.push({ level: "error", code: "OVER_WIDTH", message: `Width ${maxExtentY.toFixed(2)}m exceeds ${maxW}m road limit` });
  if (transportHeight > maxH) warnings.push({ level: "error", code: "OVER_HEIGHT", message: `Height ${transportHeight.toFixed(2)}m exceeds ${maxH}m limit` });
  if (maxExtentX > trailer.trailerLength + overhang + 0.001) warnings.push({ level: "error", code: "OVER_LENGTH", message: `Load extends beyond trailer + overhang` });
  const cgXFrac = cgX / trailer.trailerLength;
  if (cgXFrac < 0.3 || cgXFrac > 0.7) warnings.push({ level: "warning", code: "CG_LONG", message: `Longitudinal CG outside middle 40%` });
  if (Math.abs(cgY - trailer.trailerWidth / 2) > trailer.trailerWidth * 0.12) warnings.push({ level: "warning", code: "CG_LAT", message: `Lateral CG offset from centreline` });

  for (let i = 0; i < placements.length; i++) {
    for (let j = i + 1; j < placements.length; j++) {
      const a = placements[i]; const b = placements[j];
      const ea = effectiveDims(a); const eb = effectiveDims(b);
      if (Math.abs(a.z - b.z) < 0.05) {
        if (a.x < b.x + eb.length - 0.02 && a.x + ea.length > b.x + 0.02 &&
            a.y < b.y + eb.width - 0.02 && a.y + ea.width > b.y + 0.02) {
          warnings.push({ level: "error", code: "OVERLAP", message: `Elements overlap` });
          i = placements.length; break;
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

  const Stat = ({ label, value, unit }: { label: string; value: string | number; unit?: string }) => (
    <div className="flex items-center justify-between py-1.5 border-b border-border/40 last:border-0">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-xs font-mono font-medium">{value}{unit ? ` ${unit}` : ""}</span>
    </div>
  );

  return (
    <div className="space-y-4 text-sm">
      <div className="flex items-center gap-2">
        {checks.safeForTransport ? (
          <Badge className="gap-1.5 bg-emerald-500/15 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/15">
            <CheckCircle2 className="w-3.5 h-3.5" /> Safe to Transport
          </Badge>
        ) : (
          <Badge className="gap-1.5 bg-destructive/15 text-destructive border-destructive/30 hover:bg-destructive/15">
            <XCircle className="w-3.5 h-3.5" /> Issues Found
          </Badge>
        )}
      </div>

      <div className="space-y-1">
        <div className="flex justify-between text-xs mb-1">
          <span className="text-muted-foreground">Payload</span>
          <span className="font-mono">{checks.totalWeightTonnes}t / {trailer.maxPayload}t</span>
        </div>
        <Progress value={payloadPct} className={payloadPct > 100 ? "bg-destructive/20" : ""} />
        <div className="text-xs text-right text-muted-foreground">{payloadPct}% used</div>
      </div>

      <div className="space-y-0">
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1.5 flex items-center gap-1.5">
          <Activity className="w-3.5 h-3.5" /> Calculations
        </p>
        <Stat label="Total Load" value={checks.totalWeightTonnes} unit="t" />
        <Stat label="Utilization" value={`${checks.trailerUtilizationPct}%`} />
        <Stat label="CG (from front)" value={`${checks.cgX}m`} />
        <Stat label="CG Lateral Offset" value={`${Math.abs(checks.cgY - trailer.trailerWidth / 2).toFixed(2)}m`} />
        <Stat label="Front Axle" value={checks.frontAxleLoadTonnes} unit="t" />
        <Stat label="Rear Axle" value={checks.rearAxleLoadTonnes} unit="t" />
        <Stat label="Transport Width" value={checks.transportWidthM} unit="m" />
        <Stat label="Transport Height" value={checks.transportHeightM} unit="m" />
        <Stat label="Transport Length" value={checks.transportLengthM} unit="m" />
      </div>

      {checks.warnings.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Warnings</p>
          {checks.warnings.map((w, i) => (
            <div key={i} className={`flex items-start gap-2 rounded-md px-2.5 py-2 text-xs ${w.level === "error" ? "bg-destructive/10 text-destructive" : "bg-amber-500/10 text-amber-400"}`}>
              {w.level === "error" ? <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" /> : <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
              <span>{w.message}</span>
            </div>
          ))}
        </div>
      )}

      {placements.length === 0 && (
        <p className="text-xs text-muted-foreground text-center py-2">
          Add elements to see transport calculations
        </p>
      )}
    </div>
  );
}
