import type { DrawEntity, DrawView, DrawingModel, Layer } from "./geometry";

const LAYER_STROKE: Record<Layer, string> = {
  CONCRETE: "#1f2937",
  REBAR: "#dc2626",
  TEXT: "#111827",
  DIM: "#2563eb",
  VOID: "#9ca3af",
};

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// Standard architectural/engineering scale denominators (drawing 1:N).
export const STANDARD_SCALES = [5, 10, 20, 25, 50, 100, 200] as const;

// How many millimetres of physical paper one SVG user unit occupies once the
// 1190×842 sheet is placed on A4 landscape (297×210 mm, 10 mm margins). The
// height is the binding dimension: (210 - 2·10) / 842. The PDF exporter places
// the sheet at exactly this factor so that a drawing rendered at 1:N measures
// correctly with a ruler off a printout.
export const PAPER_MM_PER_SVG_UNIT = 190 / 842;

// SVG user units per real-world millimetre for a given 1:scale.
function svgUnitsPerMm(scale: number): number {
  return 1 / (scale * PAPER_MM_PER_SVG_UNIT);
}

// Per-view layout fractions (must match between scale picking and rendering).
const VIEW_MARGIN = 0.12;
const VIEW_TITLE_SPACE = 40;

function availForView(pw: number, ph: number): { availW: number; availH: number } {
  return {
    availW: pw * (1 - VIEW_MARGIN * 2),
    availH: (ph - VIEW_TITLE_SPACE) * (1 - VIEW_MARGIN * 2),
  };
}

// Pick the largest standard scale (smallest denominator) at which every view
// still fits inside its cell. Falls back to the smallest scale if nothing fits.
function pickScale(views: DrawView[], availW: number, availH: number): number {
  for (const s of STANDARD_SCALES) {
    const f = svgUnitsPerMm(s);
    const ok = views.every((v) => {
      const w = (v.maxX - v.minX || 1) * f;
      const h = (v.maxY - v.minY || 1) * f;
      return w <= availW && h <= availH;
    });
    if (ok) return s;
  }
  return STANDARD_SCALES[STANDARD_SCALES.length - 1];
}

// Round to a "nice" 1/2/5 × 10ⁿ value for scale-bar intervals.
function niceRound(v: number): number {
  if (v <= 0) return 1;
  const exp = Math.floor(Math.log10(v));
  const base = Math.pow(10, exp);
  const f = v / base;
  const nice = f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10;
  return nice * base;
}

// Graphical scale bar. Drawn in SVG units but labelled in real-world distance,
// so it stays correct even if the sheet is photocopied or rescaled.
function scaleBar(x: number, y: number, scale: number): string[] {
  const f = svgUnitsPerMm(scale);
  const barRealMm = niceRound(50 * scale); // ~50 mm of paper worth of length
  const barSvgLen = barRealMm * f;
  const divs = 4;
  const segSvg = barSvgLen / divs;
  const barH = 6;
  const parts: string[] = [];
  for (let i = 0; i < divs; i++) {
    const fill = i % 2 === 0 ? "#111827" : "#ffffff";
    parts.push(
      `<rect x="${x + i * segSvg}" y="${y - barH}" width="${segSvg}" height="${barH}" fill="${fill}" stroke="#111827" stroke-width="0.8"/>`,
    );
  }
  const inM = barRealMm >= 1000;
  const unit = inM ? "m" : "mm";
  const fmt = (mm: number) => (inM ? `${+(mm / 1000).toFixed(2)}` : `${mm}`);
  const vals = [0, barRealMm / 2, barRealMm];
  vals.forEach((v, idx) => {
    const lx = x + (v / barRealMm) * barSvgLen;
    parts.push(
      `<line x1="${lx}" y1="${y - barH}" x2="${lx}" y2="${y + 3}" stroke="#111827" stroke-width="0.8"/>`,
    );
    const last = idx === vals.length - 1;
    const anchor = idx === 0 ? "start" : last ? "end" : "middle";
    const label = last ? `${fmt(v)} ${unit}` : fmt(v);
    parts.push(
      `<text x="${lx}" y="${y + 14}" text-anchor="${anchor}" font-size="10" fill="#374151">${label}</text>`,
    );
  });
  return parts;
}

