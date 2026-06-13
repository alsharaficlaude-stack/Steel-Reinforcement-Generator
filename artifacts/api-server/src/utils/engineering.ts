export const STEEL_UNIT_WEIGHT: Record<number, number> = {
  6: 0.222, 8: 0.395, 10: 0.617, 12: 0.888, 16: 1.579, 20: 2.466,
  25: 3.854, 32: 6.313, 40: 9.865,
};

export interface BarCalcInput {
  diameter: number;
  quantity: number;
  shapeCode: string;
  dimensionA?: number | null;
  dimensionB?: number | null;
  dimensionC?: number | null;
  dimensionD?: number | null;
}

// ─── Engineering-rule core ───────────────────────────────────────────────────
// Centralised constants and helpers applied across every generator so the rules
// are enforced consistently and are easy to audit/tune.
export const DEFAULT_COVER = 40;            // mm — nominal cover to reinforcement
export const MIN_VERTICAL_BARS = 8;         // minimum vertical bars around a wall
export const MIN_RING_SPACING = 150;        // mm
export const MAX_RING_SPACING = 300;        // mm
export const MIN_VERTICAL_BAR_SPACING = 75; // mm — practical minimum clear pitch for wall bars
export const CONCRETE_DENSITY = 2400;       // kg/m³

/** Lap length per BS8666 practice — 50× bar diameter. */
export function lapLength(diameter: number): number {
  return 50 * diameter;
}

/** Anchorage / development length into adjoining members (≈ 40× dia, min 300). */
export function anchorageLength(diameter: number): number {
  return Math.max(300, 40 * diameter);
}

/** Clamp a requested ring/link spacing into the allowable 150–300 mm band. */
export function clampRingSpacing(spacing: number): number {
  return Math.min(MAX_RING_SPACING, Math.max(MIN_RING_SPACING, spacing));
}

/**
 * Number of bars evenly distributed around a circle of the given mean diameter
 * at (approximately) the requested spacing, never fewer than `minCount`.
 */
export function barsAround(meanDiameter: number, spacing: number, minCount = 0): number {
  const circ = Math.PI * Math.max(0, meanDiameter);
  const n = Math.round(circ / Math.max(1, spacing));
  return Math.max(minCount, Math.max(2, n));
}

// BS8666:2020 Table 2 — minimum scheduling (former) radius, measured to the bar
// centre line. Discrete values for the standard preferred sizes; the formula
// fallback (2d for ≤16mm, 3.5d above) reproduces the table exactly for those
// sizes and gives a sensible value for any non-standard diameter.
const SCHEDULING_RADIUS: Record<number, number> = {
  6: 12, 8: 16, 10: 20, 12: 24, 16: 32, 20: 70, 25: 87, 32: 112, 40: 140,
};
export function minScheduleRadius(diameter: number): number {
  return SCHEDULING_RADIUS[diameter] ?? (diameter <= 16 ? 2 * diameter : 3.5 * diameter);
}

/**
 * BS8666:2020 bending allowance — the length "lost" at a bend because shape
 * dimensions (A, B, …) are measured to the outside of the bar at the theoretical
 * intersection of the legs, while the cut length follows the bar centre line.
 *
 * For the standard 90° bend the standard publishes the value used in its Table 3
 * formulae: 0.5r + d. For any other angle we use the exact centre-line geometry —
 * the straight tangent length counted twice in the dimensions, minus the true arc
 * length — so non-orthogonal bends (e.g. 135° link hooks) deduct correctly.
 */
export function bendAllowance(
  angleDeg: number,
  diameter: number,
  radius = minScheduleRadius(diameter),
): number {
  if (angleDeg <= 0) return 0;
  if (angleDeg === 90) return 0.5 * radius + diameter; // BS8666 Table 3 value
  const t = (angleDeg * Math.PI) / 180;
  const ded = 2 * (radius + diameter) * Math.tan(t / 2) - (radius + diameter / 2) * t;
  return Math.max(0, ded);
}

/**
 * Standard 135° link / stirrup end hook — the straight anchorage projection
 * beyond the bend. BS8666 minimum is the greater of 10× the bar diameter or
 * 75 mm (one such hook at each free end of a closed link).
 */
export function linkHookLength(diameter: number): number {
  return Math.max(10 * diameter, 75);
}

/**
 * Round a computed cut length to the BS8666 scheduling increment. Schedules are
 * specified to the nearest 25 mm by default (some specifications permit 5 mm).
 */
export function roundCutLength(mm: number, increment = 25): number {
  if (increment <= 0) return mm;
  return Math.round(mm / increment) * increment;
}

// BS8666:2020 shape catalogue — number of 90° bends for the codes whose cut
// length is (sum of the legs involved − n × bend allowance). Shapes with special
// geometry (straight, U-bars, closed links, circular, helix, custom) are handled
// explicitly in calcBar and are intentionally not listed here.
const BENDS_BY_CODE: Record<string, number> = {
  "11": 1, "12": 1, "13": 1, "14": 1, "15": 1,
  "21": 2, "22": 2, "23": 2, "24": 2, "27": 2, "28": 2,
  "31": 3, "32": 3, "34": 3, "35": 3, "36": 3, "38": 3,
};

// ─── Pluggable bending standards ─────────────────────────────────────────────
// The geometry that turns shape dimensions into a fabricable bar differs by
// detailing standard. A `StandardSpec` supplies the four things that vary —
// bend allowance, end-hook length, lap length and the scheduling increment — so
// `calcBar` produces correct numbers for British, American or a calibrated
// fabricator rule from the same shape definitions.
export type StandardKey = "BS8666" | "ACI318" | "SHOP";

export interface StandardSpec {
  key: StandardKey;
  label: string;
  /** Length "lost" per bend of the given angle, in mm. */
  bendAllowance(angleDeg: number, diameter: number): number;
  /** End-hook straight projection for closed links/stirrups, in mm. */
  hookLength(diameter: number): number;
  /** Lap/splice length for spliced bars (e.g. circular rings), in mm. */
  lapLength(diameter: number): number;
  /** Cut-length scheduling increment in mm; 1 = no rounding. */
  scheduleIncrement: number;
}

// BS8666:2020 — the platform's original behaviour (numbers unchanged).
const BS8666_SPEC: StandardSpec = {
  key: "BS8666",
  label: "BS 8666:2020 (British)",
  bendAllowance: (angleDeg, d) => bendAllowance(angleDeg, d),
  hookLength: (d) => linkHookLength(d),
  lapLength: (d) => lapLength(d),
  scheduleIncrement: 25,
};

// ACI 318 / ACI 315 (American). Standard bend diameters are 6·d_b inside (#3–#8,
// ≤25 mm) and 8·d_b for larger bars → former radius to the centre line of
// 3·d_b + d_b/2 (resp. 4·d_b + d_b/2). Stirrup/tie hooks project the greater of
// 6·d_b or 75 mm; tension laps are taken at 40·d_b (a Grade-60 Class-B
// simplification). Cut lengths are still scheduled to the 25 mm increment.
function aciBendRadius(d: number): number {
  const insideDia = (d <= 25 ? 6 : 8) * d;
  return insideDia / 2 + d / 2; // to the bar centre line
}
const ACI318_SPEC: StandardSpec = {
  key: "ACI318",
  label: "ACI 318 / ACI 315 (American)",
  bendAllowance: (angleDeg, d) => {
    if (angleDeg <= 0) return 0;
    const r = aciBendRadius(d);
    const t = (angleDeg * Math.PI) / 180;
    const ded = 2 * (r + d) * Math.tan(t / 2) - (r + d / 2) * t;
    return Math.max(0, ded);
  },
  hookLength: (d) => Math.max(6 * d, 75),
  lapLength: (d) => 40 * d,
  scheduleIncrement: 25,
};

