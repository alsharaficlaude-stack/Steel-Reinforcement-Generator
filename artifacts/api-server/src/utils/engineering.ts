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

export function calcBar(data: BarCalcInput) {
  const { diameter, quantity, shapeCode } = data;
  const A = data.dimensionA ?? 0;
  const B = data.dimensionB ?? 0;
  const C = data.dimensionC ?? 0;
  const D = data.dimensionD ?? 0;

  let cutLength = 0;
  const code = String(shapeCode).padStart(2, "0");

  if (code === "00" || code === "01") {
    cutLength = A;
  } else if (code === "11") {
    cutLength = A + B + 16 * diameter;
  } else if (code === "21") {
    cutLength = A + B + C + 16 * diameter;
  } else if (code === "25" || code === "26") {
    cutLength = A + 2 * B + 16 * diameter;
  } else if (code === "32" || code === "33") {
    cutLength = 2 * (A + B) + 24 * diameter;
  } else if (code === "41" || code === "51") {
    cutLength = A + B + C + D + 24 * diameter;
  } else if (code === "60") {
    cutLength = Math.PI * A + 24 * diameter;
  } else if (code === "98" || code === "99") {
    cutLength = Math.PI * A;
  } else {
    cutLength = A + B + C + D;
  }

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

export function suggestReinforcement(
  elementType: string,
  dims: Record<string, unknown>,
  cover: number
): SuggestedBar[] {
  const bars: SuggestedBar[] = [];

  if (elementType === "pipe" || elementType === "jacking_pipe") {
    const OD = Number(dims.externalDiameter ?? 765);
    const ID = Number(dims.internalDiameter ?? 500);
    const L = Number(dims.length ?? 3000);
    const midDia = (OD + ID) / 2;
    const outerCirc = Math.PI * (OD - 2 * cover);
    const innerCirc = Math.PI * (ID + 2 * cover);
    const ringSpacing = L <= 2000 ? 150 : 200;
    const rings = Math.ceil(L / ringSpacing) + 1;
    const longQty = OD <= 600 ? 6 : OD <= 900 ? 8 : OD <= 1200 ? 10 : 12;
    bars.push({ barMark: "1", barType: "circular", diameter: 12, quantity: rings, shapeCode: "60", zone: "OUTER RING", dimensionA: Math.round(outerCirc / Math.PI), spacing: ringSpacing });
    bars.push({ barMark: "2", barType: "circular", diameter: 12, quantity: rings, shapeCode: "60", zone: "INNER RING", dimensionA: Math.round(innerCirc / Math.PI), spacing: ringSpacing });
    bars.push({ barMark: "3", barType: "main", diameter: 12, quantity: longQty, shapeCode: "00", zone: "LONGITUDINAL", dimensionA: L });

  } else if (elementType === "manhole_ring" || elementType === "manhole_base") {
    const OD = Number(dims.externalDiameter ?? 1700);
    const ID = Number(dims.internalDiameter ?? 1100);
    const H = Number(dims.height ?? 300);
    const WT = (OD - ID) / 2;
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
    }

  } else if (elementType === "beam") {
    const W = Number(dims.width ?? 400);
    const H = Number(dims.height ?? 800);
    const L = Number(dims.length ?? 8000);
    const mainDia = H >= 800 ? 20 : 16;
    const mainQty = W <= 300 ? 2 : W <= 500 ? 3 : 4;
    const topQty = Math.max(2, Math.ceil(mainQty / 2));
    const linkSpacing = H >= 600 ? 200 : 150;
    const linkQty = Math.floor(L / linkSpacing) + 1;
    bars.push({ barMark: "1", barType: "main", diameter: mainDia, quantity: mainQty, shapeCode: "00", zone: "BOTTOM", dimensionA: L - 2 * cover });
    bars.push({ barMark: "2", barType: "main", diameter: mainDia - 4, quantity: topQty, shapeCode: "00", zone: "TOP", dimensionA: L - 2 * cover });
    bars.push({ barMark: "3", barType: "stirrup", diameter: 10, quantity: linkQty, shapeCode: "33", zone: "LINKS", spacing: linkSpacing, dimensionA: W - 2 * cover, dimensionB: H - 2 * cover });

  } else if (elementType === "column") {
    const W = Number(dims.width ?? 400);
    const H2 = Number(dims.height ?? 400);
    const L = Number(dims.length ?? 4000);
    const mainDia = W >= 500 ? 25 : 20;
    const mainQty = W <= 300 ? 4 : W <= 500 ? 6 : 8;
    const linkSpacing = 200;
    const linkQty = Math.floor(L / linkSpacing) + 1;
    bars.push({ barMark: "1", barType: "main", diameter: mainDia, quantity: mainQty, shapeCode: "00", zone: "MAIN", dimensionA: L - 2 * cover });
    bars.push({ barMark: "2", barType: "link", diameter: 10, quantity: linkQty, shapeCode: "33", zone: "LINKS", spacing: linkSpacing, dimensionA: W - 2 * cover, dimensionB: H2 - 2 * cover });

  } else if (elementType === "slab") {
    const W = Number(dims.width ?? 4000);
    const H = Number(dims.height ?? 4000);
    const T = Number(dims.thickness ?? 200);
    const spacing = T <= 150 ? 150 : 200;
    bars.push({ barMark: "1", barType: "mesh", diameter: 10, quantity: Math.ceil(H / spacing) + 1, shapeCode: "00", zone: "BOTTOM TRANSVERSE", spacing, dimensionA: W - 2 * cover });
    bars.push({ barMark: "2", barType: "mesh", diameter: 10, quantity: Math.ceil(W / spacing) + 1, shapeCode: "00", zone: "BOTTOM LONGITUDINAL", spacing, dimensionA: H - 2 * cover });
    bars.push({ barMark: "3", barType: "distribution", diameter: 10, quantity: Math.ceil(H / spacing) + 1, shapeCode: "00", zone: "TOP TRANSVERSE", spacing, dimensionA: W - 2 * cover });
    bars.push({ barMark: "4", barType: "distribution", diameter: 10, quantity: Math.ceil(W / spacing) + 1, shapeCode: "00", zone: "TOP LONGITUDINAL", spacing, dimensionA: H - 2 * cover });

  } else if (elementType === "wall_panel" || elementType === "sandwich_panel") {
    const W = Number(dims.width ?? 3000);
    const H = Number(dims.height ?? 3000);
    const T = Number(dims.thickness ?? 200);
    const spacing = 200;
    bars.push({ barMark: "1", barType: "mesh", diameter: 10, quantity: Math.ceil(H / spacing) + 1, shapeCode: "00", zone: "HORIZONTAL FACE 1", spacing, dimensionA: W - 2 * cover });
    bars.push({ barMark: "2", barType: "distribution", diameter: 10, quantity: Math.ceil(W / spacing) + 1, shapeCode: "00", zone: "VERTICAL FACE 1", spacing, dimensionA: H - 2 * cover });
    bars.push({ barMark: "3", barType: "mesh", diameter: 10, quantity: Math.ceil(H / spacing) + 1, shapeCode: "00", zone: "HORIZONTAL FACE 2", spacing, dimensionA: W - 2 * cover });
    bars.push({ barMark: "4", barType: "distribution", diameter: 10, quantity: Math.ceil(W / spacing) + 1, shapeCode: "00", zone: "VERTICAL FACE 2", spacing, dimensionA: H - 2 * cover });

  } else if (elementType === "box_culvert") {
    const IW = Number(dims.internalWidth ?? 1200);
    const IH = Number(dims.internalHeight ?? 1200);
    const WT = Number(dims.wallThickness ?? 150);
    const TST = Number(dims.topSlabThickness ?? 200);
    const BST = Number(dims.bottomSlabThickness ?? 200);
    const L = Number(dims.length ?? 1000);
    const OW = IW + 2 * WT;
    const OH = IH + TST + BST;
    const spacingWall = 150;
    const spacingSlab = 150;
    const wallBarsH = Math.ceil(OH / spacingWall) + 1;
    const wallBarsV = Math.ceil(L / spacingWall) + 1;
    const slabBarsX = Math.ceil(OW / spacingSlab) + 1;
    const slabBarsZ = Math.ceil(L / spacingSlab) + 1;
    bars.push({ barMark: "1", barType: "main", diameter: 16, quantity: wallBarsH, shapeCode: "00", zone: "SIDE WALL HORIZONTAL", spacing: spacingWall, dimensionA: IH - 2 * cover });
    bars.push({ barMark: "2", barType: "distribution", diameter: 12, quantity: wallBarsV, shapeCode: "00", zone: "SIDE WALL VERTICAL", spacing: spacingWall, dimensionA: OH - 2 * cover });
    bars.push({ barMark: "3", barType: "main", diameter: 16, quantity: slabBarsX, shapeCode: "00", zone: "TOP SLAB TRANSVERSE", spacing: spacingSlab, dimensionA: OW - 2 * cover });
    bars.push({ barMark: "4", barType: "main", diameter: 16, quantity: slabBarsX, shapeCode: "00", zone: "BOTTOM SLAB TRANSVERSE", spacing: spacingSlab, dimensionA: OW - 2 * cover });
    bars.push({ barMark: "5", barType: "link", diameter: 12, quantity: Math.ceil(IW / 300), shapeCode: "11", zone: "WALL TIE", dimensionA: TST - 2 * cover, dimensionB: WT - 2 * cover });

  } else if (elementType === "pile") {
    const OD = Number(dims.externalDiameter ?? dims.width ?? 400);
    const L = Number(dims.length ?? 8000);
    const mainQty = OD <= 400 ? 6 : OD <= 600 ? 8 : 10;
    const mainDia = OD <= 400 ? 16 : 20;
    const linkSpacing = 150;
    const linkQty = Math.floor(L / linkSpacing) + 1;
    const linkCirc = Math.PI * (OD - 2 * cover);
    bars.push({ barMark: "1", barType: "main", diameter: mainDia, quantity: mainQty, shapeCode: "00", zone: "LONGITUDINAL", dimensionA: L - 2 * cover });
    bars.push({ barMark: "2", barType: "stirrup", diameter: 10, quantity: linkQty, shapeCode: "60", zone: "HELIX LINKS", spacing: linkSpacing, dimensionA: Math.round(linkCirc / Math.PI) });

  } else if (elementType === "tunnel_segment") {
    const W = Number(dims.width ?? 1500);
    const T = Number(dims.thickness ?? 250);
    const L = Number(dims.length ?? 1200);
    const spacingMain = 150;
    const spacingDist = 200;
    bars.push({ barMark: "1", barType: "main", diameter: 16, quantity: Math.ceil(L / spacingMain) + 1, shapeCode: "00", zone: "INTRADOS TRANSVERSE", spacing: spacingMain, dimensionA: W - 2 * cover });
    bars.push({ barMark: "2", barType: "main", diameter: 16, quantity: Math.ceil(W / spacingMain) + 1, shapeCode: "00", zone: "INTRADOS LONGITUDINAL", spacing: spacingMain, dimensionA: L - 2 * cover });
    bars.push({ barMark: "3", barType: "distribution", diameter: 12, quantity: Math.ceil(L / spacingDist) + 1, shapeCode: "00", zone: "EXTRADOS TRANSVERSE", spacing: spacingDist, dimensionA: W - 2 * cover });
    bars.push({ barMark: "4", barType: "distribution", diameter: 12, quantity: Math.ceil(W / spacingDist) + 1, shapeCode: "00", zone: "EXTRADOS LONGITUDINAL", spacing: spacingDist, dimensionA: L - 2 * cover });

  } else if (elementType === "u_drain") {
    const IW = Number(dims.internalWidth ?? dims.width ?? 600);
    const IH = Number(dims.internalHeight ?? dims.height ?? 600);
    const WT = Number(dims.wallThickness ?? 100);
    const L = Number(dims.length ?? 1000);
    const spacing = 150;
    bars.push({ barMark: "1", barType: "main", diameter: 12, quantity: Math.ceil(L / spacing) + 1, shapeCode: "25", zone: "U-BARS", spacing, dimensionA: IH - cover, dimensionB: IW - 2 * cover });
    bars.push({ barMark: "2", barType: "distribution", diameter: 10, quantity: Math.ceil(IW / spacing) + 1, shapeCode: "00", zone: "LONGITUDINAL", spacing, dimensionA: L - 2 * cover });

  } else if (elementType === "l_wall") {
    const W = Number(dims.width ?? 300);
    const H = Number(dims.height ?? 2000);
    const BaseW = Number(dims.length ?? 1200);
    const spacing = 200;
    bars.push({ barMark: "1", barType: "main", diameter: 16, quantity: Math.ceil(H / spacing) + 1, shapeCode: "00", zone: "WALL VERTICAL", spacing, dimensionA: H - 2 * cover });
    bars.push({ barMark: "2", barType: "distribution", diameter: 12, quantity: Math.ceil(BaseW / spacing) + 1, shapeCode: "00", zone: "BASE HORIZONTAL", spacing, dimensionA: BaseW - 2 * cover });
    bars.push({ barMark: "3", barType: "link", diameter: 10, quantity: Math.ceil(H / (spacing * 2)), shapeCode: "11", zone: "WALL TIE", dimensionA: W - 2 * cover, dimensionB: 100 });

  } else if (elementType === "staircase") {
    const W = Number(dims.width ?? 1200);
    const L = Number(dims.length ?? 4000);
    const T = Number(dims.thickness ?? 200);
    const spacing = 150;
    bars.push({ barMark: "1", barType: "main", diameter: 16, quantity: Math.ceil(W / spacing) + 1, shapeCode: "00", zone: "LONGITUDINAL BOTTOM", spacing, dimensionA: L - 2 * cover });
    bars.push({ barMark: "2", barType: "distribution", diameter: 10, quantity: Math.ceil(L / 250) + 1, shapeCode: "00", zone: "TRANSVERSE", spacing: 250, dimensionA: W - 2 * cover });

  } else {
    // Custom / hollow_core_slab / double_tee — generic slab-like
    const W = Number(dims.width ?? 1200);
    const H = Number(dims.height ?? dims.length ?? 4000);
    const spacing = 200;
    bars.push({ barMark: "1", barType: "main", diameter: 12, quantity: Math.ceil(W / spacing) + 1, shapeCode: "00", zone: "LONGITUDINAL", spacing, dimensionA: H - 2 * cover });
    bars.push({ barMark: "2", barType: "distribution", diameter: 10, quantity: Math.ceil(H / spacing) + 1, shapeCode: "00", zone: "TRANSVERSE", spacing, dimensionA: W - 2 * cover });
  }

  return bars;
}