// Render one view into a target box [px,py,pw,ph] (SVG user units) at a fixed
// drawing scale, flipping Y so model +Y points up. Drawing content is clipped
// to the cell so an over-scaled view cannot spill into its neighbours.
function renderView(
  view: DrawView,
  px: number,
  py: number,
  pw: number,
  ph: number,
  scale: number,
  clipId: string,
): string {
  const f = svgUnitsPerMm(scale);
  const w = view.maxX - view.minX || 1;
  const h = view.maxY - view.minY || 1;
  const drawW = w * f;
  const drawH = h * f;
  const offX = px + (pw - drawW) / 2;
  const offY = py + VIEW_TITLE_SPACE + (ph - VIEW_TITLE_SPACE - drawH) / 2;

  const tx = (x: number) => offX + (x - view.minX) * f;
  const ty = (y: number) => offY + (view.maxY - y) * f; // flip Y

  const parts: string[] = [];
  parts.push(
    `<rect x="${px}" y="${py}" width="${pw}" height="${ph}" fill="none" stroke="#e5e7eb" stroke-width="1"/>`,
  );
  parts.push(
    `<text x="${px + pw / 2}" y="${py + 24}" text-anchor="middle" font-family="monospace" font-size="16" font-weight="700" fill="#111827">${esc(
      view.name,
    )}  <tspan font-size="11" font-weight="400" fill="#6b7280">1:${scale}</tspan></text>`,
  );
  parts.push(
    `<clipPath id="${clipId}"><rect x="${px}" y="${py + VIEW_TITLE_SPACE - 6}" width="${pw}" height="${ph - VIEW_TITLE_SPACE + 6}"/></clipPath>`,
  );
  parts.push(`<g clip-path="url(#${clipId})">`);

  for (const e of view.entities) {
    const stroke = LAYER_STROKE[e.layer];
    const sw = e.layer === "CONCRETE" ? 2 : e.layer === "REBAR" ? 1.6 : 1;
    const dash = e.dashed ? ` stroke-dasharray="6 4"` : "";
    if (e.type === "line") {
      parts.push(
        `<line x1="${tx(e.x1!)}" y1="${ty(e.y1!)}" x2="${tx(e.x2!)}" y2="${ty(
          e.y2!,
        )}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`,
      );
    } else if (e.type === "circle") {
      const fill = e.layer === "REBAR" && !e.dashed ? stroke : "none";
      parts.push(
        `<circle cx="${tx(e.cx!)}" cy="${ty(e.cy!)}" r="${e.r! * f}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`,
      );
    } else if (e.type === "polyline") {
      const pts = e
        .points!.map(([x, y]) => `${tx(x)},${ty(y)}`)
        .join(" ");
      const tag = e.closed ? "polygon" : "polyline";
      parts.push(
        `<${tag} points="${pts}" fill="none" stroke="${stroke}" stroke-width="${sw}"${dash}/>`,
      );
    } else if (e.type === "text") {
      const fs = Math.max(8, (e.size ?? 60) * f);
      const anchor = e.anchor ?? "middle";
      parts.push(
        `<text x="${tx(e.tx!)}" y="${ty(e.ty!)}" text-anchor="${anchor}" font-family="monospace" font-size="${fs}" fill="${stroke}">${esc(
          e.text ?? "",
        )}</text>`,
      );
    }
  }
  parts.push(`</g>`);
  return parts.join("\n");
}

export interface SvgOptions {
  width?: number;
  height?: number;
  companyName?: string | null;
  // Drawing scale denominator (1:scale). Omit/undefined to auto-pick.
  scale?: number;
}

