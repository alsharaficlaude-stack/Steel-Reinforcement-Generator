import * as THREE from "three";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { Component, useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  Element,
  EmbeddedItem,
  useGetMaterialTakeoff,
  getGetMaterialTakeoffQueryKey,
  useListReinforcement,
  getListReinforcementQueryKey,
  useListEmbeddedItems,
  getListEmbeddedItemsQueryKey,
} from "@workspace/api-client-react";
import { getOpenings } from "@/lib/openings";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

function canUseWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(
      window.WebGLRenderingContext &&
      (c.getContext("webgl") || c.getContext("experimental-webgl"))
    );
  } catch {
    return false;
  }
}

class WebGLErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { failed: false };
  }
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) return <Viewer3DFallback />;
    return this.props.children;
  }
}

function Viewer3DFallback() {
  return (
    <div className="flex-1 bg-slate-950 flex items-center justify-center text-center p-8">
      <div className="space-y-2">
        <p className="text-muted-foreground text-sm">3D viewer requires WebGL.</p>
        <p className="text-xs text-muted-foreground/60">Enable hardware acceleration in your browser settings.</p>
      </div>
    </div>
  );
}

interface Props {
  element: Element;
}

type Dims = Record<string, unknown>;
type Bar = { barType?: string | null; shapeCode?: string; zone?: string | null; quantity?: number; dimensionA?: number | null; dimensionB?: number | null; };

// Independent visibility toggles, one per reinforcement component group.
type Vis = {
  concrete: boolean;
  main: boolean;
  rings: boolean;
  base: boolean;
  nib: boolean;
  openings: boolean;
  lifting: boolean;
  embedded: boolean;
};

function num(dims: Dims, key: string, fallback = 0) {
  return Number(dims[key] ?? fallback);
}

function getScale(dims: Dims): number {
  const vals = Object.values(dims).filter((v): v is number => typeof v === "number" && v > 50);
  if (vals.length === 0) return 0.001;
  return 4 / Math.max(...vals);
}

const concreteColor = "#8892b0";
const ringBarColor = "#3b82f6";   // rings / links / stirrups
const mainBarColor = "#f97316";   // main / vertical / longitudinal
const baseBarColor = "#22c55e";   // base-slab steel
const nibBarColor = "#a855f7";    // shear-nib steel
const openingBarColor = "#ec4899"; // opening trimmer steel
const liftingBarColor = "#eab308"; // lifting steel
const embeddedColor = "#06b6d4";   // embedded items
const barSz = 0.006;

// Visual group metadata — single source for toggles + legend.
const GROUPS: { key: keyof Vis; label: string; color: string }[] = [
  { key: "concrete", label: "Concrete", color: concreteColor },
  { key: "main", label: "Main Bars", color: mainBarColor },
  { key: "rings", label: "Rings", color: ringBarColor },
  { key: "base", label: "Base Steel", color: baseBarColor },
  { key: "nib", label: "Nib Steel", color: nibBarColor },
  { key: "openings", label: "Openings", color: openingBarColor },
  { key: "lifting", label: "Lifting Steel", color: liftingBarColor },
  { key: "embedded", label: "Embedded", color: embeddedColor },
];

// Parse a cage index from a bar's zone label (e.g. "CAGE 2 CIRCUMFERENTIAL").
function cageIndexOf(zone?: string | null): number {
  const m = /CAGE\s+(\d+)/i.exec(zone ?? "");
  return m ? Number(m[1]) : 1;
}

// Quantity of the first bar whose zone exactly matches, clamped for rendering.
function qtyOfZone(bars: Bar[], zone: string, fb: number, cap: number): number {
  const b = bars.find((x) => x.zone === zone);
  return Math.min(b?.quantity ?? fb, cap);
}

// --- Reinforcement fabric/mesh ---
// Renders a standard reinforcement mesh: bars running in two perpendicular
// in-plane directions that cross and overlap, duplicated on the near AND far
// faces (two layers) like real welded fabric / a slab top+bottom mat.
// `axis` is the through-thickness normal: "y" for horizontal slabs (plane X-Z),
// "z" for vertical panels/walls (plane X-Y). `showA`/`showB` gate each direction.
function RebarMesh({
  axis,
  halfA,
  halfB,
  t,
  c,
  aQty,
  bQty,
  aColor = mainBarColor,
  bColor = ringBarColor,
  r = barSz * 0.85,
  showA = true,
  showB = true,
}: {
  axis: "y" | "z";
  halfA: number; // in-plane half-extent of axis A (X)
  halfB: number; // in-plane half-extent of axis B (Z when axis="y", Y when axis="z")
  t: number; // full thickness along the normal
  c: number; // cover + bar offset
  aQty: number; // number of bars oriented along A (spread across B)
  bQty: number; // number of bars oriented along B (spread across A)
  aColor?: string;
  bColor?: string;
  r?: number;
  showA?: boolean;
  showB?: boolean;
}) {
  const off = t / 2 - c;
  const lenA = Math.max(2 * halfA - 2 * c, 0);
  const lenB = Math.max(2 * halfB - 2 * c, 0);
  const lin = (i: number, n: number, half: number) =>
    n <= 1 ? 0 : -half + c + ((2 * half - 2 * c) / (n - 1)) * i;
  // Two layers (top + bottom faces) when the section is thick enough to hold
  // both mats with cover; otherwise a single central mesh.
  const faces = t > 4 * c ? [-off, off] : [0];

  return (
    <>
      {faces.map((fo, li) => (
        <group key={`layer${li}`}>
          {/* bars running along A (X), spread across B */}
          {showA && Array.from({ length: aQty }).map((_, i) => {
            const b = lin(i, aQty, halfB);
            const pos: [number, number, number] = axis === "y" ? [0, fo, b] : [0, b, fo];
            return (
              <mesh key={`a${li}-${i}`} position={pos} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[r, r, lenA, 6]} />
                <meshStandardMaterial color={aColor} />
              </mesh>
            );
          })}
          {/* bars running along B, spread across A (X) */}
          {showB && Array.from({ length: bQty }).map((_, i) => {
            const a = lin(i, bQty, halfA);
            const pos: [number, number, number] = axis === "y" ? [a, fo, 0] : [a, 0, fo];
            const rot: [number, number, number] = axis === "y" ? [Math.PI / 2, 0, 0] : [0, 0, 0];
            return (
              <mesh key={`b${li}-${i}`} position={pos} rotation={rot}>
                <cylinderGeometry args={[r, r, lenB, 6]} />
                <meshStandardMaterial color={bColor} />
              </mesh>
            );
          })}
        </group>
      ))}
    </>
  );
}

