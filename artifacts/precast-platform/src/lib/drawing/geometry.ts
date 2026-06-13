import type { Element, ReinforcementBar } from "@workspace/api-client-react";
import { getOpenings } from "@/lib/openings";

export type Pt = [number, number];

export type Layer = "CONCRETE" | "REBAR" | "TEXT" | "DIM" | "VOID";

export interface DrawEntity {
  type: "line" | "circle" | "polyline" | "text";
  layer: Layer;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  cx?: number;
  cy?: number;
  r?: number;
  points?: Pt[];
  closed?: boolean;
  tx?: number;
  ty?: number;
  text?: string;
  size?: number;
  anchor?: "start" | "middle" | "end";
  dashed?: boolean;
  weight?: number;
}

export interface DrawView {
  name: string;
  entities: DrawEntity[];
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface DrawingModel {
  title: string;
  subtitle: string;
  views: DrawView[];
  notes: string[];
  bbsAvailable: boolean;
}

const CIRCULAR = new Set([
  "pipe",
  "jacking_pipe",
  "manhole_ring",
  "manhole_base",
  "chamber",
  "catch_pit",
  "cone_section",
]);

const BOX = new Set([
  "box_culvert",
  "rectangular_utility_chamber",
  "u_drain",
  "l_wall",
  "tunnel_segment",
]);

function num(dims: Record<string, unknown>, key: string, dflt = 0): number {
  const v = Number(dims[key]);
  return Number.isFinite(v) && v !== 0 ? v : dflt;
}

function boundsOf(entities: DrawEntity[]): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const acc = (x: number, y: number) => {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };
  for (const e of entities) {
    if (e.type === "line") {
      acc(e.x1!, e.y1!);
      acc(e.x2!, e.y2!);
    } else if (e.type === "circle") {
      acc(e.cx! - e.r!, e.cy! - e.r!);
      acc(e.cx! + e.r!, e.cy! + e.r!);
    } else if (e.type === "polyline") {
      for (const [x, y] of e.points!) acc(x, y);
    } else if (e.type === "text") {
      acc(e.tx!, e.ty!);
    }
  }
  if (!Number.isFinite(minX)) {
    minX = 0;
    minY = 0;
    maxX = 1;
    maxY = 1;
  }
  return { minX, minY, maxX, maxY };
}

function makeView(name: string, entities: DrawEntity[]): DrawView {
  return { name, entities, ...boundsOf(entities) };
}

function line(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  layer: Layer = "CONCRETE",
  dashed = false,
): DrawEntity {
  return { type: "line", layer, x1, y1, x2, y2, dashed };
}

function circle(
  cx: number,
  cy: number,
  r: number,
  layer: Layer = "CONCRETE",
  dashed = false,
): DrawEntity {
  return { type: "circle", layer, cx, cy, r, dashed };
}

function rect(
  x: number,
  y: number,
  w: number,
  h: number,
  layer: Layer = "CONCRETE",
  dashed = false,
): DrawEntity {
  return {
    type: "polyline",
    layer,
    closed: true,
    dashed,
    points: [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ],
  };
}

function text(
  tx: number,
  ty: number,
  t: string,
  size = 60,
  anchor: "start" | "middle" | "end" = "middle",
  layer: Layer = "TEXT",
): DrawEntity {
  return { type: "text", layer, tx, ty, text: t, size, anchor };
}

// Horizontal dimension below a span (y is the dimension line position).
function dimH(
  x1: number,
  x2: number,
  y: number,
  label: string,
  size = 60,
): DrawEntity[] {
  const tick = size * 0.6;
  return [
    line(x1, y, x2, y, "DIM"),
    line(x1, y - tick, x1, y + tick, "DIM"),
    line(x2, y - tick, x2, y + tick, "DIM"),
    text((x1 + x2) / 2, y - size * 0.4, label, size, "middle", "DIM"),
  ];
}

// Vertical dimension to the side (x is the dimension line position).
function dimV(
  y1: number,
  y2: number,
  x: number,
  label: string,
  size = 60,
): DrawEntity[] {
  const tick = size * 0.6;
  return [
    line(x, y1, x, y2, "DIM"),
    line(x - tick, y1, x + tick, y1, "DIM"),
    line(x - tick, y2, x + tick, y2, "DIM"),
    text(x - size * 0.4, (y1 + y2) / 2, label, size, "middle", "DIM"),
  ];
}