// Calibrated fabricator ("shop") rule — reproduces existing Baniyas schedules:
// a flat 25 mm deduction per 90° bend regardless of bar size (e.g. cranked
// vertical 300+2150+200 → 2600 mm; base U-bar 300+2546+300 → 3096 mm), 60·d ring
// laps (matching the printed ring cut lengths, e.g. Ø2050 ring → 7400 mm), and NO
// scheduling round (their printed cut lengths are exact).
const SHOP_SPEC: StandardSpec = {
  key: "SHOP",
  label: "Shop rule (match current sheets)",
  bendAllowance: (angleDeg, _d) => Math.max(0, 25 * (angleDeg / 90)),
  hookLength: (d) => Math.max(5 * d, 75),
  lapLength: (d) => 60 * d,
  scheduleIncrement: 1,
};

const STANDARDS: Record<StandardKey, StandardSpec> = {
  BS8666: BS8666_SPEC,
  ACI318: ACI318_SPEC,
  SHOP: SHOP_SPEC,
};

/**
 * Resolve a stored standard value (e.g. `project.concreteStandard`,
 * `settings.defaultStandard`) to a `StandardSpec`. Tolerant of formatting and
 * unknown values — defaults to BS8666, the platform's historical behaviour.
 */
export function getStandard(key?: string | null): StandardSpec {
  const norm = String(key ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (norm.includes("ACI")) return ACI318_SPEC;
  if (norm.includes("SHOP") || norm.includes("BANIYAS")) return SHOP_SPEC;
  return BS8666_SPEC;
}

export function calcBar(data: BarCalcInput, standardKey?: string | null) {
  const { diameter, quantity, shapeCode } = data;
  const A = data.dimensionA ?? 0;
  const B = data.dimensionB ?? 0;
  const C = data.dimensionC ?? 0;
  const D = data.dimensionD ?? 0;

  const code = String(shapeCode).padStart(2, "0");

  const spec = getStandard(standardKey);
  const bend = spec.bendAllowance(90, diameter); // per 90° bend, per standard
  const sum = A + B + C + D;

  // Precise centre-line cut length per BS8666:2020 Table 3. Each branch applies
  // the correct per-shape formula; recognised multi-bend codes are driven by the
  // bend-count map; genuinely unsupported codes fall back to the leg sum rather
  // than being silently mis-deducted.
  let cutLength: number;

  if (code === "00" || code === "01") {
    cutLength = A; // straight bar
  } else if (code === "25" || code === "26") {
    cutLength = 2 * A + B - 2 * bend; // U-bar / hairpin: two legs (A) + base (B)
  } else if (code === "33" || code === "51") {
    // Closed rectangular link / stirrup: the four sides give three corner bends
    // plus two 135° anchorage hooks at the free ends.
    cutLength = 2 * (A + B) + 2 * spec.hookLength(diameter) - 3 * bend;
  } else if (code === "60") {
    // Closed circular ring (A = mean diameter): one full turn + a lap to close.
    cutLength = Math.PI * A + spec.lapLength(diameter);
  } else if (["67", "75", "76", "77"].includes(code)) {
    // Helix / spiral — scheduled length of one continuous turn (no per-turn lap).
    cutLength = Math.PI * A;
  } else if (code === "98" || code === "99") {
    // Custom shapes: the developed length is supplied directly (usually as A).
    cutLength = A > 0 ? A : sum;
  } else if (code in BENDS_BY_CODE) {
    const bends = BENDS_BY_CODE[code];
    const legs = [A, B, C, D].slice(0, bends + 1).reduce((acc, v) => acc + v, 0);
    cutLength = legs - bends * bend;
  } else {
    cutLength = sum; // unrecognised code — leg sum, no bend deduction applied
  }

  // Guard against pathological inputs (e.g. missing dims) producing ≤ 0.
  if (!(cutLength > 0)) cutLength = Math.max(A, sum, 0);

  // Schedule the cut length to the standard's increment for fabrication, but
  // keep the precise centre-line length for length/weight totals.
  const scheduled = roundCutLength(cutLength, spec.scheduleIncrement);
  const unitWeight = STEEL_UNIT_WEIGHT[diameter] ?? (diameter ** 2 * 0.00617);
  const totalLengthM = (cutLength / 1000) * quantity;
  const totalWeight = totalLengthM * unitWeight;

  return {
    cutLength: scheduled,
    totalLength: Number(totalLengthM.toFixed(3)),
    unitWeight: Number(unitWeight.toFixed(4)),
    totalWeight: Number(totalWeight.toFixed(3)),
  };
}

export interface SuggestedBar {
  barMark: string;
  barType: "main" | "stirrup" | "mesh" | "circular" | "link" | "distribution";
  diameter: number;
  quantity: number;
  shapeCode: string;
  zone?: string;
  spacing?: number;
  dimensionA?: number;
  dimensionB?: number;
  dimensionC?: number;
  dimensionD?: number;
  notes?: string;
}

// Small bar-list builder that auto-assigns sequential bar marks and returns a
// mutable reference to each pushed bar (so quantities can be adjusted later,
// e.g. when openings interrupt the cage).
function makeBuilder() {
  const bars: SuggestedBar[] = [];
  let mark = 0;
  const add = (bar: Omit<SuggestedBar, "barMark">): SuggestedBar => {
    mark += 1;
    const full: SuggestedBar = { barMark: String(mark), ...bar };
    bars.push(full);
    return full;
  };
  return { bars, add };
}

type Builder = ReturnType<typeof makeBuilder>;

function n(v: unknown, fallback = 0): number {
  const x = Number(v);
  return Number.isFinite(x) && x !== 0 ? x : (v === 0 || v === "0" ? 0 : fallback);
}

export interface Opening {
  diameter: number;
  elevation: number;
  /** Plan bearing around the chamber (degrees); undefined = auto even spacing. */
  angle?: number;
  nibWidth: number;
  nibHeight: number;
}

/**
 * Canonical pipe-opening list for an element. Prefers the per-opening
 * `dimensions.openings` array (each with its own diameter/elevation) and falls
 * back to the legacy single-diameter model (openingCount × openingDiameter at a
 * shared openingElevation) so older elements keep generating correctly.
 */
export function getOpenings(dims: Record<string, unknown>): Opening[] {
  const fbW = Number(dims.shearNibWidth ?? dims.nibWidth) || 0;
  const fbH = Number(dims.shearNibHeight ?? dims.nibHeight) || 0;
  // Honor an explicit per-opening value (including 0 = "no nib here"); only fall
  // back to the legacy shared nib when the row leaves it unset.
  const pickNib = (v: unknown, fb: number) => {
    if (v === undefined || v === null || v === "") return fb;
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0, n) : fb;
  };
  const numOrUndef = (v: unknown): number | undefined => {
    if (v === undefined || v === null || v === "") return undefined;
    const n = Number(v);
    return Number.isFinite(n) ? n : undefined;
  };
  const raw = (dims as { openings?: unknown }).openings;
  if (Array.isArray(raw) && raw.length > 0) {
    const list = raw
      .map((o) => {
        const obj = (o ?? {}) as Record<string, unknown>;
        return {
          diameter: Number(obj.diameter) || 0,
          elevation: Number(obj.elevation) || 0,
          angle: numOrUndef(obj.angle),
          nibWidth: pickNib(obj.nibWidth, fbW),
          nibHeight: pickNib(obj.nibHeight, fbH),
        };
      })
      .filter((o) => o.diameter > 0);
    if (list.length > 0) return list;
  }
  const count = Math.round(Number(dims.openingCount) || 0);
  const diameter = Number(dims.openingDiameter) || 0;
  const elevation = Number(dims.openingElevation) || 0;
  if (count > 0 && diameter > 0) {
    return Array.from({ length: count }, () => ({ diameter, elevation, nibWidth: fbW, nibHeight: fbH }));
  }
  return [];
}