export function buildDrawingSvg(model: DrawingModel, opts: SvgOptions = {}): string {
  const W = opts.width ?? 1190;
  const H = opts.height ?? 842; // A4 landscape-ish ratio
  const pad = 16;
  const headerH = 56;
  const notesW = 300;
  const footerH = 70;

  const viewsAreaX = pad;
  const viewsAreaY = pad + headerH;
  const viewsAreaW = W - pad * 2 - notesW;
  const viewsAreaH = H - viewsAreaY - footerH - pad;

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="monospace">`,
  );
  parts.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>`);
  // outer border
  parts.push(
    `<rect x="${pad / 2}" y="${pad / 2}" width="${W - pad}" height="${H - pad}" fill="none" stroke="#111827" stroke-width="2"/>`,
  );
  // header
  parts.push(
    `<text x="${pad}" y="${pad + 24}" font-size="22" font-weight="800" fill="#111827">${esc(
      model.title,
    )}</text>`,
  );
  parts.push(
    `<text x="${pad}" y="${pad + 46}" font-size="13" fill="#4b5563">${esc(
      model.subtitle,
    )}</text>`,
  );
  if (opts.companyName) {
    parts.push(
      `<text x="${W - pad}" y="${pad + 24}" text-anchor="end" font-size="14" font-weight="700" fill="#111827">${esc(
        opts.companyName,
      )}</text>`,
    );
  }
  parts.push(
    `<text x="${W - pad}" y="${pad + 44}" text-anchor="end" font-size="11" fill="#6b7280">BS 8666:2020 · Production Drawing</text>`,
  );

  // views laid out in a grid
  const n = model.views.length;
  const cols = n <= 1 ? 1 : 2;
  const rows = Math.ceil(n / cols);
  const cellW = viewsAreaW / cols;
  const cellH = viewsAreaH / rows;

  // All views render at one shared scale so they are directly comparable.
  const { availW, availH } = availForView(cellW - 12, cellH - 12);
  const drawingScale = opts.scale ?? pickScale(model.views, availW, availH);

  model.views.forEach((v, i) => {
    const cx = viewsAreaX + (i % cols) * cellW;
    const cy = viewsAreaY + Math.floor(i / cols) * cellH;
    parts.push(
      renderView(v, cx + 6, cy + 6, cellW - 12, cellH - 12, drawingScale, `vclip-${i}`),
    );
  });

  // notes panel
  const nx = W - pad - notesW;
  parts.push(
    `<rect x="${nx}" y="${viewsAreaY}" width="${notesW}" height="${viewsAreaH}" fill="#f9fafb" stroke="#d1d5db" stroke-width="1"/>`,
  );
  parts.push(
    `<text x="${nx + 12}" y="${viewsAreaY + 22}" font-size="13" font-weight="700" fill="#111827">NOTES &amp; REINFORCEMENT</text>`,
  );
  model.notes.forEach((note, i) => {
    parts.push(
      `<text x="${nx + 12}" y="${viewsAreaY + 46 + i * 18}" font-size="11" fill="#374151">${esc(
        `• ${note}`,
      )}</text>`,
    );
  });

  // footer / title block
  const fy = H - footerH - pad / 2;
  parts.push(
    `<line x1="${pad / 2}" y1="${fy}" x2="${W - pad / 2}" y2="${fy}" stroke="#111827" stroke-width="1.5"/>`,
  );
  parts.push(
    `<text x="${pad + 8}" y="${fy + 26}" font-size="11" fill="#6b7280">DRAWN BY: PrecastOS</text>`,
  );
  parts.push(
    `<text x="${pad + 8}" y="${fy + 46}" font-size="11" fill="#6b7280">DATE: ${new Date()
      .toISOString()
      .slice(0, 10)}</text>`,
  );
  // legend
  const lx = W / 2 - 120;
  parts.push(
    `<line x1="${lx}" y1="${fy + 24}" x2="${lx + 24}" y2="${fy + 24}" stroke="${"#1f2937"}" stroke-width="2"/>`,
  );
  parts.push(
    `<text x="${lx + 30}" y="${fy + 28}" font-size="11" fill="#374151">Concrete</text>`,
  );
  parts.push(
    `<line x1="${lx}" y1="${fy + 44}" x2="${lx + 24}" y2="${fy + 44}" stroke="${"#dc2626"}" stroke-width="2" stroke-dasharray="6 4"/>`,
  );
  parts.push(
    `<text x="${lx + 30}" y="${fy + 48}" font-size="11" fill="#374151">Reinforcement</text>`,
  );
  // graphical scale bar (centre of the title block)
  const barX = W * 0.52;
  parts.push(...scaleBar(barX, fy + 44, drawingScale));
  parts.push(
    `<text x="${barX}" y="${fy + 18}" font-size="10" fill="#6b7280">SCALE BAR (mm at 1:${drawingScale})</text>`,
  );
  parts.push(
    `<text x="${W - pad - 8}" y="${fy + 26}" text-anchor="end" font-size="11" font-weight="700" fill="#111827">SCALE 1:${drawingScale}</text>`,
  );
  parts.push(
    `<text x="${W - pad - 8}" y="${fy + 46}" text-anchor="end" font-size="11" fill="#6b7280">UNITS: mm · A4</text>`,
  );

  parts.push("</svg>");
  return parts.join("\n");
}