// --- Hollow cylinder (pipes, jacking pipes) — horizontal along X ---
function PipeModel({ dims, bars, sc, vis }: { dims: Dims; bars: Bar[]; sc: number; vis: Vis }) {
  const OD = num(dims, "externalDiameter", 765) * sc;
  const ID = num(dims, "internalDiameter", 500) * sc;
  const L  = num(dims, "length", 3000) * sc;
  const outerR = OD / 2;
  const innerR = ID / 2;
  const midR   = (outerR + innerR) / 2;

  const circBars = bars.filter(b => b.barType === "circular" || b.shapeCode === "60");
  const longBars = bars.filter(b => b.barType === "main" || b.shapeCode === "00");

  // Group reinforcement into discrete cages so double/triple cages each render
  // at their own radius (derived from the bar's mean diameter, dimensionA).
  const cages = useMemo(() => {
    const map = new Map<number, { radius: number; ringQty: number; longQty: number }>();
    const ensure = (k: number) => {
      let c = map.get(k);
      if (!c) { c = { radius: midR, ringQty: 10, longQty: 8 }; map.set(k, c); }
      return c;
    };
    for (const b of circBars) {
      const c = ensure(cageIndexOf(b.zone));
      if (b.dimensionA && b.dimensionA > 0) c.radius = (b.dimensionA / 2) * sc;
      c.ringQty = Math.min(b.quantity ?? 10, 20);
    }
    for (const b of longBars) {
      const c = ensure(cageIndexOf(b.zone));
      c.longQty = Math.min(b.quantity ?? 8, 12);
    }
    const list = Array.from(map.entries()).sort((a, b) => a[0] - b[0]).map(([, c]) => c);
    return list.length > 0 ? list : [{ radius: midR, ringQty: 10, longQty: 8 }];
  }, [circBars, longBars, midR, sc]);

  return (
    <group>
      {vis.concrete && (
        <>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[outerR, outerR, L, 32, 1, true]} />
            <meshStandardMaterial color={concreteColor} transparent opacity={0.36} side={THREE.DoubleSide} roughness={0.7} />
          </mesh>
          {([-L / 2, L / 2] as number[]).map((x, i) => (
            <mesh key={i} position={[x, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
              <ringGeometry args={[innerR, outerR, 32]} />
              <meshStandardMaterial color={concreteColor} side={THREE.DoubleSide} roughness={0.7} />
            </mesh>
          ))}
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[innerR, innerR, L, 32, 1, true]} />
            <meshStandardMaterial color="#0d1b2a" side={THREE.BackSide} />
          </mesh>
        </>
      )}
      {cages.map((cage, ci) => {
        const r = Math.min(Math.max(cage.radius, innerR + barSz * 1.5), outerR - barSz * 1.5);
        const ringXArr = Array.from({ length: cage.ringQty }, (_, i) =>
          cage.ringQty === 1 ? 0 : -L / 2 + (L / (cage.ringQty - 1)) * i
        );
        return (
          <group key={`cage${ci}`}>
            {vis.rings && ringXArr.map((x, i) => (
              <mesh key={`r${ci}-${i}`} position={[x, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
                <torusGeometry args={[r, barSz, 8, 64]} />
                <meshStandardMaterial color={ringBarColor} />
              </mesh>
            ))}
            {vis.main && Array.from({ length: cage.longQty }).map((_, i) => {
              const ang = (i / cage.longQty) * Math.PI * 2;
              return (
                <mesh key={`l${ci}-${i}`} position={[0, r * Math.sin(ang), r * Math.cos(ang)]} rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[barSz * 0.8, barSz * 0.8, L * 0.98, 6]} />
                  <meshStandardMaterial color={mainBarColor} />
                </mesh>
              );
            })}
          </group>
        );
      })}
    </group>
  );
}

// --- Circular chamber family (vertical along Y) ---
// Handles: chamber, catch_pit, cone_section, manhole_ring, manhole_base.
// Renders inner + outer cages, base steel, shear-nib steel, opening steel and
// lifting steel as independent, individually toggleable component groups.
function ChamberModel({ dims, bars, sc, vis, type }: { dims: Dims; bars: Bar[]; sc: number; vis: Vis; type: string }) {
  const OD = num(dims, "externalDiameter", 1700) * sc;
  const ID = num(dims, "internalDiameter", 1100) * sc;
  const H  = (num(dims, "height", 0) * sc) || (num(dims, "length", 1000) * sc);
  const outerR = OD / 2;
  const innerR = ID / 2;
  const midR   = (outerR + innerR) / 2;
  const wallT  = Math.max(outerR - innerR, barSz * 3);
  const c = (num(dims, "cover", 40) * sc) + barSz;

  // Conical taper (cone_section): top diameter defaults to the external
  // diameter, i.e. no taper unless a distinct top diameter is provided.
  const isCone = type === "cone_section";
  const topOD = isCone ? (num(dims, "topDiameter", 0) * sc || OD) : OD;
  const topOuterR = topOD / 2;
  const topInnerR = Math.max(topOuterR - wallT, barSz * 2);

  // --- presence / quantities by zone ---
  const innerVertQty = qtyOfZone(bars, "WALL INNER VERTICAL", 0, 28);
  const outerVertQty = qtyOfZone(bars, "WALL OUTER VERTICAL", 0, 28);
  const innerRingQty = qtyOfZone(bars, "WALL INNER RING", 0, 18);
  const outerRingQty = qtyOfZone(bars, "WALL OUTER RING", 0, 18);
  const hasDoubleCage = innerVertQty + outerVertQty + innerRingQty + outerRingQty > 0;

  const singleVert = bars.find(b => b.zone === "WALL VERTICAL" || b.barType === "distribution" || b.barType === "main");
  const singleRing = bars.find(b => b.barType === "circular" || b.shapeCode === "60");
  const singleVertQty = Math.min(singleVert?.quantity ?? 12, 24);
  const singleRingQty = Math.min(singleRing?.quantity ?? 4, 16);

  const cages = hasDoubleCage
    ? [
        { radius: innerR + c, vertQty: innerVertQty || singleVertQty, ringQty: innerRingQty || singleRingQty },
        { radius: outerR - c, vertQty: outerVertQty || singleVertQty, ringQty: outerRingQty || singleRingQty },
      ]
    : [{ radius: midR, vertQty: singleVertQty, ringQty: singleRingQty }];

  const hasBase = (num(dims, "baseThickness", 0) > 0) || bars.some(b => (b.zone ?? "").startsWith("BASE"));
  const baseT = Math.max(num(dims, "baseThickness", 0) * sc, hasBase ? H * 0.12 : 0);
  const baseY = -H / 2 + baseT * 0.5;
  const radialQty = qtyOfZone(bars, "BASE RADIAL", 12, 24);
  const baseCircQty = qtyOfZone(bars, "BASE CIRCUMFERENTIAL", 4, 8);

  const openLen = wallT * 1.8;
  const hasOpeningSteel = bars.some(b => (b.zone ?? "").startsWith("OPENING"));
  // Per-opening voids placed around the chamber, each at its own diameter,
  // elevation and shear-nib size (falls back to the legacy single-diameter model).
  const openings = getOpenings(dims).slice(0, 8).map((o, i, arr) => {
    // Per-opening plan bearing (degrees); falls back to even spacing when unset.
    const deg = o.angle ?? (360 * i) / Math.max(arr.length, 1);
    const ang = (deg * Math.PI) / 180;
    const r = (o.diameter * sc) / 2;
    const elev = o.elevation * sc;
    const y = elev > 0 ? Math.min(-H / 2 + elev, H / 2 - r) : 0;
    const nibW = o.nibWidth * sc;
    const nibH = o.nibHeight * sc;
    // The nib block rests on the base: keep its full height but clamp it within
    // the element. Apply the ceiling clamp first and the floor clamp last so a
    // block taller than the element still seats its bottom on the base bottom.
    const half = nibH / 2;
    let nibY = y;
    if (nibY + half > H / 2) nibY = H / 2 - half;
    if (nibY - half < -H / 2) nibY = -H / 2 + half;
    return { ang, r, y, nibY, nibW, nibH };
  });

  const hasLifting = bars.some(b => (b.zone ?? "").startsWith("LIFTING"));
  const liftQty = Math.min(qtyOfZone(bars, "LIFTING ANCHOR", 2, 4) || 2, 4);

  const ringYArr = (n: number) =>
    Array.from({ length: n }, (_, i) => (n === 1 ? 0 : -H / 2 + (H / (n - 1)) * i));

  return (
    <group>
      {/* ---------- Concrete ---------- */}
      {vis.concrete && (
        <>
          <mesh>
            <cylinderGeometry args={[topOuterR, outerR, H, 40, 1, true]} />
            <meshStandardMaterial color={concreteColor} transparent opacity={0.34} side={THREE.DoubleSide} roughness={0.7} />
          </mesh>
          <mesh>
            <cylinderGeometry args={[topInnerR, innerR, H, 40, 1, true]} />
            <meshStandardMaterial color="#0d1b2a" side={THREE.BackSide} />
          </mesh>
          {/* top + bottom annular rings */}
          <mesh position={[0, H / 2, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <ringGeometry args={[topInnerR, topOuterR, 40]} />
            <meshStandardMaterial color={concreteColor} side={THREE.DoubleSide} roughness={0.7} />
          </mesh>
          {!hasBase && (
            <mesh position={[0, -H / 2, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <ringGeometry args={[innerR, outerR, 40]} />
              <meshStandardMaterial color={concreteColor} side={THREE.DoubleSide} roughness={0.7} />
            </mesh>
          )}
          {hasBase && (
            <mesh position={[0, -H / 2 + baseT / 2, 0]}>
              <cylinderGeometry args={[outerR, outerR, baseT, 40]} />
              <meshStandardMaterial color={concreteColor} transparent opacity={0.5} roughness={0.7} />
            </mesh>
          )}
          {/* opening voids + shear-nib concrete collar around each penetration */}
          {openings.map((o, i) => (
            <group key={`ov${i}`}>
              <mesh position={[midR * Math.cos(o.ang), o.y, midR * Math.sin(o.ang)]} rotation={[0, -o.ang, Math.PI / 2]}>
                <cylinderGeometry args={[o.r, o.r, openLen, 24]} />
                <meshStandardMaterial color="#0d1b2a" />
              </mesh>
              {o.nibW > 0 && o.nibH > 0 && o.r > 0 && (
                <mesh
                  position={[(innerR + wallT) * Math.cos(o.ang), o.nibY, (innerR + wallT) * Math.sin(o.ang)]}
                  rotation={[0, Math.PI / 2 - o.ang, 0]}
                >
                  <boxGeometry args={[o.nibW, o.nibH, wallT * 2]} />
                  <meshStandardMaterial color={concreteColor} transparent opacity={0.6} side={THREE.DoubleSide} roughness={0.7} />
                </mesh>
              )}
            </group>
          ))}
        </>
      )}

      {/* ---------- Inner + outer cages (verticals = main, rings) ---------- */}
      {cages.map((cage, ci) => {
        const r = Math.min(Math.max(cage.radius, innerR + barSz), outerR - barSz);
        return (
          <group key={`cage${ci}`}>
            {vis.rings && ringYArr(cage.ringQty).map((y, i) => (
              <mesh key={`r${ci}-${i}`} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[r, barSz, 8, 64]} />
                <meshStandardMaterial color={ringBarColor} />
              </mesh>
            ))}
            {vis.main && Array.from({ length: cage.vertQty }).map((_, i) => {
              const ang = (i / cage.vertQty) * Math.PI * 2;
              return (
                <mesh key={`v${ci}-${i}`} position={[r * Math.cos(ang), 0, r * Math.sin(ang)]}>
                  <cylinderGeometry args={[barSz * 0.8, barSz * 0.8, H * 0.96, 6]} />
                  <meshStandardMaterial color={mainBarColor} />
                </mesh>
              );
            })}
          </group>
        );
      })}

      {/* ---------- Base steel (radial + circumferential mesh) ---------- */}
      {vis.base && hasBase && (
        <group>
          {Array.from({ length: radialQty }).map((_, i) => {
            const ang = (i / radialQty) * Math.PI * 2;
            const rIn = innerR * 0.15 + c;
            const rOut = outerR - c;
            const rMid = (rIn + rOut) / 2;
            return (
              <mesh key={`rad${i}`} position={[rMid * Math.cos(ang), baseY, rMid * Math.sin(ang)]} rotation={[0, -ang, Math.PI / 2]}>
                <cylinderGeometry args={[barSz * 0.8, barSz * 0.8, rOut - rIn, 6]} />
                <meshStandardMaterial color={baseBarColor} />
              </mesh>
            );
          })}
          {Array.from({ length: baseCircQty }).map((_, i) => {
            const rr = (outerR - c) * ((i + 1) / (baseCircQty + 1));
            return (
              <mesh key={`bc${i}`} position={[0, baseY, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[rr, barSz * 0.8, 8, 64]} />
                <meshStandardMaterial color={baseBarColor} />
              </mesh>
            );
          })}
        </group>
      )}

      {/* ---------- Shear-nib steel (block cage around each penetration) ---------- */}
      {vis.nib && openings.map((o, i) =>
        o.nibW > 0 && o.nibH > 0 && o.r > 0 ? (
          <mesh
            key={`nib${i}`}
            position={[(innerR + wallT) * Math.cos(o.ang), o.nibY, (innerR + wallT) * Math.sin(o.ang)]}
            rotation={[0, Math.PI / 2 - o.ang, 0]}
          >
            <boxGeometry args={[o.nibW * 0.9, o.nibH * 0.9, wallT * 2 * 0.9]} />
            <meshStandardMaterial color={nibBarColor} wireframe />
          </mesh>
        ) : null,
      )}

      {/* ---------- Opening trimmer steel ---------- */}
      {vis.openings && hasOpeningSteel && openings.map((o, i) => (
        <mesh key={`ot${i}`} position={[midR * Math.cos(o.ang), o.y, midR * Math.sin(o.ang)]} rotation={[0, -o.ang, Math.PI / 2]}>
          <torusGeometry args={[o.r * 1.35, barSz, 6, 28]} />
          <meshStandardMaterial color={openingBarColor} />
        </mesh>
      ))}

      {/* ---------- Lifting steel ---------- */}
      {vis.lifting && hasLifting && Array.from({ length: liftQty }).map((_, i) => {
        const ang = (i / liftQty) * Math.PI * 2 + Math.PI / 4;
        const x = midR * Math.cos(ang);
        const z = midR * Math.sin(ang);
        return (
          <group key={`lift${i}`}>
            <mesh position={[x, H / 2 - barSz * 4, z]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[wallT * 0.4, barSz * 1.1, 8, 24]} />
              <meshStandardMaterial color={liftingBarColor} />
            </mesh>
            <mesh position={[x, H / 2 - H * 0.08, z]}>
              <cylinderGeometry args={[barSz, barSz, H * 0.16, 6]} />
              <meshStandardMaterial color={liftingBarColor} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

// --- Rectangular beam — horizontal along X ---
function BeamModel({ dims, bars, sc, vis, cover }: { dims: Dims; bars: Bar[]; sc: number; vis: Vis; cover: number }) {
  const L  = num(dims, "length", 8000) * sc;
  const W  = num(dims, "width", 400) * sc;
  const H  = num(dims, "height", 800) * sc;
  const c  = cover * sc + barSz;

  const botBars  = bars.filter(b => b.barType === "main" && b.zone !== "TOP");
  const topBars  = bars.filter(b => b.zone === "TOP");
  const stirrups = bars.filter(b => b.barType === "stirrup" || b.barType === "link" || b.shapeCode === "33" || b.shapeCode === "32");

  const botQty = Math.min(botBars[0]?.quantity ?? 4, 6);
  const topQty = Math.min(topBars[0]?.quantity ?? 2, 4);
  const stirQty = Math.min(stirrups[0]?.quantity ?? 20, 20);

  const hw = W / 2 - c;
  const hh = H / 2 - c;
  const stirXArr = Array.from({ length: stirQty }, (_, i) =>
    stirQty === 1 ? 0 : -L / 2 + (L / (stirQty + 1)) * (i + 1)
  );

  return (
    <group>
      {vis.concrete && (
        <mesh>
          <boxGeometry args={[L, H, W]} />
          <meshStandardMaterial color={concreteColor} transparent opacity={0.35} roughness={0.7} />
        </mesh>
      )}
      {vis.main && (
        <>
          {Array.from({ length: botQty }).map((_, i) => {
            const z = botQty === 1 ? 0 : -hw + (2 * hw / (botQty - 1)) * i;
            return (
              <mesh key={`b${i}`} position={[0, -hh, z]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[barSz, barSz, L * 0.99, 6]} />
                <meshStandardMaterial color={mainBarColor} />
              </mesh>
            );
          })}
          {Array.from({ length: topQty }).map((_, i) => {
            const z = topQty === 1 ? 0 : -hw + (2 * hw / (topQty - 1)) * i;
            return (
              <mesh key={`t${i}`} position={[0, hh, z]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[barSz, barSz, L * 0.99, 6]} />
                <meshStandardMaterial color={mainBarColor} />
              </mesh>
            );
          })}
        </>
      )}
      {vis.rings && stirXArr.map((x, i) => (
        <group key={`s${i}`}>
          <mesh position={[x, 0, -hw]}><cylinderGeometry args={[barSz * 0.8, barSz * 0.8, H - 2 * c, 6]} /><meshStandardMaterial color={ringBarColor} /></mesh>
          <mesh position={[x, 0,  hw]}><cylinderGeometry args={[barSz * 0.8, barSz * 0.8, H - 2 * c, 6]} /><meshStandardMaterial color={ringBarColor} /></mesh>
          <mesh position={[x, -hh, 0]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[barSz * 0.8, barSz * 0.8, W - 2 * c, 6]} /><meshStandardMaterial color={ringBarColor} /></mesh>
          <mesh position={[x,  hh, 0]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[barSz * 0.8, barSz * 0.8, W - 2 * c, 6]} /><meshStandardMaterial color={ringBarColor} /></mesh>
        </group>
      ))}
    </group>
  );
}

// --- Column — vertical along Y ---
function ColumnModel({ dims, bars, sc, vis, cover }: { dims: Dims; bars: Bar[]; sc: number; vis: Vis; cover: number }) {
  const W  = num(dims, "width", 400) * sc;
  const D  = num(dims, "height", 400) * sc || W;
  const L  = num(dims, "length", 4000) * sc;
  const c  = cover * sc + barSz;

  const mainBars = bars.filter(b => b.barType === "main");
  const links    = bars.filter(b => b.barType === "link" || b.barType === "stirrup" || b.shapeCode === "33");

  const mainQty  = Math.min(mainBars[0]?.quantity ?? 4, 8);
  const linkQty  = Math.min(links[0]?.quantity ?? 15, 20);

  const hx = W / 2 - c;
  const hz = D / 2 - c;
  const linkYArr = Array.from({ length: linkQty }, (_, i) =>
    linkQty === 1 ? 0 : -L / 2 + (L / (linkQty + 1)) * (i + 1)
  );

  // Place main bars around the section perimeter: 4 corners first, then
  // distribute remaining bars evenly along the edges (never inside the core).
  const mainPositions = useMemo(() => {
    const corners: [number, number][] = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]];
    if (mainQty <= 4) return corners.slice(0, Math.max(mainQty, 1));

    const edges: [[number, number], [number, number]][] = [
      [[-hx, -hz], [hx, -hz]], // bottom
      [[hx, -hz], [hx, hz]],   // right
      [[hx, hz], [-hx, hz]],   // top
      [[-hx, hz], [-hx, -hz]], // left
    ];
    const lengths = edges.map(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]));

    const extra = mainQty - 4;
    const alloc = [0, 0, 0, 0];
    const tiePriority = [0, 2, 1, 3];
    for (let n = 0; n < extra; n++) {
      let best = -1;
      let bestGap = -Infinity;
      for (const ei of tiePriority) {
        const gap = lengths[ei] / (alloc[ei] + 1);
        if (gap > bestGap + 1e-6) { bestGap = gap; best = ei; }
      }
      alloc[best]++;
    }

    const pts: [number, number][] = [...corners];
    edges.forEach(([a, b], ei) => {
      const k = alloc[ei];
      for (let j = 1; j <= k; j++) {
        const t = j / (k + 1);
        pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    });
    return pts;
  }, [mainQty, hx, hz]);

  return (
    <group>
      {vis.concrete && (
        <mesh>
          <boxGeometry args={[W, L, D]} />
          <meshStandardMaterial color={concreteColor} transparent opacity={0.35} roughness={0.7} />
        </mesh>
      )}
      {vis.main && mainPositions.map(([x, z], i) => (
        <mesh key={`m${i}`} position={[x, 0, z]}>
          <cylinderGeometry args={[barSz, barSz, L * 0.99, 6]} />
          <meshStandardMaterial color={mainBarColor} />
        </mesh>
      ))}
      {vis.rings && linkYArr.map((y, i) => (
        <group key={`lk${i}`}>
          <mesh position={[0, y, -hz]} rotation={[0, 0, 0]}><cylinderGeometry args={[barSz * 0.8, barSz * 0.8, W - 2 * c, 6]} /><meshStandardMaterial color={ringBarColor} /></mesh>
          <mesh position={[0, y,  hz]} rotation={[0, 0, 0]}><cylinderGeometry args={[barSz * 0.8, barSz * 0.8, W - 2 * c, 6]} /><meshStandardMaterial color={ringBarColor} /></mesh>
          <mesh position={[-hx, y, 0]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[barSz * 0.8, barSz * 0.8, D - 2 * c, 6]} /><meshStandardMaterial color={ringBarColor} /></mesh>
          <mesh position={[ hx, y, 0]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[barSz * 0.8, barSz * 0.8, D - 2 * c, 6]} /><meshStandardMaterial color={ringBarColor} /></mesh>
        </group>
      ))}
    </group>
  );
}

// --- Box culvert — horizontal along X with hollow void ---
function BoxCulvertModel({ dims, bars, sc, vis, cover }: { dims: Dims; bars: Bar[]; sc: number; vis: Vis; cover: number }) {
  const IW  = num(dims, "internalWidth", 1200) * sc;
  const IH  = num(dims, "internalHeight", 1200) * sc;
  const WT  = num(dims, "wallThickness", 150) * sc;
  const TST = num(dims, "topSlabThickness", 200) * sc;
  const BST = num(dims, "bottomSlabThickness", 200) * sc;
  const L   = num(dims, "length", 1000) * sc;
  const OW  = IW + 2 * WT;
  const OH  = IH + TST + BST;
  const voidY = (TST - BST) / 2;

  const mainBars = bars.filter(b => b.barType === "main");
  const barQty = Math.min(mainBars[0]?.quantity ?? 10, 10);
  const c = cover * sc + barSz;

  return (
    <group>
      {vis.concrete && (
        <>
          <mesh>
            <boxGeometry args={[L, OH, OW]} />
            <meshStandardMaterial color={concreteColor} transparent opacity={0.4} roughness={0.7} />
          </mesh>
          <mesh position={[0, voidY, 0]}>
            <boxGeometry args={[L * 1.01, IH, IW]} />
            <meshStandardMaterial color="#0d1b2a" />
          </mesh>
        </>
      )}
      {(vis.main || vis.rings) && mainBars.length > 0 && (
        <>
          <group position={[0, OH / 2 - TST / 2, 0]}>
            <RebarMesh axis="y" halfA={L / 2} halfB={OW / 2} t={TST} c={c} aQty={Math.min(barQty, 7)} bQty={8} showA={vis.main} showB={vis.rings} />
          </group>
          <group position={[0, -OH / 2 + BST / 2, 0]}>
            <RebarMesh axis="y" halfA={L / 2} halfB={OW / 2} t={BST} c={c} aQty={Math.min(barQty, 7)} bQty={8} showA={vis.main} showB={vis.rings} />
          </group>
          {[-1, 1].map((s) => (
            <group key={`wall${s}`} position={[0, voidY, s * (IW / 2 + WT / 2)]}>
              <RebarMesh
                axis="z"
                halfA={L / 2}
                halfB={IH / 2}
                t={WT}
                c={c}
                aQty={Math.min(barQty, 7)}
                bQty={6}
                aColor={ringBarColor}
                bColor={mainBarColor}
                showA={vis.rings}
                showB={vis.main}
              />
            </group>
          ))}
        </>
      )}
    </group>
  );
}

// --- Rectangular utility chamber — box with base slab, walls, nib, openings ---
function BoxChamberModel({ dims, bars, sc, vis, cover }: { dims: Dims; bars: Bar[]; sc: number; vis: Vis; cover: number }) {
  const IW  = num(dims, "internalWidth", 1200) * sc;
  const IH  = num(dims, "internalHeight", 1200) * sc;
  const WT  = num(dims, "wallThickness", 150) * sc;
  const L   = num(dims, "length", 1000) * sc;          // internal depth (Z)
  const BT  = num(dims, "baseThickness", 200) * sc;
  const OW  = IW + 2 * WT;                              // overall width (X)
  const OL  = L + 2 * WT;                               // overall depth (Z)
  const OH  = IH + BT;                                  // overall height (Y)
  const c   = cover * sc + barSz;

  const vertQty = Math.min(qtyOfZone(bars, "WALL VERTICAL", 8, 14), 14);
  const horizN  = Math.min(qtyOfZone(bars, "WALL INNER HORIZONTAL", 4, 8) || qtyOfZone(bars, "WALL OUTER HORIZONTAL", 4, 8), 8);

  const hasLifting = bars.some(b => (b.zone ?? "").startsWith("LIFTING"));

  // Openings (penetrations through the side walls), each with its own diameter,
  // elevation and shear-nib size. Shear nib = a solid rectangular concrete block
  // that locally thickens the wall around each penetration.
  const hasOpeningSteel = bars.some(b => (b.zone ?? "").startsWith("OPENING"));
  const openings = getOpenings(dims).slice(0, 4).map((o, i, arr) => {
    const side = i % 2 === 0 ? 1 : -1;
    const grp = Math.floor(i / 2);
    const span = L - 2 * WT;
    const slots = Math.ceil(arr.length / 2);
    const zOff = arr.length <= 2 ? 0 : -span / 2 + (span / (slots + 1)) * (grp + 1);
    const r = (o.diameter * sc) / 2;
    const elev = o.elevation * sc;
    const y = elev > 0 ? Math.min(-OH / 2 + elev, OH / 2 - r) : BT / 2;
    return { x: side * (IW / 2 + WT / 2), z: zOff, r, y, side, nibW: o.nibWidth * sc, nibH: o.nibHeight * sc };
  });

  // Wall centre-lines (4 walls of the box)
  const walls: { pos: [number, number, number]; horiz: "x" | "z"; len: number }[] = [
    { pos: [0, BT / 2, -(L / 2 + WT / 2)], horiz: "x", len: OW },
    { pos: [0, BT / 2,  (L / 2 + WT / 2)], horiz: "x", len: OW },
    { pos: [-(IW / 2 + WT / 2), BT / 2, 0], horiz: "z", len: L },
    { pos: [ (IW / 2 + WT / 2), BT / 2, 0], horiz: "z", len: L },
  ];

  return (
    <group>
      {vis.concrete && (
        <>
          <mesh>
            <boxGeometry args={[OW, OH, OL]} />
            <meshStandardMaterial color={concreteColor} transparent opacity={0.34} roughness={0.7} />
          </mesh>
          {/* hollow void above the base slab */}
          <mesh position={[0, BT / 2, 0]}>
            <boxGeometry args={[IW, IH * 1.02, L]} />
            <meshStandardMaterial color="#0d1b2a" />
          </mesh>
          {openings.map((o, i) => (
            <group key={`ov${i}`}>
              <mesh position={[o.x, o.y, o.z]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[o.r, o.r, WT * 2.2, 24]} />
                <meshStandardMaterial color="#0d1b2a" />
              </mesh>
              {o.nibW > 0 && o.nibH > 0 && o.r > 0 && (
                <mesh position={[o.side * (IW / 2 + WT), o.y, o.z]}>
                  <boxGeometry args={[WT * 2, o.nibH, o.nibW]} />
                  <meshStandardMaterial color={concreteColor} transparent opacity={0.6} roughness={0.7} />
                </mesh>
              )}
            </group>
          ))}
        </>
      )}

      {/* base steel — orthogonal mat in the slab */}
      {vis.base && (
        <group position={[0, -OH / 2 + BT / 2, 0]}>
          <RebarMesh axis="y" halfA={OW / 2} halfB={OL / 2} t={BT} c={c} aQty={8} bQty={8} aColor={baseBarColor} bColor={baseBarColor} />
        </group>
      )}

      {/* wall steel — verticals (main) + horizontals (rings) per wall */}
      {walls.map((w, wi) => {
        const wallHeight = OH - BT;
        const along = w.horiz === "x" ? w.len : w.len; // in-plane length
        return (
          <group key={`w${wi}`} position={w.pos}>
            {vis.main && Array.from({ length: vertQty }).map((_, i) => {
              const o = vertQty === 1 ? 0 : -along / 2 + c + (along - 2 * c) / (vertQty - 1) * i;
              const p: [number, number, number] = w.horiz === "x" ? [o, 0, 0] : [0, 0, o];
              return (
                <mesh key={`v${i}`} position={p}>
                  <cylinderGeometry args={[barSz, barSz, wallHeight * 0.96, 6]} />
                  <meshStandardMaterial color={mainBarColor} />
                </mesh>
              );
            })}
            {vis.rings && Array.from({ length: horizN }).map((_, i) => {
              const y = horizN === 1 ? 0 : -wallHeight / 2 + c + (wallHeight - 2 * c) / (horizN - 1) * i;
              const rot: [number, number, number] = w.horiz === "x" ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0];
              return (
                <mesh key={`h${i}`} position={[0, y, 0]} rotation={rot}>
                  <cylinderGeometry args={[barSz * 0.8, barSz * 0.8, along * 0.96, 6]} />
                  <meshStandardMaterial color={ringBarColor} />
                </mesh>
              );
            })}
          </group>
        );
      })}

      {/* nib steel — block cage around each penetration */}
      {vis.nib && openings.map((o, i) =>
        o.nibW > 0 && o.nibH > 0 && o.r > 0 ? (
          <mesh key={`nib${i}`} position={[o.side * (IW / 2 + WT), o.y, o.z]}>
            <boxGeometry args={[WT * 2 * 0.9, o.nibH * 0.9, o.nibW * 0.9]} />
            <meshStandardMaterial color={nibBarColor} wireframe />
          </mesh>
        ) : null,
      )}

      {/* lifting steel — corner anchors at the top */}
      {vis.lifting && hasLifting && ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as [number, number][]).map(([sx, sz], i) => (
        <mesh key={`lf${i}`} position={[sx * (OW / 2 - WT / 2), OH / 2 - barSz * 3, sz * (OL / 2 - WT / 2)]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[WT * 0.35, barSz * 1.1, 8, 24]} />
          <meshStandardMaterial color={liftingBarColor} />
        </mesh>
      ))}

      {/* opening trimmer steel */}
      {vis.openings && hasOpeningSteel && openings.map((o, i) => (
        <mesh key={`ot${i}`} position={[o.x, o.y, o.z]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[o.r * 1.3, barSz, 8, 28]} />
          <meshStandardMaterial color={openingBarColor} />
        </mesh>
      ))}
    </group>
  );
}

// --- Pipe headwall — vertical wall panel with a pipe penetration ---
function HeadwallModel({ dims, bars, sc, vis, cover }: { dims: Dims; bars: Bar[]; sc: number; vis: Vis; cover: number }) {
  const W = (num(dims, "width", 2000) * sc) || (num(dims, "length", 2000) * sc);
  const H = num(dims, "height", 1500) * sc;
  const T = (num(dims, "wallThickness", 250) * sc) || (num(dims, "thickness", 250) * sc);
  const c = cover * sc + barSz;
  // Penetrations spread horizontally across the headwall; each at its own size
  // and shear-nib block.
  const rawOpenings = getOpenings(dims).slice(0, 4);
  const fallbackR = ((num(dims, "internalDiameter", 0)) * sc) / 2;
  const openings = (rawOpenings.length > 0
    ? rawOpenings.map((o) => ({ r: (o.diameter * sc) / 2, elev: o.elevation * sc, nibW: o.nibWidth * sc, nibH: o.nibHeight * sc }))
    : fallbackR > 0
      ? [{ r: fallbackR, elev: 0, nibW: 0, nibH: 0 }]
      : []
  ).map((o, i, arr) => {
    const slots = arr.length;
    const x = slots <= 1 ? 0 : -W / 2 + (W / (slots + 1)) * (i + 1);
    const y = o.elev > 0 ? Math.min(-H / 2 + o.elev, H / 2 - o.r) : 0;
    return { x, y, r: o.r, nibW: o.nibW, nibH: o.nibH };
  });

  const hQty = Math.min(qtyOfZone(bars, "WALL OUTER HORIZONTAL", 8, 12) || 8, 12);
  const vQty = Math.min(qtyOfZone(bars, "WALL VERTICAL", 8, 12) || 8, 12);
  const hasOpeningSteel = bars.some(b => (b.zone ?? "").startsWith("OPENING")) || openings.length > 0;

  return (
    <group>
      {vis.concrete && (
        <>
          <mesh>
            <boxGeometry args={[W, H, T]} />
            <meshStandardMaterial color={concreteColor} transparent opacity={0.38} roughness={0.7} />
          </mesh>
          {openings.map((o, i) => (
            <group key={`ov${i}`}>
              <mesh position={[o.x, o.y, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[o.r, o.r, T * 1.4, 24]} />
                <meshStandardMaterial color="#0d1b2a" />
              </mesh>
              {o.nibW > 0 && o.nibH > 0 && o.r > 0 && (
                <mesh position={[o.x, o.y, T / 2]}>
                  <boxGeometry args={[o.nibW, o.nibH, T * 2]} />
                  <meshStandardMaterial color={concreteColor} transparent opacity={0.6} roughness={0.7} />
                </mesh>
              )}
            </group>
          ))}
        </>
      )}
      {(vis.main || vis.rings) && (
        <RebarMesh
          axis="z"
          halfA={W / 2}
          halfB={H / 2}
          t={T}
          c={c}
          aQty={hQty}
          bQty={vQty}
          aColor={ringBarColor}
          bColor={mainBarColor}
          showA={vis.rings}
          showB={vis.main}
        />
      )}
      {vis.openings && hasOpeningSteel && openings.map((o, i) => (
        <mesh key={`ot${i}`} position={[o.x, o.y, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[o.r * 1.3, barSz, 8, 32]} />
          <meshStandardMaterial color={openingBarColor} />
        </mesh>
      ))}
      {/* nib steel — block cage around each penetration */}
      {vis.nib && openings.map((o, i) =>
        o.nibW > 0 && o.nibH > 0 && o.r > 0 ? (
          <mesh key={`nib${i}`} position={[o.x, o.y, T / 2]}>
            <boxGeometry args={[o.nibW * 0.9, o.nibH * 0.9, T * 2 * 0.9]} />
            <meshStandardMaterial color={nibBarColor} wireframe />
          </mesh>
        ) : null,
      )}
    </group>
  );
}

// --- Wall panel / Sandwich panel — flat, width along X, height along Y ---
function WallPanelModel({ dims, bars, sc, vis, cover }: { dims: Dims; bars: Bar[]; sc: number; vis: Vis; cover: number }) {
  const W = num(dims, "width", 3000) * sc  || num(dims, "length", 3000) * sc;
  const H = num(dims, "height", 3000) * sc;
  const T = num(dims, "thickness", 200) * sc || num(dims, "wallThickness", 200) * sc;
  const c = cover * sc + barSz;

  const hBars = bars.filter(b => b.zone?.includes("HORIZONTAL") || b.barType === "mesh");
  const vBars = bars.filter(b => b.zone?.includes("VERTICAL") || b.barType === "distribution");
  const hQty = Math.min(hBars[0]?.quantity ?? 10, 10);
  const vQty = Math.min(vBars[0]?.quantity ?? 10, 10);

  return (
    <group>
      {vis.concrete && (
        <mesh>
          <boxGeometry args={[W, H, T]} />
          <meshStandardMaterial color={concreteColor} transparent opacity={0.38} roughness={0.7} />
        </mesh>
      )}
      {(vis.main || vis.rings) && (
        <RebarMesh
          axis="z"
          halfA={W / 2}
          halfB={H / 2}
          t={T}
          c={c}
          aQty={hQty}
          bQty={vQty}
          aColor={ringBarColor}
          bColor={mainBarColor}
          showA={vis.rings}
          showB={vis.main}
        />
      )}
    </group>
  );
}

// --- Slab — flat, length along X, width along Z ---
function SlabModel({ dims, bars, sc, vis, cover }: { dims: Dims; bars: Bar[]; sc: number; vis: Vis; cover: number }) {
  const L = num(dims, "length", 6000) * sc;
  const W = num(dims, "width", 3000) * sc;
  const T = num(dims, "thickness", 200) * sc;
  const c = cover * sc + barSz;

  const longBars = bars.filter(b => b.zone?.includes("LONGITUDINAL") || b.barType === "mesh");
  const transBars = bars.filter(b => b.zone?.includes("TRANSVERSE") || b.barType === "distribution");
  const lQty = Math.min(longBars[0]?.quantity ?? 10, 10);
  const tQty = Math.min(transBars[0]?.quantity ?? 10, 10);

  return (
    <group>
      {vis.concrete && (
        <mesh>
          <boxGeometry args={[L, T, W]} />
          <meshStandardMaterial color={concreteColor} transparent opacity={0.38} roughness={0.7} />
        </mesh>
      )}
      {(vis.main || vis.rings) && (
        <RebarMesh
          axis="y"
          halfA={L / 2}
          halfB={W / 2}
          t={T}
          c={c}
          aQty={lQty}
          bQty={tQty}
          aColor={mainBarColor}
          bColor={ringBarColor}
          showA={vis.main}
          showB={vis.rings}
        />
      )}
    </group>
  );
}

// --- Pile — solid cylinder vertical ---
function PileModel({ dims, bars, sc, vis, cover }: { dims: Dims; bars: Bar[]; sc: number; vis: Vis; cover: number }) {
  const OD = num(dims, "externalDiameter", 400) * sc || num(dims, "width", 400) * sc;
  const L  = num(dims, "length", 8000) * sc;
  const R  = OD / 2;
  const c  = cover * sc + barSz;
  const barR = R - c;

  const longBars = bars.filter(b => b.barType === "main");
  const links    = bars.filter(b => b.barType === "stirrup" || b.shapeCode === "60");
  const longQty  = Math.min(longBars[0]?.quantity ?? 6, 10);
  const linkQty  = Math.min(links[0]?.quantity ?? 20, 20);
  const linkYArr = Array.from({ length: linkQty }, (_, i) =>
    linkQty === 1 ? 0 : -L / 2 + (L / (linkQty - 1)) * i
  );

  return (
    <group>
      {vis.concrete && (
        <mesh>
          <cylinderGeometry args={[R, R, L, 32]} />
          <meshStandardMaterial color={concreteColor} transparent opacity={0.38} roughness={0.7} />
        </mesh>
      )}
      {vis.main && Array.from({ length: longQty }).map((_, i) => {
        const ang = (i / longQty) * Math.PI * 2;
        return (
          <mesh key={`l${i}`} position={[barR * Math.cos(ang), 0, barR * Math.sin(ang)]}>
            <cylinderGeometry args={[barSz, barSz, L * 0.98, 6]} />
            <meshStandardMaterial color={mainBarColor} />
          </mesh>
        );
      })}
      {vis.rings && linkYArr.map((y, i) => (
        <mesh key={`lk${i}`} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[barR, barSz * 0.8, 8, 64]} />
          <meshStandardMaterial color={ringBarColor} />
        </mesh>
      ))}
    </group>
  );
}

// --- U-drain — open-top channel, runs along X ---
function UDrainModel({ dims, bars, sc, vis, cover }: { dims: Dims; bars: Bar[]; sc: number; vis: Vis; cover: number }) {
  const IW = num(dims, "internalWidth", 600) * sc;
  const IH = num(dims, "internalHeight", 600) * sc;
  const WT = num(dims, "wallThickness", 120) * sc;
  const L  = num(dims, "length", 1000) * sc;
  const OW = IW + 2 * WT;
  const OH = IH + WT;
  const c = cover * sc + barSz;

  const uBars = bars.filter(b => b.zone === "U-BARS" || b.shapeCode === "25" || b.shapeCode === "26");
  const longBars = bars.filter(b => b.zone === "LONGITUDINAL" || b.barType === "distribution");
  const uQty = Math.min(uBars[0]?.quantity ?? 8, 14);
  const lQty = Math.min(longBars[0]?.quantity ?? 5, 8);

  return (
    <group>
      {vis.concrete && (
        <>
          <mesh position={[0, -OH / 2 + WT / 2, 0]}>
            <boxGeometry args={[L, WT, OW]} />
            <meshStandardMaterial color={concreteColor} transparent opacity={0.4} roughness={0.7} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[0, -OH / 2 + WT + IH / 2, s * (IW / 2 + WT / 2)]}>
              <boxGeometry args={[L, IH, WT]} />
              <meshStandardMaterial color={concreteColor} transparent opacity={0.4} roughness={0.7} />
            </mesh>
          ))}
        </>
      )}
      {vis.main && Array.from({ length: uQty }).map((_, i) => {
        const x = uQty === 1 ? 0 : -L / 2 + c + (L - 2 * c) / (uQty - 1) * i;
        const legH = IH * 0.96;
        const legY = -OH / 2 + WT + legH / 2;
        return (
          <group key={`u${i}`}>
            <mesh position={[x, -OH / 2 + WT / 2, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[barSz, barSz, IW * 0.98, 6]} />
              <meshStandardMaterial color={mainBarColor} />
            </mesh>
            <mesh position={[x, legY, -IW / 2]}>
              <cylinderGeometry args={[barSz, barSz, legH, 6]} />
              <meshStandardMaterial color={mainBarColor} />
            </mesh>
            <mesh position={[x, legY, IW / 2]}>
              <cylinderGeometry args={[barSz, barSz, legH, 6]} />
              <meshStandardMaterial color={mainBarColor} />
            </mesh>
          </group>
        );
      })}
      {vis.rings && Array.from({ length: lQty }).map((_, i) => {
        const z = lQty === 1 ? 0 : -IW / 2 + (IW / (lQty - 1)) * i;
        return (
          <mesh key={`l${i}`} position={[0, -OH / 2 + WT / 2, z]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[barSz * 0.8, barSz * 0.8, L * 0.98, 6]} />
            <meshStandardMaterial color={ringBarColor} />
          </mesh>
        );
      })}
    </group>
  );
}

// --- L-wall — vertical stem on a horizontal base ---
function LWallModel({ dims, bars, sc, vis, cover }: { dims: Dims; bars: Bar[]; sc: number; vis: Vis; cover: number }) {
  const W     = num(dims, "width", 300) * sc;      // stem thickness
  const H     = num(dims, "height", 2000) * sc;    // stem height
  const BaseW = num(dims, "length", 1200) * sc;    // base width (toe+heel)
  const baseT = W;                                  // base thickness ≈ stem thickness
  const runL  = Math.max(H, BaseW);                 // length along X (out of section)
  const c = cover * sc + barSz;

  const vBars = bars.filter(b => b.zone === "WALL VERTICAL" || b.barType === "main");
  const hBars = bars.filter(b => b.zone === "BASE HORIZONTAL" || b.barType === "distribution");
  const vQty = Math.min(vBars[0]?.quantity ?? 8, 12);
  const hQty = Math.min(hBars[0]?.quantity ?? 6, 10);

  return (
    <group>
      {vis.concrete && (
        <>
          <mesh position={[0, -H / 2 + baseT / 2, 0]}>
            <boxGeometry args={[runL, baseT, BaseW]} />
            <meshStandardMaterial color={concreteColor} transparent opacity={0.4} roughness={0.7} />
          </mesh>
          <mesh position={[0, baseT / 2, -BaseW / 2 + W / 2]}>
            <boxGeometry args={[runL, H - baseT, W]} />
            <meshStandardMaterial color={concreteColor} transparent opacity={0.4} roughness={0.7} />
          </mesh>
        </>
      )}
      {vis.main && Array.from({ length: vQty }).map((_, i) => {
        const x = vQty === 1 ? 0 : -runL / 2 + c + (runL - 2 * c) / (vQty - 1) * i;
        return (
          <mesh key={`v${i}`} position={[x, baseT / 2, -BaseW / 2 + W / 2]}>
            <cylinderGeometry args={[barSz, barSz, (H - baseT) * 0.96, 6]} />
            <meshStandardMaterial color={mainBarColor} />
          </mesh>
        );
      })}
      {vis.base && Array.from({ length: hQty }).map((_, i) => {
        const x = hQty === 1 ? 0 : -runL / 2 + c + (runL - 2 * c) / (hQty - 1) * i;
        return (
          <mesh key={`h${i}`} position={[x, -H / 2 + baseT / 2, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[barSz, barSz, BaseW * 0.96, 6]} />
            <meshStandardMaterial color={baseBarColor} />
          </mesh>
        );
      })}
    </group>
  );
}

// --- Tunnel segment — curved arc panel ---
function TunnelSegmentModel({ dims, bars, sc, vis }: { dims: Dims; bars: Bar[]; sc: number; vis: Vis }) {
  const W = num(dims, "width", 1500) * sc;     // arc developed width
  const T = num(dims, "thickness", 250) * sc;  // radial thickness
  const L = num(dims, "length", 1200) * sc;    // length along tunnel axis (X)
  const Rout = Math.max(W, 2.2);               // outer radius (extrados)
  const Rin = Rout - T;
  const arc = Math.min(W / Rout, Math.PI * 0.9); // subtended angle
  const start = -arc / 2 + Math.PI / 2;          // centred at top

  const intra = bars.filter(b => b.zone?.startsWith("INTRADOS"));
  const extra = bars.filter(b => b.zone?.startsWith("EXTRADOS"));
  const intraQty = Math.min((intra[0]?.quantity ?? 8), 12);
  const extraQty = Math.min((extra[0]?.quantity ?? 6), 10);

  return (
    <group rotation={[0, 0, 0]}>
      {vis.concrete && (
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[Rout, Rout, L, 48, 1, true, start, arc]} />
          <meshStandardMaterial color={concreteColor} transparent opacity={0.4} side={THREE.DoubleSide} roughness={0.7} />
        </mesh>
      )}
      {vis.concrete && (
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[Rin, Rin, L, 48, 1, true, start, arc]} />
          <meshStandardMaterial color={concreteColor} transparent opacity={0.55} side={THREE.DoubleSide} roughness={0.7} />
        </mesh>
      )}
      {[{ r: Rin + barSz * 2, qty: intraQty, color: mainBarColor, show: vis.main },
        { r: Rout - barSz * 2, qty: extraQty, color: ringBarColor, show: vis.rings }].map((layer, li) =>
        layer.show && Array.from({ length: layer.qty }).map((_, i) => {
          const x = layer.qty === 1 ? 0 : -L / 2 + (L / (layer.qty - 1)) * i;
          return (
            <mesh key={`c${li}-${i}`} position={[x, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
              <torusGeometry args={[layer.r, barSz, 6, 48, arc]} />
              <meshStandardMaterial color={layer.color} />
            </mesh>
          );
        })
      )}
    </group>
  );
}

// --- Staircase — inclined flight slab with steps ---
function StaircaseModel({ dims, bars, sc, vis, cover }: { dims: Dims; bars: Bar[]; sc: number; vis: Vis; cover: number }) {
  const W = num(dims, "width", 1200) * sc;      // flight width (Z)
  const T = num(dims, "thickness", 200) * sc;   // waist thickness
  const L = num(dims, "length", 4000) * sc;     // going length along slope
  const rise = L * 0.5;                          // total vertical rise
  const c = cover * sc + barSz;
  const nSteps = 8;

  const longBars = bars.filter(b => b.zone?.startsWith("LONGITUDINAL") || b.barType === "main");
  const transBars = bars.filter(b => b.zone === "TRANSVERSE" || b.barType === "distribution");
  const lQty = Math.min(longBars[0]?.quantity ?? 6, 10);
  const tQty = Math.min(transBars[0]?.quantity ?? 8, 14);

  const angle = Math.atan2(rise, L);
  const slopeLen = Math.hypot(L, rise);

  return (
    <group>
      {vis.concrete && (
        <>
          <mesh position={[0, 0, 0]} rotation={[0, 0, angle]}>
            <boxGeometry args={[slopeLen, T, W]} />
            <meshStandardMaterial color={concreteColor} transparent opacity={0.35} roughness={0.7} />
          </mesh>
          {Array.from({ length: nSteps }).map((_, i) => {
            const t = (i + 0.5) / nSteps;
            const x = -L / 2 + t * L;
            const y = -rise / 2 + t * rise + T * 0.7;
            const stepH = rise / nSteps;
            return (
              <mesh key={`s${i}`} position={[x, y, 0]}>
                <boxGeometry args={[L / nSteps * 0.9, stepH, W * 0.99]} />
                <meshStandardMaterial color={concreteColor} transparent opacity={0.5} roughness={0.7} />
              </mesh>
            );
          })}
        </>
      )}
      {vis.main && Array.from({ length: lQty }).map((_, i) => {
        const z = lQty === 1 ? 0 : -W / 2 + c + (W - 2 * c) / (lQty - 1) * i;
        return (
          <mesh key={`l${i}`} position={[0, -T / 2 + c, z]} rotation={[0, 0, angle + Math.PI / 2]}>
            <cylinderGeometry args={[barSz, barSz, slopeLen * 0.96, 6]} />
            <meshStandardMaterial color={mainBarColor} />
          </mesh>
        );
      })}
      {vis.rings && Array.from({ length: tQty }).map((_, i) => {
        const t = tQty === 1 ? 0.5 : i / (tQty - 1);
        const x = -slopeLen / 2 + c + (slopeLen - 2 * c) * t;
        const lx = Math.cos(angle) * x;
        const ly = Math.sin(angle) * x - T / 2 + c;
        return (
          <mesh key={`t${i}`} position={[lx, ly, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[barSz * 0.8, barSz * 0.8, W * 0.96, 6]} />
            <meshStandardMaterial color={ringBarColor} />
          </mesh>
        );
      })}
    </group>
  );
}

// --- Default rectangular box (custom only) ---
function DefaultModel({ dims, bars, sc, vis, cover }: { dims: Dims; bars: Bar[]; sc: number; vis: Vis; cover: number }) {
  const L = (num(dims, "length", 2000) || num(dims, "height", 2000) || 2000) * sc;
  const W = (num(dims, "width", 500)  || 500) * sc;
  const H = (num(dims, "height", 300) || num(dims, "thickness", 300) || 300) * sc;
  const c = cover * sc + barSz;

  const longBars = bars.filter(b => b.barType === "main");
  const lQty = Math.min(longBars[0]?.quantity ?? 3, 8);

  return (
    <group>
      {vis.concrete && (
        <mesh>
          <boxGeometry args={[L, H, W]} />
          <meshStandardMaterial color={concreteColor} transparent opacity={0.38} roughness={0.7} />
        </mesh>
      )}
      {vis.main && lQty > 0 && (
        Array.from({ length: lQty }).map((_, i) => {
          const z = lQty === 1 ? 0 : -W / 2 + c + (W - 2 * c) / (lQty - 1) * i;
          return (
            <mesh key={i} position={[0, -H / 2 + c, z]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[barSz, barSz, L * 0.99, 6]} />
              <meshStandardMaterial color={mainBarColor} />
            </mesh>
          );
        })
      )}
    </group>
  );
}

// --- Embedded items — distinguishable markers at stored positions ---
const embeddedTypeColor: Record<string, string> = {
  lifting_anchor: liftingBarColor,
  ferrule: embeddedColor,
  threaded_insert: "#14b8a6",
  connection_plate: "#94a3b8",
  dowel: "#f59e0b",
  custom: embeddedColor,
};

function EmbeddedMarkers({ element, sc, show }: { element: Element; sc: number; show: boolean }) {
  const { data: items = [] } = useListEmbeddedItems(element.id, {
    query: { enabled: !!element.id && show, queryKey: getListEmbeddedItemsQueryKey(element.id) },
  });
  if (!show || items.length === 0) return null;

  const list = items as EmbeddedItem[];
  return (
    <group>
      {list.map((it, i) => {
        const hasPos = it.positionX != null || it.positionY != null || it.positionZ != null;
        // Stored positions are in mm in element-local coords; fall back to a
        // small ring near the top so markers stay visible when unpositioned.
        const ang = (i / Math.max(list.length, 1)) * Math.PI * 2;
        const x = hasPos ? (it.positionX ?? 0) * sc : Math.cos(ang) * 1.6;
        const y = hasPos ? (it.positionY ?? 0) * sc : 2.2;
        const z = hasPos ? (it.positionZ ?? 0) * sc : Math.sin(ang) * 1.6;
        const color = embeddedTypeColor[it.itemType] ?? embeddedColor;
        return (
          <mesh key={it.id} position={[x, y, z]}>
            <octahedronGeometry args={[0.07]} />
            <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.4} />
          </mesh>
        );
      })}
    </group>
  );
}

function ElementModel({ element, bars, vis }: {
  element: Element;
  bars: Bar[];
  vis: Vis;
}) {
  const sc = useMemo(() => getScale(element.dimensions as Dims), [element.dimensions]);
  const cover = element.cover ?? 40;
  const t = element.elementType;
  const dims = element.dimensions as Dims;

  const props = { dims, bars, sc, vis, cover };

  if (t === "pipe" || t === "jacking_pipe") return <PipeModel dims={dims} bars={bars} sc={sc} vis={vis} />;
  if (
    t === "manhole_ring" || t === "manhole_base" ||
    t === "chamber" || t === "catch_pit" || t === "cone_section"
  ) return <ChamberModel dims={dims} bars={bars} sc={sc} vis={vis} type={t} />;
  if (t === "rectangular_utility_chamber") return <BoxChamberModel {...props} />;
  if (t === "pipe_headwall") return <HeadwallModel {...props} />;
  if (t === "beam") return <BeamModel {...props} />;
  if (t === "column") return <ColumnModel {...props} />;
  if (t === "box_culvert") return <BoxCulvertModel {...props} />;
  if (t === "wall_panel" || t === "sandwich_panel") return <WallPanelModel {...props} />;
  if (t === "slab" || t === "hollow_core_slab" || t === "double_tee") return <SlabModel {...props} />;
  if (t === "pile") return <PileModel {...props} />;
  if (t === "u_drain") return <UDrainModel {...props} />;
  if (t === "l_wall") return <LWallModel {...props} />;
  if (t === "tunnel_segment") return <TunnelSegmentModel dims={dims} bars={bars} sc={sc} vis={vis} />;
  if (t === "staircase") return <StaircaseModel {...props} />;
  return <DefaultModel {...props} />;
}

export default function ElementOverview({ element }: Props) {
  const { data: takeoff, isLoading: takeoffLoading } = useGetMaterialTakeoff(element.id, {
    query: { enabled: !!element.id, queryKey: getGetMaterialTakeoffQueryKey(element.id) },
  });
  const { data: bars = [] } = useListReinforcement(element.id, {
    query: { enabled: !!element.id, queryKey: getListReinforcementQueryKey(element.id) },
  });

  const [vis, setVis] = useState<Vis>({
    concrete: true, main: true, rings: true, base: true,
    nib: true, openings: true, lifting: true, embedded: true,
  });
  const toggle = (k: keyof Vis) => setVis((v) => ({ ...v, [k]: !v[k] }));

  const sc = useMemo(() => getScale(element.dimensions as Dims), [element.dimensions]);
  const dims = element.dimensions as Dims;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 h-full">
      {/* Sidebar */}
      <div className="xl:col-span-1 space-y-4 flex flex-col">
        <Card className="bg-card border-border flex-shrink-0">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Geometry</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              {Object.entries(dims)
                .filter(([, v]) => v != null && v !== "")
                .map(([k, v]) => {
                  // Render the per-opening array as a readable summary rather than
                  // "[object Object]"; e.g. "2 × (Ø600 @0°, Ø720 @180°)".
                  let display: string;
                  if (Array.isArray(v)) {
                    const items = (v as Array<Record<string, unknown>>)
                      .filter((o) => Number(o?.diameter) > 0)
                      .map((o, i) => {
                        const ang = o.angle === undefined || o.angle === null || o.angle === ""
                          ? "auto" : `${Number(o.angle)}°`;
                        return `Ø${Number(o.diameter)} @${ang}`;
                      });
                    if (items.length === 0) return null;
                    display = `${items.length} × (${items.join(", ")})`;
                  } else {
                    display = `${String(v)}${typeof v === "number" ? " mm" : ""}`;
                  }
                  return (
                    <div key={k}>
                      <dt className="text-muted-foreground text-xs capitalize">{k.replace(/([A-Z])/g, " $1").trim()}</dt>
                      <dd className="font-medium text-sm">{display}</dd>
                    </div>
                  );
                })}
            </dl>
          </CardContent>
        </Card>

        <Card className="bg-card border-border flex-1">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Material Takeoff</CardTitle>
          </CardHeader>
          <CardContent>
            {takeoffLoading ? (
              <div className="space-y-3">
                {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-4 w-full" />)}
              </div>
            ) : takeoff ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <p className="text-muted-foreground text-xs">Concrete Volume</p>
                    <p className="font-semibold">{takeoff.concreteVolume.toFixed(3)} m³</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground text-xs">Concrete Weight</p>
                    <p className="font-semibold">{takeoff.concreteWeight.toLocaleString()} kg</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground text-xs">Total Steel</p>
                    <p className="font-semibold text-blue-400">{takeoff.totalSteelWeight.toFixed(1)} kg</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground text-xs">Shipping Wt.</p>
                    <p className="font-semibold text-primary">{takeoff.shippingWeight.toLocaleString()} kg</p>
                  </div>
                </div>
                {takeoff.steelByDiameter.length > 0 && (
                  <div className="border-t border-border pt-3">
                    <p className="text-xs font-medium text-muted-foreground mb-2">Steel by Diameter</p>
                    <div className="space-y-1">
                      {takeoff.steelByDiameter
                        .sort((a, b) => a.diameter - b.diameter)
                        .map(s => (
                          <div key={s.diameter} className="flex justify-between text-xs">
                            <span className="text-muted-foreground">T{s.diameter}</span>
                            <span className="font-mono font-medium">{s.totalWeight.toFixed(1)} kg</span>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">No data available.</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* 3D Viewer */}
      <div className="xl:col-span-2">
        <Card className="h-full flex flex-col bg-card border-border overflow-hidden relative min-h-[440px]">
          {/* Component toggles + legend */}
          <div className="absolute top-3 right-3 z-10 bg-background/85 backdrop-blur-sm px-3 py-2 rounded-lg border border-border shadow-sm grid grid-cols-2 gap-x-4 gap-y-1.5">
            {GROUPS.map((g) => (
              <div key={g.key} className="flex items-center justify-between gap-2">
                <Label htmlFor={`tog-${g.key}`} className="text-xs flex items-center gap-1.5 cursor-pointer">
                  <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: g.color }} />
                  {g.label}
                </Label>
                <Switch id={`tog-${g.key}`} checked={vis[g.key]} onCheckedChange={() => toggle(g.key)} />
              </div>
            ))}
          </div>
          <div className="flex-1 bg-slate-950">
            {canUseWebGL() ? (
              <WebGLErrorBoundary>
                <Canvas camera={{ position: [4, 3, 5], fov: 45 }}>
                  <ambientLight intensity={0.6} />
                  <directionalLight position={[8, 10, 5]} intensity={1.2} castShadow />
                  <directionalLight position={[-5, -5, -5]} intensity={0.3} />
                  <ElementModel
                    element={element}
                    bars={bars as Bar[]}
                    vis={vis}
                  />
                  <EmbeddedMarkers element={element} sc={sc} show={vis.embedded} />
                  <OrbitControls makeDefault enableDamping dampingFactor={0.08} />
                  <gridHelper args={[10, 10, "#1e3a5f", "#172030"]} position={[0, -2.5, 0]} />
                </Canvas>
              </WebGLErrorBoundary>
            ) : (
              <Viewer3DFallback />
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