/** Group openings by diameter, returning [diameter, count] pairs. */
function openingsByDiameter(openings: Opening[]): [number, number][] {
  const map = new Map<number, number>();
  for (const o of openings) {
    if (o.diameter > 0) map.set(o.diameter, (map.get(o.diameter) ?? 0) + 1);
  }
  return [...map.entries()];
}

// ─── Shared component generators ─────────────────────────────────────────────

/** Lifting steel: anchor bars, anchor support bars and local strengthening. */
function addLifting(b: Builder, cover: number, maxDimMm: number, heightMm: number) {
  const liftPoints = maxDimMm > 5000 ? 4 : 2;
  b.add({
    barType: "main", diameter: 16, quantity: liftPoints * 2, shapeCode: "25",
    zone: "LIFTING ANCHOR", dimensionA: Math.max(300, Math.round(heightMm * 0.6)),
    dimensionB: 200, notes: `${liftPoints} lift points — anchor hairpins`,
  });
  b.add({
    barType: "main", diameter: 16, quantity: liftPoints * 2, shapeCode: "00",
    zone: "LIFTING SUPPORT", dimensionA: 600, notes: "Anchor support bars",
  });
  b.add({
    barType: "distribution", diameter: 12, quantity: liftPoints * 2, shapeCode: "00",
    zone: "LIFTING LOCAL", dimensionA: 400, notes: "Local strengthening at lift points",
  });
}

/**
 * Shear-nib reinforcement — a solid rectangular concrete block/haunch that
 * locally thickens the wall around each pipe penetration (the pipe passes
 * through it). Each opening carries its own nib size, so identical openings are
 * grouped by (diameter, nibWidth, nibHeight); for every group it adds U-bars,
 * L-bars, closed stirrups and a development ring. Only openings with a sized nib
 * contribute.
 */
function addShearNib(
  b: Builder, cover: number, nibDia: number, openings: Opening[],
) {
  // Group identical nib blocks so the schedule stays compact.
  const groups = new Map<string, { dia: number; nibW: number; nibH: number; count: number }>();
  for (const o of openings) {
    if (o.diameter <= 0 || o.nibWidth <= 0 || o.nibHeight <= 0) continue;
    const key = `${o.diameter}|${o.nibWidth}|${o.nibHeight}`;
    const g = groups.get(key);
    if (g) g.count += 1;
    else groups.set(key, { dia: o.diameter, nibW: o.nibWidth, nibH: o.nibHeight, count: 1 });
  }
  if (groups.size === 0) return;
  const spacing = 150;
  for (const { dia, nibW, nibH, count: cnt } of groups.values()) {
    // The nib is a solid rectangular block whose face (in the wall plane) is
    // `nibW` (wide) × `nibH` (tall) — the overall block dimensions — with the
    // pipe bore (Ø dia) passing through it. Bars are distributed across the
    // block face: vertical lines over the width, horizontal lines up the height.
    const acrossW = Math.max(2, Math.round(nibW / spacing) + 1); // vertical bars over width
    const acrossH = Math.max(2, Math.round(nibH / spacing) + 1); // horizontal bars up height
    b.add({
      barType: "main", diameter: nibDia, quantity: acrossW * cnt, shapeCode: "25",
      zone: "SHEAR NIB U-BARS", spacing,
      dimensionA: Math.round(nibH - cover), dimensionB: Math.round(nibW),
      notes: `Block U-bars around Ø${dia} penetration`,
    });
    b.add({
      barType: "main", diameter: nibDia, quantity: acrossH * cnt, shapeCode: "11",
      zone: "SHEAR NIB L-BARS", spacing,
      dimensionA: Math.round(nibW + anchorageLength(nibDia)), dimensionB: Math.round(nibH),
      notes: "Block L-bars anchored into wall",
    });
    b.add({
      barType: "stirrup", diameter: nibDia, quantity: Math.max(acrossW, acrossH) * cnt, shapeCode: "51",
      zone: "SHEAR NIB STIRRUPS", spacing,
      dimensionA: Math.max(40, Math.round(nibW - 2 * cover)),
      dimensionB: Math.max(40, Math.round(nibH - 2 * cover)),
      notes: "Closed block stirrups (with hooks)",
    });
    b.add({
      barType: "circular", diameter: nibDia, quantity: 2 * cnt, shapeCode: "60",
      zone: "SHEAR NIB RING", dimensionA: Math.round(dia + 2 * cover),
      notes: "Development ring hugging penetration",
    });
  }
}

/**
 * Opening trimming steel for pipe penetrations. Adds trimmers, U-bars and extra
 * rings around each opening, and reduces the bars interrupted by the openings.
 * `interrupted` lets the caller pass cage bars whose quantity should be trimmed.
 */
function addOpenings(
  b: Builder, openings: Opening[], trimDia: number,
) {
  if (openings.length === 0) return;
  const lap = lapLength(trimDia);

  // One scheduled bar line per distinct opening diameter (quantity scaled by
  // how many openings share that diameter).
  for (const [dia, cnt] of openingsByDiameter(openings)) {
    b.add({
      barType: "main", diameter: trimDia, quantity: cnt * 4, shapeCode: "00",
      zone: "OPENING TRIMMER", dimensionA: Math.round(dia + 2 * lap),
      notes: `2 vert + 2 horiz trimmers per Ø${dia} opening`,
    });
    b.add({
      barType: "main", diameter: trimDia, quantity: cnt * 2, shapeCode: "25",
      zone: "OPENING U-BARS", dimensionA: Math.round(dia / 2 + lap), dimensionB: Math.round(dia),
      notes: "U-bars lapped past opening edge",
    });
    b.add({
      barType: "circular", diameter: trimDia, quantity: cnt * 2, shapeCode: "60",
      zone: "OPENING RING", dimensionA: Math.round(dia + 100),
      notes: "Additional rings framing opening",
    });
  }

  // Neither vertical nor ring cage bars are reduced for openings: a cage bar that
  // meets a pipe penetration is locally trimmed/lapped (covered by the trimmers,
  // U-bars and extra rings added above), but it still belongs to the schedule.
  // Removing whole bars understates the steel and contradicts the approved
  // reference sheet (which schedules the full ring count).
}