interface ZoneInfo {
  zone: string;
  diameter: number;
  spacing: number | null;
  barMark: string;
  count: number;
}

function summariseZones(bars: ReinforcementBar[]): ZoneInfo[] {
  const map = new Map<string, ZoneInfo>();
  for (const b of bars) {
    const key = (b.zone || b.barType || "MAIN").toUpperCase();
    const existing = map.get(key);
    if (existing) {
      existing.count += b.quantity;
    } else {
      map.set(key, {
        zone: key,
        diameter: b.diameter,
        spacing: b.spacing ?? null,
        barMark: b.barMark,
        count: b.quantity,
      });
    }
  }
  return [...map.values()];
}

function callout(z: ZoneInfo): string {
  const sp = z.spacing ? ` @ ${z.spacing}` : "";
  return `${z.barMark}: T${z.diameter}${sp} — ${z.zone.replace(/_/g, " ")}`;
}

function zoneCallout(bars: ReinforcementBar[], match: RegExp): string | null {
  const z = summariseZones(bars).find((s) => match.test(s.zone));
  return z ? `T${z.diameter}${z.spacing ? ` @ ${z.spacing}` : ""}` : null;
}

function buildNotes(
  element: Element,
  dims: Record<string, unknown>,
  bars: ReinforcementBar[],
): string[] {
  const notes: string[] = [];
  notes.push(`Concrete grade: ${element.concreteGrade}`);
  notes.push(`Nominal cover: ${element.cover} mm`);
  notes.push("Reinforcement to BS 8666:2020. All dimensions in mm.");
  if (element.concreteVolume != null)
    notes.push(`Concrete volume: ${element.concreteVolume.toFixed(3)} m³`);
  if (element.steelWeight != null)
    notes.push(`Steel weight: ${element.steelWeight.toFixed(1)} kg`);
  const openings = getOpenings(dims);
  if (openings.length > 0) {
    const dias = [...new Set(openings.map((o) => o.diameter))];
    if (dias.length === 1) {
      notes.push(`${openings.length} no. openings ⌀${dias[0]} mm.`);
    } else {
      notes.push(
        `${openings.length} no. openings (${openings
          .map((o) => `⌀${o.diameter}`)
          .join(", ")} mm).`,
      );
    }
  }
  for (const z of summariseZones(bars)) notes.push(callout(z));
  return notes;
}

