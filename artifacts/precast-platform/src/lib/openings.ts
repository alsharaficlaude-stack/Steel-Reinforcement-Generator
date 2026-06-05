export interface Opening {
  diameter: number;
  elevation: number;
}

/**
 * Canonical pipe-opening list for an element. Prefers the per-opening
 * `dimensions.openings` array (each with its own diameter/elevation) and falls
 * back to the legacy single-diameter model (openingCount × openingDiameter at a
 * shared openingElevation) so older elements keep rendering correctly.
 */
export function getOpenings(dims: Record<string, unknown>): Opening[] {
  const raw = (dims as { openings?: unknown }).openings;
  if (Array.isArray(raw) && raw.length > 0) {
    const list = raw
      .map((o) => {
        const obj = (o ?? {}) as Record<string, unknown>;
        return {
          diameter: Number(obj.diameter) || 0,
          elevation: Number(obj.elevation) || 0,
        };
      })
      .filter((o) => o.diameter > 0);
    if (list.length > 0) return list;
  }
  const count = Math.round(Number(dims.openingCount) || 0);
  const diameter = Number(dims.openingDiameter) || 0;
  const elevation = Number(dims.openingElevation) || 0;
  if (count > 0 && diameter > 0) {
    return Array.from({ length: count }, () => ({ diameter, elevation }));
  }
  return [];
}