// ─── Circular chamber generator (manhole base/ring, cone, catch pit, chamber) ─
function suggestCircularChamber(
  dims: Record<string, unknown>, cover: number, opts: { base: boolean },
): SuggestedBar[] {
  const b = makeBuilder();
  const OD = n(dims.externalDiameter, 1700);
  const ID = n(dims.internalDiameter, 1100);
  const H  = n(dims.height, 1000);
  const BT = opts.base ? n(dims.baseThickness, 200) : 0;

  // Reinforcement-rule inputs (free-form, with engineering defaults).
  const vertDia     = n(dims.verticalBarDia, OD >= 2000 ? 16 : 12);
  const vertSpacing = n(dims.verticalBarSpacing, 200);
  const ringDia     = n(dims.ringBarDia, 12);
  const ringSpacing = clampRingSpacing(n(dims.ringSpacing, 150));
  const topMeshDia  = n(dims.baseTopMeshDia, 12);
  const botMeshDia  = n(dims.baseBottomMeshDia, 12);
  const meshSpacing = clampRingSpacing(n(dims.baseMeshSpacing, 150));
  const nibDia      = n(dims.nibBarDia, 12);

  const innerMeanDia = ID + 2 * cover + vertDia;
  const outerMeanDia = OD - 2 * cover - vertDia;
  // Ring pitch diameters measured to match approved precast detailing: the inner
  // ring sits at cover off the bore (ID + 2·cover); the outer ring sits just
  // inside the outer vertical cage (OD − 2·cover − 2·ringDia).
  const innerRingDia = ID + 2 * cover;
  const outerRingDia = OD - 2 * cover - 2 * ringDia;

  // ── Wall: inner & outer vertical bars ──────────────────────────────────────
  // The clear vertical leg is the wall height less top & bottom cover
  // (H − 2·cover). For base units the verticals are CRANKED bars (BS8666 shape
  // 21): a bottom leg bent into the base slab for anchorage, the clear vertical
  // run B up the wall, and a short top crank — matching the approved precast
  // schedule. The outer cage seats on the base top mat, so its clear run is one
  // mat layer (≈50 mm) shorter than the inner cage. Wall-only elements (rings,
  // cones) keep straight bars that lap to the adjoining segment.
  const vertClear = Math.round(H - 2 * cover);
  const innerVertQty = barsAround(innerMeanDia, vertSpacing, MIN_VERTICAL_BARS);
  const outerVertQty = barsAround(outerMeanDia, vertSpacing, MIN_VERTICAL_BARS);
  if (opts.base) {
    const VERT_BOT_LEG = 300; // bottom leg anchored into the base slab
    const VERT_TOP_LEG = 200; // top crank leg
    const OUTER_SEATING = 50; // outer cage seats one base-mat layer higher
    b.add({
      barType: "main", diameter: vertDia, quantity: innerVertQty,
      shapeCode: "21", zone: "WALL INNER VERTICAL", spacing: vertSpacing,
      dimensionA: VERT_BOT_LEG, dimensionB: vertClear, dimensionC: VERT_TOP_LEG,
      notes: "Cranked — bottom leg anchored into base slab",
    });
    b.add({
      barType: "main", diameter: vertDia, quantity: outerVertQty,
      shapeCode: "21", zone: "WALL OUTER VERTICAL", spacing: vertSpacing,
      dimensionA: VERT_BOT_LEG, dimensionB: vertClear - OUTER_SEATING, dimensionC: VERT_TOP_LEG,
      notes: "Cranked — bottom leg anchored into base slab",
    });
  } else {
    b.add({
      barType: "main", diameter: vertDia, quantity: innerVertQty,
      shapeCode: "00", zone: "WALL INNER VERTICAL", spacing: vertSpacing,
      dimensionA: vertClear,
    });
    b.add({
      barType: "main", diameter: vertDia, quantity: outerVertQty,
      shapeCode: "00", zone: "WALL OUTER VERTICAL", spacing: vertSpacing,
      dimensionA: vertClear,
    });
  }

  // ── Wall: inner & outer circular rings/links ───────────────────────────────
  // One ring level per spacing up the wall height above the base slab
  // (H − baseThickness) / ringSpacing — e.g. 1800/150 = 12 rings per face.
  const wallH = H - BT;
  const ringCount = Math.max(2, Math.round(wallH / ringSpacing));
  b.add({
    barType: "circular", diameter: ringDia, quantity: ringCount, shapeCode: "60",
    zone: "WALL INNER RING", spacing: ringSpacing, dimensionA: Math.round(innerRingDia),
    notes: `Lap ${lapLength(ringDia)}mm`,
  });
  b.add({
    barType: "circular", diameter: ringDia, quantity: ringCount, shapeCode: "60",
    zone: "WALL OUTER RING", spacing: ringSpacing, dimensionA: Math.round(outerRingDia),
    notes: `Lap ${lapLength(ringDia)}mm`,
  });

  // ── Base slab: bottom & top mesh (both directions) + radial + circumferential
  if (opts.base) {
    const meshLen = Math.round(OD - 2 * cover);
    const meshQty = Math.ceil(OD / meshSpacing) + 1;
    b.add({ barType: "mesh", diameter: botMeshDia, quantity: meshQty, shapeCode: "00", zone: "BASE BOTTOM MESH X", spacing: meshSpacing, dimensionA: meshLen });
    b.add({ barType: "mesh", diameter: botMeshDia, quantity: meshQty, shapeCode: "00", zone: "BASE BOTTOM MESH Y", spacing: meshSpacing, dimensionA: meshLen });
    b.add({ barType: "mesh", diameter: topMeshDia, quantity: meshQty, shapeCode: "00", zone: "BASE TOP MESH X", spacing: meshSpacing, dimensionA: meshLen });
    b.add({ barType: "mesh", diameter: topMeshDia, quantity: meshQty, shapeCode: "00", zone: "BASE TOP MESH Y", spacing: meshSpacing, dimensionA: meshLen });
    b.add({
      barType: "main", diameter: botMeshDia, quantity: barsAround(OD - 2 * cover, 250, MIN_VERTICAL_BARS),
      shapeCode: "00", zone: "BASE RADIAL", dimensionA: Math.round(OD / 2 - cover),
      notes: "Radial bars",
    });
    b.add({
      barType: "circular", diameter: botMeshDia, quantity: 3, shapeCode: "60",
      zone: "BASE CIRCUMFERENTIAL", dimensionA: Math.round((OD - 2 * cover) * 0.66),
      notes: "Circumferential ring bars",
    });
  }

  // ── Openings (pipe penetrations) + shear-nib blocks ────────────────────────
  const openings = getOpenings(dims);
  addShearNib(b, cover, nibDia, openings);
  addOpenings(b, openings, vertDia);

  // ── Lifting ────────────────────────────────────────────────────────────────
  addLifting(b, cover, Math.max(OD, H), H);

  return b.bars;
}