// ---- Circular elements (pipes, rings, chambers, cones) ----
function buildCircular(
  element: Element,
  dims: Record<string, unknown>,
  bars: ReinforcementBar[],
): DrawView[] {
  const OD = num(dims, "externalDiameter", 1200);
  const ID = num(dims, "internalDiameter", OD * 0.8);
  const wall = num(dims, "wallThickness", (OD - ID) / 2 || 100);
  const H = num(dims, "height", 1000);
  const base = num(dims, "baseThickness", element.elementType === "manhole_base" ? 200 : 0);
  const topDia = num(dims, "topDiameter", element.elementType === "cone_section" ? OD * 0.6 : OD);
  const ro = OD / 2;
  const ri = ID / 2;

  // PLAN
  const plan: DrawEntity[] = [];
  plan.push(circle(0, 0, ro, "CONCRETE"));
  plan.push(circle(0, 0, ri, "VOID"));
  // ring rebar (mid-wall)
  plan.push(circle(0, 0, (ro + ri) / 2, "REBAR", true));
  // vertical bars as dots around the centreline
  const nVert = Math.max(8, Math.round((Math.PI * (ro + ri)) / 150));
  const rb = (ro + ri) / 2;
  for (let i = 0; i < nVert; i++) {
    const a = (2 * Math.PI * i) / nVert;
    plan.push(circle(rb * Math.cos(a), rb * Math.sin(a), Math.max(12, OD * 0.012), "REBAR"));
  }
  // openings in plan (each at its own diameter; nib drawn as a collar ring)
  const openings = getOpenings(dims);
  if (openings.length > 0) {
    openings.forEach((o, i) => {
      // Per-opening plan bearing (degrees); falls back to even spacing when unset.
      const deg = o.angle ?? (360 * i) / openings.length;
      const a = (deg * Math.PI) / 180;
      const cx = rb * Math.cos(a);
      const cy = rb * Math.sin(a);
      if (o.nibWidth > 0 && o.nibHeight > 0) {
        // Plan footprint of the nib block: nibWidth wide (tangential), spanning
        // the wall and projecting one wall thickness out (radial depth = 2·wall).
        // Oriented to the opening's radial axis so non-cardinal openings draw true.
        const bw = o.nibWidth;
        const bd = 2 * wall;
        const tx = -Math.sin(a), ty = Math.cos(a); // tangential unit
        const rx = Math.cos(a), ry = Math.sin(a); // radial unit
        const corner = (u: number, v: number): [number, number] => [
          cx + u * tx + v * rx,
          cy + u * ty + v * ry,
        ];
        plan.push({
          type: "polyline",
          layer: "CONCRETE",
          closed: true,
          dashed: true,
          points: [
            corner(-bw / 2, -bd / 2),
            corner(bw / 2, -bd / 2),
            corner(bw / 2, bd / 2),
            corner(-bw / 2, bd / 2),
          ],
        });
      }
      plan.push(circle(cx, cy, o.diameter / 2, "VOID", true));
    });
  }
  plan.push(...dimH(-ro, ro, ro + OD * 0.18, `⌀${OD} O/D`));
  plan.push(...dimH(-ri, ri, ri + ID * 0.12, `⌀${ID} I/D`));
  const ringNote = zoneCallout(bars, /RING|CIRCUMFERENTIAL|LINK|HELI/);
  if (ringNote) plan.push(text(0, -ro - OD * 0.12, `Rings ${ringNote}`, OD * 0.06));

  // SECTION (vertical cut through the wall + base)
  const sec: DrawEntity[] = [];
  const totalH = H + base;
  // left wall, right wall, base slab
  const leftOuter = -ro;
  const rightOuter = ro;
  // taper for cone
  const topRo = topDia / 2;
  if (element.elementType === "cone_section" && topRo !== ro) {
    sec.push({
      type: "polyline",
      layer: "CONCRETE",
      closed: true,
      points: [
        [-ro, base],
        [-ri, base],
        [-topRo + wall, totalH],
        [-topRo, totalH],
      ],
    });
    sec.push({
      type: "polyline",
      layer: "CONCRETE",
      closed: true,
      points: [
        [ro, base],
        [ri, base],
        [topRo - wall, totalH],
        [topRo, totalH],
      ],
    });
  } else {
    sec.push(rect(leftOuter, base, wall, H, "CONCRETE"));
    sec.push(rect(rightOuter - wall, base, wall, H, "CONCRETE"));
    // vertical bars in each wall
    sec.push(line(leftOuter + wall / 2, base, leftOuter + wall / 2, totalH, "REBAR", true));
    sec.push(line(rightOuter - wall / 2, base, rightOuter - wall / 2, totalH, "REBAR", true));
  }
  if (base > 0) {
    sec.push(rect(leftOuter, 0, OD, base, "CONCRETE"));
    // base mesh
    sec.push(line(leftOuter + wall, base * 0.3, rightOuter - wall, base * 0.3, "REBAR", true));
    sec.push(line(leftOuter + wall, base * 0.7, rightOuter - wall, base * 0.7, "REBAR", true));
  }
  // shear nib = a solid rectangular concrete block that locally thickens the
  // wall around each penetration; spans the wall and projects out past each face
  if (openings.some((o) => o.nibWidth > 0 && o.nibHeight > 0)) {
    for (const o of openings) {
      if (o.nibWidth <= 0 || o.nibHeight <= 0) continue;
      const oy = base + (o.elevation > 0 ? Math.min(o.elevation, H) : H * 0.5);
      // Block height (vertical) = nibHeight; spans the wall and projects one wall
      // thickness out past each face (radial depth = 2·wall). The block rests on
      // the base: clamp its bottom to floor level (0) so it never clips below.
      const ch = o.nibHeight;
      const d = wall * 2;
      const nibBottom = Math.max(0, Math.min(oy - ch / 2, totalH - ch));
      sec.push(rect(leftOuter - wall, nibBottom, d, ch, "CONCRETE"));
      sec.push(rect(rightOuter - wall, nibBottom, d, ch, "CONCRETE"));
    }
    sec.push(text(0, base + H * 0.5, `SHEAR NIB BLOCK`, OD * 0.05));
  }
  sec.push(...dimV(0, totalH, leftOuter - OD * 0.18, `${totalH} HT`));
  sec.push(...dimH(leftOuter, rightOuter, totalH + OD * 0.18, `⌀${OD}`));
  if (wall > 0)
    sec.push(text(leftOuter + wall / 2, totalH + OD * 0.05, `WT ${wall}`, OD * 0.05));
  const vertNote = zoneCallout(bars, /VERTICAL|LONGITUDIN|MAIN/);
  if (vertNote) sec.push(text(0, totalH * 0.5, `Vert ${vertNote}`, OD * 0.05));

  // ELEVATION (external face — hidden bore dashed, ring bars, openings)
  const elev: DrawEntity[] = [];
  const elevTopRo = element.elementType === "cone_section" && topRo !== ro ? topRo : ro;
  if (elevTopRo !== ro) {
    elev.push({
      type: "polyline",
      layer: "CONCRETE",
      closed: true,
      points: [
        [-ro, base],
        [ro, base],
        [elevTopRo, totalH],
        [-elevTopRo, totalH],
      ],
    });
  } else {
    elev.push(rect(-ro, base, OD, H, "CONCRETE"));
  }
  if (base > 0) elev.push(rect(-ro, 0, OD, base, "CONCRETE"));
  // hidden internal bore
  elev.push(line(-ri, base, -elevTopRo + wall, totalH, "VOID", true));
  elev.push(line(ri, base, elevTopRo - wall, totalH, "VOID", true));
  // ring bars as horizontal dashed lines
  const ringSp = num(dims, "ringSpacing", 200);
  const nR = Math.max(2, Math.min(12, Math.round(H / ringSp)));
  for (let i = 1; i < nR; i++) {
    const y = base + (H * i) / nR;
    elev.push(line(-ro, y, ro, y, "REBAR", true));
  }
  // openings on face — each at its own diameter, with nib collar ring
  openings.forEach((o, i) => {
    const x = openings.length === 1 ? 0 : -ro + (OD * (i + 1)) / (openings.length + 1);
    const oy = base + (o.elevation > 0 ? Math.min(o.elevation, H) : H * 0.5);
    if (o.nibWidth > 0 && o.nibHeight > 0) {
      // Block face on the external face = nibWidth (wide) × nibHeight (tall);
      // bottom clamped to floor level (0) so the block rests on the base.
      const nibBottom = Math.max(0, Math.min(oy - o.nibHeight / 2, totalH - o.nibHeight));
      elev.push(rect(x - o.nibWidth / 2, nibBottom, o.nibWidth, o.nibHeight, "CONCRETE", true));
    }
    elev.push(circle(x, oy, o.diameter / 2, "VOID", true));
  });
  if (openings.some((o) => o.nibWidth > 0 && o.nibHeight > 0))
    elev.push(text(0, base + H * 0.5, `NIB BLOCK`, OD * 0.05));
  elev.push(...dimV(0, totalH, -ro - OD * 0.18, `${totalH} HT`));
  elev.push(...dimH(-ro, ro, totalH + OD * 0.18, `⌀${OD}`));

  return [
    makeView("PLAN", plan),
    makeView("ELEVATION", elev),
    makeView("SECTION A-A", sec),
  ];
}

