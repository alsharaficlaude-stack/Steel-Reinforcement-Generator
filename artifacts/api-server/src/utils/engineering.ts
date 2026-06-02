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

// BS8666:2020 Table 2 — minimum scheduling radius (centre-line)
export function minScheduleRadius(diameter: number): number {
  return diameter <= 16 ? 2 * diameter : 3.5 * diameter;
}

export function calcBar(data: BarCalcInput) {
  const { diameter, quantity, shapeCode } = data;
  const A = data.dimensionA ?? 0;
  const B = data.dimensionB ?? 0;
  const C = data.dimensionC ?? 0;
  const D = data.dimensionD ?? 0;

  const code = String(shapeCode).padStart(2, "0");

  // BS8666:2020 — each 90° bend shortens the bar by (0.5r + d) when
  // dimensions are measured to the outside of the bend.
  const r = minScheduleRadius(diameter);
  const bend = 0.5 * r + diameter;
  // Standard end anchorage / hook length for closed links (per end).
  const hook = Math.max(10 * diameter, 70);

  let cutLength = 0;

  if (code === "00" || code === "01") {
    cutLength = A; // straight
  } else if (["11", "12", "13", "14", "15"].includes(code)) {
    cutLength = A + B - bend; // single 90° bend
  } else if (["21", "22", "23"].includes(code)) {
    cutLength = A + B + C - 2 * bend; // two bends (crank / Z)
  } else if (code === "25" || code === "26") {
    cutLength = 2 * A + B - 2 * bend; // U-bar: two legs (A) + base (B)
  } else if (["31", "32", "34", "35", "36", "41"].includes(code)) {
    cutLength = A + B + C + D - 3 * bend; // three bends
  } else if (code === "33" || code === "51") {
    // Closed rectangular link / stirrup: perimeter + 2 anchorage hooks − bends
    cutLength = 2 * (A + B) + 2 * hook - 3 * bend;
  } else if (code === "60" || code === "75" || code === "98" || code === "99") {
    cutLength = Math.PI * A; // circular ring / helix / spiral turn (A = mean diameter)
  } else {
    cutLength = A + B + C + D;
  }

  // Guard against pathological inputs (e.g. dims missing) producing < 0.
  if (cutLength <= 0) cutLength = Math.max(A, A + B + C + D, 0);

  const unitWeight = STEEL_UNIT_WEIGHT[diameter] ?? (diameter ** 2 * 0.00617);
  const totalLengthM = (cutLength / 1000) * quantity;
  const totalWeight = totalLengthM * unitWeight;

  return {
    cutLength: Number(cutLength.toFixed(1)),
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

  } else if (elementType === "manhole_ring" || elementType === "manhole_base") {
    const OD = Number(dims.externalDiameter ?? 1700);
    const ID = Number(dims.internalDiameter ?? 1100);
    const H  = Number(dims.height ?? 300);
    const outerCirc = Math.PI * (OD - 2 * cover);
    const innerCirc = Math.PI * (ID + 2 * cover);
    const ringSpacing = 150;
    const rings = Math.max(2, Math.ceil(H / ringSpacing) + 1);
    const vertQty = Math.round(Math.PI * (OD + ID) / 2 / 150);
    const vertDia = elementType === "manhole_base" ? 16 : 12;
    bars.push({ barMark: "1", barType: "circular", diameter: 12, quantity: rings, shapeCode: "60", zone: "OUTER", dimensionA: Math.round(outerCirc / Math.PI), spacing: ringSpacing });
    bars.push({ barMark: "2", barType: "circular", diameter: 12, quantity: rings, shapeCode: "60", zone: "INNER", dimensionA: Math.round(innerCirc / Math.PI), spacing: ringSpacing });
    bars.push({ barMark: "3", barType: "distribution", diameter: vertDia, quantity: vertQty, shapeCode: "00", zone: "VERTICAL", dimensionA: H - 2 * cover });
    if (elementType === "manhole_base") {
      bars.push({ barMark: "4", barType: "main", diameter: 16, quantity: 4, shapeCode: "00", zone: "BASE SLAB", dimensionA: OD - 2 * cover });
      // Trimmer bars framing each pipe penetration / opening in the wall.
      // BS8666: 2 vertical + 2 horizontal U-bars per opening, lapped past the
      // hole on each side, to restore the reinforcement cut by the opening.
      const openingCount = Number(dims.openingCount ?? 0);
      const openingDia = Number(dims.openingDiameter ?? 0);
      if (openingCount > 0 && openingDia > 0) {
        const lap = 300; // anchorage past each edge of the opening
        const trimLen = Math.round(openingDia + 2 * lap);
        bars.push({
          barMark: "5",
          barType: "main",
          diameter: 12,
          quantity: openingCount * 4,
          shapeCode: "00",
          zone: "OPENING TRIMMER",
          dimensionA: trimLen,
        });
      }
    }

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

  } else if (elementType === "box_culvert") {
    const IW  = Number(dims.internalWidth  ?? 1200);
    const IH  = Number(dims.internalHeight ?? 1200);
    const WT  = Number(dims.wallThickness  ?? 150);
    const TST = Number(dims.topSlabThickness    ?? 200);
    const BST = Number(dims.bottomSlabThickness ?? 200);
    const L   = Number(dims.length ?? 1000);
    const OW  = IW + 2 * WT;
    const OH  = IH + TST + BST;
    const sp  = 150;
    bars.push({ barMark: "1", barType: "main",         diameter: 16, quantity: Math.ceil(OH / sp) + 1, shapeCode: "00", zone: "SIDE WALL HORIZONTAL",  spacing: sp, dimensionA: IH - 2 * cover });
    bars.push({ barMark: "2", barType: "distribution", diameter: 12, quantity: Math.ceil(L  / sp) + 1, shapeCode: "00", zone: "SIDE WALL VERTICAL",    spacing: sp, dimensionA: OH - 2 * cover });
    bars.push({ barMark: "3", barType: "main",         diameter: 16, quantity: Math.ceil(OW / sp) + 1, shapeCode: "00", zone: "TOP SLAB TRANSVERSE",   spacing: sp, dimensionA: OW - 2 * cover });
    bars.push({ barMark: "4", barType: "main",         diameter: 16, quantity: Math.ceil(OW / sp) + 1, shapeCode: "00", zone: "BOTTOM SLAB TRANSVERSE", spacing: sp, dimensionA: OW - 2 * cover });
    bars.push({ barMark: "5", barType: "link",         diameter: 12, quantity: Math.ceil(IW / 300),     shapeCode: "11", zone: "WALL TIE",               dimensionA: TST - 2 * cover, dimensionB: WT - 2 * cover });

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