// ─── Box chamber generator (box culvert, rect. utility chamber, headwall) ─────
function suggestBoxChamber(
  dims: Record<string, unknown>, cover: number, elementType: string,
): SuggestedBar[] {
  const b = makeBuilder();
  const IW  = n(dims.internalWidth, n(dims.width, 1200));
  const IH  = n(dims.internalHeight, n(dims.height, 1200));
  const WT  = n(dims.wallThickness, n(dims.thickness, 150));
  const TST = n(dims.topSlabThickness, elementType === "box_culvert" ? 200 : 0);
  const BST = n(dims.bottomSlabThickness, n(dims.baseThickness, 200));
  const L   = n(dims.length, 1000);
  const OW  = IW + 2 * WT;
  const OH  = IH + TST + BST;

  const mainDia = n(dims.verticalBarDia, 16);
  const distDia = n(dims.ringBarDia, 12);
  const topMeshDia = n(dims.baseTopMeshDia, mainDia);
  const botMeshDia = n(dims.baseBottomMeshDia, mainDia);
  const sp = clampRingSpacing(n(dims.ringSpacing, 150));

  // ── Side walls: horizontal (ring) + vertical bars, both faces ──────────────
  const wallVertQty = Math.ceil(L / sp) + 1;
  const wallHorizQty = Math.ceil(OH / sp) + 1;
  const innerWallV = b.add({ barType: "main", diameter: mainDia, quantity: wallHorizQty, shapeCode: "00", zone: "WALL INNER HORIZONTAL", spacing: sp, dimensionA: Math.round(IH - 2 * cover) });
  const outerWallV = b.add({ barType: "main", diameter: mainDia, quantity: wallHorizQty, shapeCode: "00", zone: "WALL OUTER HORIZONTAL", spacing: sp, dimensionA: Math.round(OH - 2 * cover) });
  b.add({ barType: "distribution", diameter: distDia, quantity: wallVertQty * 2, shapeCode: "00", zone: "WALL VERTICAL", spacing: sp, dimensionA: Math.round(OH - 2 * cover) });

  // ── Bottom slab mesh (both directions) ─────────────────────────────────────
  if (BST > 0) {
    b.add({ barType: "mesh", diameter: botMeshDia, quantity: Math.ceil(OW / sp) + 1, shapeCode: "00", zone: "BASE BOTTOM TRANSVERSE", spacing: sp, dimensionA: Math.round(OW - 2 * cover) });
    b.add({ barType: "mesh", diameter: botMeshDia, quantity: Math.ceil(L / sp) + 1, shapeCode: "00", zone: "BASE BOTTOM LONGITUDINAL", spacing: sp, dimensionA: Math.round(L - 2 * cover) });
  }
  // ── Top slab mesh (box culvert / covered chambers) ─────────────────────────
  if (TST > 0) {
    b.add({ barType: "mesh", diameter: topMeshDia, quantity: Math.ceil(OW / sp) + 1, shapeCode: "00", zone: "TOP SLAB TRANSVERSE", spacing: sp, dimensionA: Math.round(OW - 2 * cover) });
    b.add({ barType: "mesh", diameter: topMeshDia, quantity: Math.ceil(L / sp) + 1, shapeCode: "00", zone: "TOP SLAB LONGITUDINAL", spacing: sp, dimensionA: Math.round(L - 2 * cover) });
  }

  // ── Wall/corner ties ───────────────────────────────────────────────────────
  b.add({ barType: "link", diameter: distDia, quantity: Math.max(2, Math.ceil(IW / 300)), shapeCode: "51", zone: "CORNER TIE", dimensionA: Math.max(40, Math.round(WT - 2 * cover)), dimensionB: Math.max(40, Math.round(WT - 2 * cover)), notes: "Corner ties" });

  // ── Openings + shear-nib blocks ───────────────────────────────────────────
  const openings = getOpenings(dims);
  addShearNib(b, cover, n(dims.nibBarDia, 12), openings);
  addOpenings(b, openings, mainDia);

  // ── Lifting ────────────────────────────────────────────────────────────────
  addLifting(b, cover, Math.max(OW, OH, L), OH);

  return b.bars;
}

// ─── Pipe / Jacking Pipe reinforcement ──────────────────────────────────────
function suggestPipeReinforcement(dims: Record<string, unknown>, globalCover: number): SuggestedBar[] {
  const OD = Number(dims.externalDiameter ?? 765);
  const ID = Number(dims.internalDiameter ?? 500);
  const L  = Number(dims.effectiveLength ?? dims.length ?? 3000);
  const cageCount = Number(dims.cageCount ?? 1);

  const bars: SuggestedBar[] = [];
  let markIdx = 1;

  const addCage = (
    idx: number,
    circumDia: number,
    circumLayers: number,
    circumSpacing: number,
    cover: number,
    longDia: number,
    longQty: number,
    cageDia: number   // mean cage diameter (centreline of bar)
  ) => {
    const ringQtyPerLayer = Math.ceil(L / circumSpacing) + 1;
    const totalRings = ringQtyPerLayer * circumLayers;
    const ringMeanDia = cageDia;

    bars.push({
      barMark: String(markIdx++),
      barType: "circular",
      diameter: circumDia,
      quantity: totalRings,
      shapeCode: "60",
      zone: cageCount > 1 ? `CAGE ${idx} CIRCUMFERENTIAL` : "CIRCUMFERENTIAL",
      spacing: circumSpacing,
      dimensionA: Math.round(ringMeanDia),
    });

    bars.push({
      barMark: String(markIdx++),
      barType: "main",
      diameter: longDia,
      quantity: longQty,
      shapeCode: "00",
      zone: cageCount > 1 ? `CAGE ${idx} LONGITUDINAL` : "LONGITUDINAL",
      dimensionA: Math.round(L),
    });
  };

  // ── Cage 1 (outer / only cage) ──────────────────────────────────────────
  const c1Cover = Number(dims.c1Cover ?? globalCover);
  const c1CircumDia  = Number(dims.c1CircumDia  ?? 12);
  const c1CircumLayers = Number(dims.c1CircumLayers ?? 1);
  const c1CircumSpacing = Number(dims.c1CircumSpacing ?? (L <= 2000 ? 150 : 200));
  const c1LongDia  = Number(dims.c1LongDia  ?? 12);
  const defaultLongQty = OD <= 600 ? 6 : OD <= 900 ? 8 : OD <= 1200 ? 10 : 12;
  const c1LongQty  = Number(dims.c1LongQty  ?? defaultLongQty);
  // Outer cage centreline diameter = OD - 2*cover - bar radius
  const c1MeanDia  = OD - 2 * c1Cover - c1CircumDia;
  addCage(1, c1CircumDia, c1CircumLayers, c1CircumSpacing, c1Cover, c1LongDia, c1LongQty, c1MeanDia);

  // ── Cage 2 (inner cage for double/triple) ───────────────────────────────
  if (cageCount >= 2) {
    const c2Cover = Number(dims.c2Cover ?? 25);
    const c2CircumDia  = Number(dims.c2CircumDia  ?? 10);
    const c2CircumLayers = Number(dims.c2CircumLayers ?? 1);
    const c2CircumSpacing = Number(dims.c2CircumSpacing ?? 200);
    const c2LongDia  = Number(dims.c2LongDia  ?? 10);
    const c2LongQty  = Number(dims.c2LongQty  ?? defaultLongQty);
    // Inner cage centreline diameter = ID + 2*cover + bar radius
    const c2MeanDia  = ID + 2 * c2Cover + c2CircumDia;
    addCage(2, c2CircumDia, c2CircumLayers, c2CircumSpacing, c2Cover, c2LongDia, c2LongQty, c2MeanDia);
  }

  // ── Cage 3 (middle cage for triple) ────────────────────────────────────
  if (cageCount >= 3) {
    const c3Cover = Number(dims.c3Cover ?? 25);
    const c3CircumDia  = Number(dims.c3CircumDia  ?? 10);
    const c3CircumLayers = Number(dims.c3CircumLayers ?? 1);
    const c3CircumSpacing = Number(dims.c3CircumSpacing ?? 200);
    const c3LongDia  = Number(dims.c3LongDia  ?? 10);
    const c3LongQty  = Number(dims.c3LongQty  ?? defaultLongQty);
    const midDia = (OD + ID) / 2;
    const c3MeanDia = midDia;
    addCage(3, c3CircumDia, c3CircumLayers, c3CircumSpacing, c3Cover, c3LongDia, c3LongQty, c3MeanDia);
  }

  return bars;
}