// ---- Box / rectangular sectioned elements ----
function buildBox(
  element: Element,
  dims: Record<string, unknown>,
  bars: ReinforcementBar[],
): DrawView[] {
  const IW = num(dims, "internalWidth", num(dims, "width", 1000));
  const IH = num(dims, "internalHeight", num(dims, "height", 1000));
  const wall = num(dims, "wallThickness", 150);
  const topT = num(dims, "topSlabThickness", wall);
  const botT = num(dims, "bottomSlabThickness", num(dims, "baseThickness", wall));
  const L = num(dims, "length", 1000);
  const openings = getOpenings(dims);

  const OW = IW + 2 * wall;
  const OH = IH + topT + botT;

  // SECTION (cross-section of the box)
  const sec: DrawEntity[] = [];
  sec.push(rect(0, 0, OW, OH, "CONCRETE"));
  sec.push(rect(wall, botT, IW, IH, "VOID"));
  // rebar loop inside walls/slabs
  const c = element.cover;
  sec.push(rect(c, c, OW - 2 * c, OH - 2 * c, "REBAR", true));
  sec.push(rect(wall - c, botT - c, IW + 2 * c, IH + 2 * c, "REBAR", true));
  sec.push(...dimH(0, OW, OH + OW * 0.14, `${OW} O/W`));
  sec.push(...dimH(wall, wall + IW, botT - botT * 0.5 - OW * 0.06, `${IW} I/W`));
  sec.push(...dimV(0, OH, -OW * 0.14, `${OH} O/H`));
  sec.push(text(wall / 2, OH + OW * 0.04, `WT ${wall}`, OW * 0.045));
  const wn = zoneCallout(bars, /WALL|VERTICAL|MAIN/);
  if (wn) sec.push(text(OW / 2, OH * 0.6, `Wall ${wn}`, OW * 0.045));
  const sln = zoneCallout(bars, /SLAB|TOP|BOTTOM|HORIZONTAL|DISTRIBUT/);
  if (sln) sec.push(text(OW / 2, botT * 0.5 || OH * 0.06, `Slab ${sln}`, OW * 0.045));
  // shear nib = a solid rectangular concrete block that locally thickens the wall
  // around each penetration; spans the wall and projects out past each side face
  if (openings.some((o) => o.nibWidth > 0 && o.nibHeight > 0)) {
    for (const o of openings) {
      if (o.nibWidth <= 0 || o.nibHeight <= 0) continue;
      const oy = o.elevation > 0 ? Math.min(botT + o.elevation, OH) : botT + IH * 0.5;
      // Block height (vertical) = nibHeight; spans the wall and projects one wall
      // thickness out past each side face (depth = 2·wall).
      const ch = o.nibHeight;
      const d = wall * 2;
      sec.push(rect(-wall, oy - ch / 2, d, ch, "CONCRETE"));
      sec.push(rect(OW - wall, oy - ch / 2, d, ch, "CONCRETE"));
    }
    sec.push(text(OW / 2, botT + IH * 0.5, `NIB BLOCK`, OW * 0.045));
  }

  // PLAN (looking down — length × outer width)
  const plan: DrawEntity[] = [];
  plan.push(rect(0, 0, L, OW, "CONCRETE"));
  plan.push(rect(0, wall, L, IW, "VOID", true));
  plan.push(...dimH(0, L, OW + L * 0.1, `${L} LENGTH`));
  plan.push(...dimV(0, OW, -L * 0.06, `${OW}`));

  // ELEVATION (side view — length × outer height, hidden bore dashed)
  const elev: DrawEntity[] = [];
  elev.push(rect(0, 0, L, OH, "CONCRETE"));
  elev.push(line(0, botT, L, botT, "VOID", true));
  elev.push(line(0, botT + IH, L, botT + IH, "VOID", true));
  // longitudinal bars
  elev.push(line(c, c, L - c, c, "REBAR", true));
  elev.push(line(c, OH - c, L - c, OH - c, "REBAR", true));
  // openings on the side face — each at its own diameter, with nib collar ring
  if (openings.length > 0) {
    openings.forEach((o, i) => {
      const x = (L * (i + 1)) / (openings.length + 1);
      const oy = o.elevation > 0 ? Math.min(botT + o.elevation, OH) : OH * 0.5;
      if (o.nibWidth > 0 && o.nibHeight > 0) {
        // Block face on the side face = nibWidth (wide) × nibHeight (tall).
        elev.push(rect(x - o.nibWidth / 2, oy - o.nibHeight / 2, o.nibWidth, o.nibHeight, "CONCRETE", true));
      }
      elev.push(circle(x, oy, o.diameter / 2, "VOID", true));
    });
    const dias = [...new Set(openings.map((o) => o.diameter))];
    const label =
      dias.length === 1
        ? `${openings.length} no. openings ⌀${dias[0]}`
        : `${openings.length} no. openings (${dias.map((d) => `⌀${d}`).join(", ")})`;
    elev.push(text(L / 2, OH + L * 0.05, label, OH * 0.05));
  }
  const ln = zoneCallout(bars, /LONGITUDIN|DISTRIBUT|MAIN/);
  if (ln) elev.push(text(L / 2, OH * 0.5, `Long. ${ln}`, OH * 0.05));
  elev.push(...dimH(0, L, OH + L * 0.1, `${L} LENGTH`));
  elev.push(...dimV(0, OH, -L * 0.06, `${OH} O/H`));

  return [
    makeView("PLAN", plan),
    makeView("ELEVATION", elev),
    makeView("SECTION A-A", sec),
  ];
}

