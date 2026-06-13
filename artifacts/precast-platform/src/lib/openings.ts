export interface Opening {
  diameter: number;
  elevation: number;
  /** Plan bearing around the chamber (degrees); undefined = auto even spacing. */
  angle?: number;
  /** Overall shear-nib block width in the wall plane (mm); 0 = no nib. */
  nibWidth: number;
  /** Overall shear-nib block height in the wall plane (mm); 0 = no nib. */
  nibHeight: number;
}

/**
 * Canonical pipe-opening list for an element. Prefers the per-opening
 * `dimensions.openings` array (each with its own diameter/elevation and its own
 * shear-nib size) and falls back to the legacy single-diameter model
 * (openingCount × openingDiameter at a shared openingElevation) so older
 * elements keep rendering correctly. Per-opening nib dims fall back to the
 * legacy shared shearNibWidth/shearNibHeight when a row doesn't set its own.
 */
export function getOpenings(dims: Record<string, unknown>): Opening[] {
  const fbW = Number((dims as Record<string, unknown>).shearNibWidth ?? (dims as Record<string, unknown>).nibWidth) || 0;
  const fbH = Number((dims as Record<string, unknown>).shearNibHeight ?? (dims as Record<string, unknown>).nibHeight) || 0;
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