// ─── Main suggestion dispatcher ──────────────────────────────────────────────
export function suggestReinforcement(
  elementType: string,
  dims: Record<string, unknown>,
  cover: number
): SuggestedBar[] {
  const bars: SuggestedBar[] = [];

  if (elementType === "pipe" || elementType === "jacking_pipe") {
    return suggestPipeReinforcement(dims, cover);

  } else if (elementType === "manhole_ring" || elementType === "cone_section") {
    // Wall-only circular elements (no integral base slab).
    return suggestCircularChamber(dims, cover, { base: false });

  } else if (
    elementType === "manhole_base" || elementType === "catch_pit" || elementType === "chamber"
  ) {
    // Circular chambers with an integral base slab.
    return suggestCircularChamber(dims, cover, { base: true });

  } else if (
    elementType === "box_culvert" ||
    elementType === "rectangular_utility_chamber" ||
    elementType === "pipe_headwall"
  ) {
    return suggestBoxChamber(dims, cover, elementType);

  } else if (elementType === "beam") {
    const W = Number(dims.width ?? 400);
    const H = Number(dims.height ?? 800);
    const L = Number(dims.length ?? 8000);
    const mainDia = H >= 800 ? 20 : 16;
    const mainQty = W <= 300 ? 2 : W <= 500 ? 3 : 4;
    const topQty  = Math.max(2, Math.ceil(mainQty / 2));
    const linkSpacing = H >= 600 ? 200 : 150;
    const linkQty = Math.floor(L / linkSpacing) + 1;
    bars.push({ barMark: "1", barType: "main",    diameter: mainDia,     quantity: mainQty, shapeCode: "00", zone: "BOTTOM", dimensionA: L - 2 * cover });
    bars.push({ barMark: "2", barType: "main",    diameter: mainDia - 4, quantity: topQty,  shapeCode: "00", zone: "TOP",    dimensionA: L - 2 * cover });
    bars.push({ barMark: "3", barType: "stirrup", diameter: 10, quantity: linkQty, shapeCode: "33", zone: "LINKS", spacing: linkSpacing, dimensionA: W - 2 * cover, dimensionB: H - 2 * cover });

  } else if (elementType === "column") {
    const W  = Number(dims.width  ?? 400);
    const H2 = Number(dims.height ?? 400);
    const L  = Number(dims.length ?? 4000);
    const mainDia = W >= 500 ? 25 : 20;
    const mainQty = W <= 300 ? 4 : W <= 500 ? 6 : 8;
    const linkSpacing = 200;
    const linkQty = Math.floor(L / linkSpacing) + 1;
    bars.push({ barMark: "1", barType: "main", diameter: mainDia, quantity: mainQty, shapeCode: "00", zone: "MAIN", dimensionA: L - 2 * cover });
    bars.push({ barMark: "2", barType: "link", diameter: 10, quantity: linkQty, shapeCode: "33", zone: "LINKS", spacing: linkSpacing, dimensionA: W - 2 * cover, dimensionB: H2 - 2 * cover });

  } else if (elementType === "slab") {
    const W = Number(dims.width  ?? 4000);
    const H = Number(dims.height ?? 4000);
    const T = Number(dims.thickness ?? 200);
    const spacing = T <= 150 ? 150 : 200;
    bars.push({ barMark: "1", barType: "mesh",         diameter: 10, quantity: Math.ceil(H / spacing) + 1, shapeCode: "00", zone: "BOTTOM TRANSVERSE",    spacing, dimensionA: W - 2 * cover });
    bars.push({ barMark: "2", barType: "mesh",         diameter: 10, quantity: Math.ceil(W / spacing) + 1, shapeCode: "00", zone: "BOTTOM LONGITUDINAL",  spacing, dimensionA: H - 2 * cover });
    bars.push({ barMark: "3", barType: "distribution", diameter: 10, quantity: Math.ceil(H / spacing) + 1, shapeCode: "00", zone: "TOP TRANSVERSE",       spacing, dimensionA: W - 2 * cover });
    bars.push({ barMark: "4", barType: "distribution", diameter: 10, quantity: Math.ceil(W / spacing) + 1, shapeCode: "00", zone: "TOP LONGITUDINAL",     spacing, dimensionA: H - 2 * cover });

  } else if (elementType === "wall_panel" || elementType === "sandwich_panel") {
    const W = Number(dims.width  ?? 3000);
    const H = Number(dims.height ?? 3000);
    const spacing = 200;
    bars.push({ barMark: "1", barType: "mesh",         diameter: 10, quantity: Math.ceil(H / spacing) + 1, shapeCode: "00", zone: "HORIZONTAL FACE 1", spacing, dimensionA: W - 2 * cover });
    bars.push({ barMark: "2", barType: "distribution", diameter: 10, quantity: Math.ceil(W / spacing) + 1, shapeCode: "00", zone: "VERTICAL FACE 1",   spacing, dimensionA: H - 2 * cover });
    bars.push({ barMark: "3", barType: "mesh",         diameter: 10, quantity: Math.ceil(H / spacing) + 1, shapeCode: "00", zone: "HORIZONTAL FACE 2", spacing, dimensionA: W - 2 * cover });
    bars.push({ barMark: "4", barType: "distribution", diameter: 10, quantity: Math.ceil(W / spacing) + 1, shapeCode: "00", zone: "VERTICAL FACE 2",   spacing, dimensionA: H - 2 * cover });

  } else if (elementType === "pile") {
    const OD = Number(dims.externalDiameter ?? dims.width ?? 400);
    const L  = Number(dims.length ?? 8000);
    const mainQty = OD <= 400 ? 6 : OD <= 600 ? 8 : 10;
    const mainDia = OD <= 400 ? 16 : 20;
    const linkSpacing = 150;
    const linkQty = Math.floor(L / linkSpacing) + 1;
    const linkCirc = Math.PI * (OD - 2 * cover);
    bars.push({ barMark: "1", barType: "main",    diameter: mainDia, quantity: mainQty, shapeCode: "00", zone: "LONGITUDINAL",  dimensionA: L - 2 * cover });
    bars.push({ barMark: "2", barType: "stirrup", diameter: 10,      quantity: linkQty, shapeCode: "60", zone: "HELIX LINKS",   spacing: linkSpacing, dimensionA: Math.round(linkCirc / Math.PI) });

  } else if (elementType === "tunnel_segment") {
    const W  = Number(dims.width     ?? 1500);
    const T  = Number(dims.thickness ?? 250);
    const L  = Number(dims.length    ?? 1200);
    const sp1 = 150; const sp2 = 200;
    bars.push({ barMark: "1", barType: "main",         diameter: 16, quantity: Math.ceil(L / sp1) + 1, shapeCode: "00", zone: "INTRADOS TRANSVERSE",   spacing: sp1, dimensionA: W - 2 * cover });
    bars.push({ barMark: "2", barType: "main",         diameter: 16, quantity: Math.ceil(W / sp1) + 1, shapeCode: "00", zone: "INTRADOS LONGITUDINAL", spacing: sp1, dimensionA: L - 2 * cover });
    bars.push({ barMark: "3", barType: "distribution", diameter: 12, quantity: Math.ceil(L / sp2) + 1, shapeCode: "00", zone: "EXTRADOS TRANSVERSE",   spacing: sp2, dimensionA: W - 2 * cover });
    bars.push({ barMark: "4", barType: "distribution", diameter: 12, quantity: Math.ceil(W / sp2) + 1, shapeCode: "00", zone: "EXTRADOS LONGITUDINAL", spacing: sp2, dimensionA: L - 2 * cover });

  } else if (elementType === "u_drain") {
    const IW = Number(dims.internalWidth  ?? dims.width  ?? 600);
    const IH = Number(dims.internalHeight ?? dims.height ?? 600);
    const L  = Number(dims.length ?? 1000);
    const sp = 150;
    bars.push({ barMark: "1", barType: "main",         diameter: 12, quantity: Math.ceil(L  / sp) + 1, shapeCode: "25", zone: "U-BARS",      spacing: sp, dimensionA: IH - cover, dimensionB: IW - 2 * cover });
    bars.push({ barMark: "2", barType: "distribution", diameter: 10, quantity: Math.ceil(IW / sp) + 1, shapeCode: "00", zone: "LONGITUDINAL", spacing: sp, dimensionA: L - 2 * cover });

  } else if (elementType === "l_wall") {
    const W     = Number(dims.width  ?? 300);
    const H     = Number(dims.height ?? 2000);
    const BaseW = Number(dims.length ?? 1200);
    const sp = 200;
    bars.push({ barMark: "1", barType: "main",         diameter: 16, quantity: Math.ceil(H     / sp) + 1, shapeCode: "00", zone: "WALL VERTICAL",    spacing: sp, dimensionA: H - 2 * cover });
    bars.push({ barMark: "2", barType: "distribution", diameter: 12, quantity: Math.ceil(BaseW / sp) + 1, shapeCode: "00", zone: "BASE HORIZONTAL",  spacing: sp, dimensionA: BaseW - 2 * cover });
    bars.push({ barMark: "3", barType: "link",         diameter: 10, quantity: Math.ceil(H / (sp * 2)),   shapeCode: "11", zone: "WALL TIE",          dimensionA: W - 2 * cover, dimensionB: 100 });

  } else if (elementType === "staircase") {
    const W = Number(dims.width  ?? 1200);
    const L = Number(dims.length ?? 4000);
    bars.push({ barMark: "1", barType: "main",         diameter: 16, quantity: Math.ceil(W / 150) + 1, shapeCode: "00", zone: "LONGITUDINAL BOTTOM", spacing: 150, dimensionA: L - 2 * cover });
    bars.push({ barMark: "2", barType: "distribution", diameter: 10, quantity: Math.ceil(L / 250) + 1, shapeCode: "00", zone: "TRANSVERSE",           spacing: 250, dimensionA: W - 2 * cover });

  } else {
    // Custom / hollow_core_slab / double_tee
    const W = Number(dims.width  ?? 1200);
    const H = Number(dims.height ?? dims.length ?? 4000);
    const sp = 200;
    bars.push({ barMark: "1", barType: "main",         diameter: 12, quantity: Math.ceil(W / sp) + 1, shapeCode: "00", zone: "LONGITUDINAL", spacing: sp, dimensionA: H - 2 * cover });
    bars.push({ barMark: "2", barType: "distribution", diameter: 10, quantity: Math.ceil(H / sp) + 1, shapeCode: "00", zone: "TRANSVERSE",   spacing: sp, dimensionA: W - 2 * cover });
  }

  return bars;
}