// ---- Linear / panel elements (beams, columns, slabs, panels, piles) ----
function buildPanel(
  element: Element,
  dims: Record<string, unknown>,
  bars: ReinforcementBar[],
): DrawView[] {
  const L = num(dims, "length", num(dims, "height", 2000));
  const W = num(dims, "width", num(dims, "externalDiameter", 400));
  const Tk = num(dims, "thickness", num(dims, "height", num(dims, "width", 400)));
  const c = element.cover;
  const nibW = num(dims, "shearNibWidth", num(dims, "nibWidth"));
  const nibH = num(dims, "shearNibHeight", num(dims, "nibHeight"));
  const ow = num(dims, "openingWidth");
  const oh = num(dims, "openingHeight");
  const openings = getOpenings(dims);

  // ELEVATION (length × depth)
  const elev: DrawEntity[] = [];
  const depth = num(dims, "height", Tk);
  elev.push(rect(0, 0, L, depth, "CONCRETE"));
  elev.push(line(c, c, L - c, c, "REBAR", true));
  elev.push(line(c, depth - c, L - c, depth - c, "REBAR", true));
  // stirrups
  const nLink = Math.max(2, Math.round(L / 250));
  for (let i = 0; i <= nLink; i++) {
    const x = c + ((L - 2 * c) * i) / nLink;
    elev.push(rect(x, c, 1, depth - 2 * c, "REBAR", true));
  }
  // openings on the face — rectangular (ow×oh) or per-opening circular
  if (ow > 0 && oh > 0) {
    const rc = Math.max(num(dims, "openingCount"), 1);
    for (let i = 0; i < rc; i++) {
      const x = (L * (i + 1)) / (rc + 1);
      elev.push(rect(x - ow / 2, depth * 0.5 - oh / 2, ow, oh, "VOID", true));
    }
    elev.push(text(L / 2, depth + L * 0.03, `${rc} no. openings ${ow}×${oh}`, depth * 0.06));
  } else if (openings.length > 0) {
    openings.forEach((o, i) => {
      const x = (L * (i + 1)) / (openings.length + 1);
      const oy = o.elevation > 0 ? Math.min(o.elevation, depth) : depth * 0.5;
      elev.push(circle(x, oy, o.diameter / 2, "VOID", true));
    });
    const dias = [...new Set(openings.map((o) => o.diameter))];
    const label =
      dias.length === 1
        ? `${openings.length} no. openings ⌀${dias[0]}`
        : `${openings.length} no. openings (${dias.map((d) => `⌀${d}`).join(", ")})`;
    elev.push(text(L / 2, depth + L * 0.03, label, depth * 0.06));
  }
  // shear nib — a solid rectangular concrete block around each circular
  // penetration; falls back to a legacy end corbel when there are no openings.
  if (openings.some((o) => o.nibWidth > 0 && o.nibHeight > 0)) {
    openings.forEach((o, i) => {
      if (o.nibWidth <= 0 || o.nibHeight <= 0) return;
      const x = (L * (i + 1)) / (openings.length + 1);
      const oy = o.elevation > 0 ? Math.min(o.elevation, depth) : depth * 0.5;
      // Block face = nibWidth (wide) × nibHeight (tall) around the penetration.
      elev.push(rect(x - o.nibWidth / 2, oy - o.nibHeight / 2, o.nibWidth, o.nibHeight, "CONCRETE"));
    });
    elev.push(
      text(L / 2, depth + L * 0.07, `Shear nib block around each opening`, depth * 0.05),
    );
  } else if (nibW > 0 && nibH > 0) {
    elev.push(rect(L, depth * 0.5 - nibH / 2, nibW, nibH, "CONCRETE"));
    elev.push(
      text(L + nibW, depth * 0.5 + nibH, `NIB ${nibW}×${nibH}`, depth * 0.06, "end"),
    );
  }
  const en = zoneCallout(bars, /MAIN|LONGITUDIN|BOTTOM|TOP/);
  if (en) elev.push(text(L / 2, depth * 0.5, `Main ${en}`, depth * 0.06));
  elev.push(...dimH(0, L, depth + L * 0.06, `${L} LENGTH`));
  elev.push(...dimV(0, depth, -L * 0.04, `${depth}`));

  // SECTION (width × depth)
  const sec: DrawEntity[] = [];
  sec.push(rect(0, 0, W, depth, "CONCRETE"));
  sec.push(rect(c, c, W - 2 * c, depth - 2 * c, "REBAR", true));
  // corner bars
  for (const [bx, by] of [
    [c, c],
    [W - c, c],
    [c, depth - c],
    [W - c, depth - c],
  ] as Pt[]) {
    sec.push(circle(bx, by, Math.max(10, W * 0.03), "REBAR"));
  }
  sec.push(...dimH(0, W, depth + W * 0.18, `${W} WIDTH`));
  sec.push(...dimV(0, depth, -W * 0.18, `${depth} DEPTH`));
  const mn = zoneCallout(bars, /MAIN|LONGITUDIN|BOTTOM|TOP/);
  if (mn) sec.push(text(W / 2, depth * 0.45, mn, W * 0.08));
  const lk = zoneCallout(bars, /LINK|STIRRUP|SHEAR|TIE/);
  if (lk) sec.push(text(W / 2, depth * 0.7, `Links ${lk}`, W * 0.07));

  // PLAN (top view — length × width)
  const plan: DrawEntity[] = [];
  plan.push(rect(0, 0, L, W, "CONCRETE"));
  const nMain = Math.max(2, Math.min(8, Math.round(W / 150)));
  for (let i = 0; i < nMain; i++) {
    const y = c + ((W - 2 * c) * i) / Math.max(1, nMain - 1);
    plan.push(line(c, y, L - c, y, "REBAR", true));
  }
  plan.push(...dimH(0, L, W + L * 0.05, `${L} LENGTH`));
  plan.push(...dimV(0, W, -L * 0.04, `${W} WIDTH`));

  return [
    makeView("ELEVATION", elev),
    makeView("PLAN", plan),
    makeView("SECTION A-A", sec),
  ];
}