// ─── Design-rule validation ──────────────────────────────────────────────────
export type ValidationSeverity = "warning" | "error";
export interface ValidationWarning {
  severity: ValidationSeverity;
  category: string;
  message: string;
}

interface ValidatableBar {
  zone?: string | null;
  barType?: string | null;
  diameter: number;
  quantity: number;
  spacing?: number | null;
}

const CIRCULAR_BASE_TYPES = ["manhole_base", "catch_pit", "chamber"];
const CIRCULAR_WALL_TYPES = ["manhole_ring", "cone_section", ...CIRCULAR_BASE_TYPES];
const BOX_TYPES = ["box_culvert", "rectangular_utility_chamber", "pipe_headwall"];

/**
 * Rule-based design validation. Reports missing or non-compliant reinforcement
 * as pre-publish warnings/errors. Pure function — no I/O.
 */
export function validateDesign(
  elementType: string,
  dims: Record<string, unknown>,
  cover: number,
  bars: ValidatableBar[],
): { valid: boolean; warnings: ValidationWarning[] } {
  const warnings: ValidationWarning[] = [];
  const zones = bars.map((b) => (b.zone ?? "").toUpperCase());
  const hasZone = (kw: string) => zones.some((z) => z.includes(kw));

  // ── Cover ──────────────────────────────────────────────────────────────────
  if (cover < 30) {
    warnings.push({ severity: "warning", category: "cover", message: `Cover ${cover}mm is below the typical 40mm minimum for precast/buried elements.` });
  } else if (cover > 75) {
    warnings.push({ severity: "warning", category: "cover", message: `Cover ${cover}mm is unusually large — verify this is intended.` });
  }

  const isCircularWall = CIRCULAR_WALL_TYPES.includes(elementType);
  const isCircularBase = CIRCULAR_BASE_TYPES.includes(elementType);
  const isBox = BOX_TYPES.includes(elementType);

  if (bars.length === 0) {
    warnings.push({ severity: "error", category: "reinforcement", message: "No reinforcement generated for this element." });
  }

  // ── Wall steel ───────────────────────────────────────────────────────────
  if (isCircularWall || isBox) {
    if (!hasZone("VERTICAL")) {
      warnings.push({ severity: "error", category: "wall", message: "Missing wall vertical reinforcement." });
    }
    if (!hasZone("RING") && !hasZone("HORIZONTAL")) {
      warnings.push({ severity: "error", category: "wall", message: "Missing wall ring / horizontal reinforcement." });
    }
    // Minimum vertical bars + even circumferential distribution (circular).
    if (isCircularWall) {
      const ID = n(dims.internalDiameter, 0);
      const OD = n(dims.externalDiameter, 0);
      const verticals = bars.filter((b) => (b.zone ?? "").toUpperCase().includes("VERTICAL"));
      for (const v of verticals) {
        if (v.quantity < MIN_VERTICAL_BARS) {
          warnings.push({ severity: "warning", category: "wall", message: `Vertical bar set has only ${v.quantity} bars — minimum ${MIN_VERTICAL_BARS} recommended.` });
        }
        // Even distribution: implied bar pitch around the wall should stay within the spacing band.
        const refDia = (v.zone ?? "").toUpperCase().includes("INNER") ? ID : OD;
        if (refDia > 0 && v.quantity > 0) {
          const impliedPitch = Math.round((Math.PI * refDia) / v.quantity);
          if (impliedPitch > MAX_RING_SPACING) {
            warnings.push({ severity: "warning", category: "spacing", message: `${v.zone ?? "Vertical"} bars are spaced ~${impliedPitch}mm apart — exceeds ${MAX_RING_SPACING}mm; add bars for even distribution.` });
          }
        }
      }
    }

    // Lap-length compliance (50× dia) for circular ring/horizontal bars.
    if (isCircularWall) {
      const ID = n(dims.internalDiameter, 0);
      const rings = bars.filter((b) => b.barType === "circular" || (b.zone ?? "").toUpperCase().includes("RING"));
      for (const r of rings) {
        const requiredLap = lapLength(r.diameter);
        const ringCirc = Math.PI * Math.max(ID, 1);
        if (ID > 0 && requiredLap > 0.5 * ringCirc) {
          warnings.push({ severity: "warning", category: "lap", message: `${r.zone ?? "Ring"} Ø${r.diameter}mm needs a ${requiredLap}mm lap (50×dia) but the chamber circumference is only ${Math.round(ringCirc)}mm — use a smaller bar or welded rings.` });
        }
      }
    }
  }

  // ── Base steel ───────────────────────────────────────────────────────────
  if (isCircularBase || isBox) {
    if (!hasZone("BASE")) {
      warnings.push({ severity: "error", category: "base", message: "Missing base-slab reinforcement." });
    }
  }

  // ── Ring spacing band ──────────────────────────────────────────────────────
  for (const b of bars) {
    const z = (b.zone ?? "").toUpperCase();
    if ((b.barType === "circular" || z.includes("RING")) && b.spacing != null && b.spacing > 0) {
      if (b.spacing < MIN_RING_SPACING) {
        warnings.push({ severity: "warning", category: "spacing", message: `Ring spacing ${b.spacing}mm is below the ${MIN_RING_SPACING}mm minimum.` });
      } else if (b.spacing > MAX_RING_SPACING) {
        warnings.push({ severity: "warning", category: "spacing", message: `Ring spacing ${b.spacing}mm exceeds the ${MAX_RING_SPACING}mm maximum.` });
      }
    }
  }

  // ── Vertical / wall main-bar spacing band ──────────────────────────────────
  for (const b of bars) {
    const z = (b.zone ?? "").toUpperCase();
    const isWallMain =
      b.barType !== "circular" &&
      (z.includes("VERTICAL") || (z.includes("WALL") && z.includes("HORIZONTAL")));
    if (isWallMain && b.spacing != null && b.spacing > 0) {
      if (b.spacing < MIN_VERTICAL_BAR_SPACING) {
        warnings.push({ severity: "warning", category: "spacing", message: `${b.zone ?? "Wall"} bar spacing ${b.spacing}mm is below the practical ${MIN_VERTICAL_BAR_SPACING}mm minimum.` });
      } else if (b.spacing > MAX_RING_SPACING) {
        warnings.push({ severity: "warning", category: "spacing", message: `${b.zone ?? "Wall"} bar spacing ${b.spacing}mm exceeds the ${MAX_RING_SPACING}mm maximum.` });
      }
    }
  }

  // ── Openings + shear nib ─────────────────────────────────────────────────
  const openings = getOpenings(dims);
  const legacyNibW = n(dims.shearNibWidth, 0);
  const legacyNibH = n(dims.shearNibHeight, 0);
  const anyNib = openings.some((o) => o.nibWidth > 0 && o.nibHeight > 0);
  if (legacyNibW > 0 && legacyNibH > 0 && openings.length === 0) {
    // A shear nib is a block around a penetration — meaningless without openings.
    warnings.push({ severity: "error", category: "nib", message: "Shear nib dimensions are set but there are no openings for the nib block to wrap — add at least one opening or clear the nib size." });
  } else if (anyNib && !hasZone("NIB")) {
    warnings.push({ severity: "error", category: "nib", message: "Shear nib dimensions are set but no nib reinforcement was generated." });
  }
  if (openings.length > 0) {
    if (!hasZone("OPENING")) {
      warnings.push({ severity: "error", category: "opening", message: "Openings are defined but no trimming reinforcement was generated." });
    }
    // Opening clash checks (size + elevation within the wall), per opening.
    const H = n(dims.height, 0);
    openings.forEach((o, i) => {
      const label = openings.length > 1 ? ` ${i + 1}` : "";
      if (H > 0 && o.diameter > H - 2 * cover) {
        warnings.push({ severity: "error", category: "opening", message: `Opening${label} Ø${o.diameter}mm does not fit within the wall height (clear ${Math.round(H - 2 * cover)}mm).` });
      } else if (H > 0 && o.elevation > 0) {
        if (o.elevation - o.diameter / 2 < cover) {
          warnings.push({ severity: "error", category: "opening", message: `Opening${label} at elevation ${o.elevation}mm sits too low — its lower edge breaches the ${cover}mm cover to the base.` });
        }
        if (o.elevation + o.diameter / 2 > H - cover) {
          warnings.push({ severity: "error", category: "opening", message: `Opening${label} at elevation ${o.elevation}mm sits too high — its upper edge breaches the ${cover}mm cover to the top (wall ${H}mm).` });
        }
      }
    });
    const ID = n(dims.internalDiameter, 0);
    if (ID > 0) {
      // Use the largest actually-generated wall vertical bar (conservative), not just the dims hint.
      const wallVerts = bars.filter((b) => (b.zone ?? "").toUpperCase().includes("WALL") && (b.zone ?? "").toUpperCase().includes("VERTICAL"));
      const actualVertDia = wallVerts.length
        ? Math.max(...wallVerts.map((b) => b.diameter))
        : n(dims.verticalBarDia, 12);
      const circ = Math.PI * ID;
      const used = openings.reduce((s, o) => s + o.diameter + 2 * lapLength(actualVertDia), 0);
      if (used > 0.6 * circ) {
        warnings.push({ severity: "error", category: "opening", message: `${openings.length} openings are too close together for the chamber circumference — reduce count or diameter.` });
      }
    }
  }

  // ── Lifting ───────────────────────────────────────────────────────────────
  if ((isCircularWall || isBox) && !hasZone("LIFTING")) {
    warnings.push({ severity: "warning", category: "lifting", message: "No lifting reinforcement found — confirm handling/lifting provision." });
  }

  const valid = !warnings.some((w) => w.severity === "error");
  return { valid, warnings };
}