function buildGeneric(dims: Record<string, unknown>): DrawView[] {
  const L = num(dims, "length", num(dims, "width", 1000));
  const H = num(dims, "height", num(dims, "thickness", 1000));
  const v: DrawEntity[] = [];
  v.push(rect(0, 0, L, H, "CONCRETE"));
  v.push(...dimH(0, L, H + L * 0.1, `${L}`));
  v.push(...dimV(0, H, -L * 0.08, `${H}`));
  v.push(text(L / 2, H / 2, "CUSTOM ELEMENT", L * 0.06));
  return [makeView("ELEVATION", v)];
}

export function computeDrawingModel(
  element: Element,
  bars: ReinforcementBar[],
): DrawingModel {
  const dims = (element.dimensions ?? {}) as Record<string, unknown>;
  let views: DrawView[];
  if (CIRCULAR.has(element.elementType)) views = buildCircular(element, dims, bars);
  else if (BOX.has(element.elementType)) views = buildBox(element, dims, bars);
  else if (element.elementType === "custom") views = buildGeneric(dims);
  else views = buildPanel(element, dims, bars);

  return {
    title: element.name,
    subtitle: `${element.elementType.replace(/_/g, " ").toUpperCase()}  ·  ${
      element.drawingNumber ? `DWG ${element.drawingNumber}  ·  ` : ""
    }REV ${element.revision}`,
    views,
    notes: buildNotes(element, dims, bars),
    bbsAvailable: bars.length > 0,
  };
}
