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

// Render one view into a target box [px,py,pw,ph] (SVG user units), flipping Y
// so model +Y points up, scaled to fit with a margin.
function renderView(
  view: DrawView,
  px: number,
  py: number,
  pw: number,
  ph: number,
): string {
  const margin = 0.12;
  const titleSpace = 40;
  const w = view.maxX - view.minX || 1;
  const h = view.maxY - view.minY || 1;
  const availW = pw * (1 - margin * 2);
  const availH = (ph - titleSpace) * (1 - margin * 2);
  const scale = Math.min(availW / w, availH / h);
  const drawW = w * scale;
  const drawH = h * scale;
  const offX = px + (pw - drawW) / 2;
  const offY = py + titleSpace + (ph - titleSpace - drawH) / 2;

  const tx = (x: number) => offX + (x - view.minX) * scale;
  const ty = (y: number) => offY + (view.maxY - y) * scale; // flip Y

  const parts: string[] = [];
  parts.push(
    `<rect x="${px}" y="${py}" width="${pw}" height="${ph}" fill="none" stroke="#e5e7eb" stroke-width="1"/>`,
  );
  parts.push(
    `<text x="${px + pw / 2}" y="${py + 24}" text-anchor="middle" font-family="monospace" font-size="16" font-weight="700" fill="#111827">${esc(
      view.name,
    )}</text>`,
  );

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
        `<circle cx="${tx(e.cx!)}" cy="${ty(e.cy!)}" r="${e.r! * scale}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`,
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
      const fs = Math.max(8, (e.size ?? 60) * scale);
      const anchor = e.anchor ?? "middle";
      parts.push(
        `<text x="${tx(e.tx!)}" y="${ty(e.ty!)}" text-anchor="${anchor}" font-family="monospace" font-size="${fs}" fill="${stroke}">${esc(
          e.text ?? "",
        )}</text>`,
      );
    }
  }
  return parts.join("\n");
}

export interface SvgOptions {
  width?: number;
  height?: number;
  companyName?: string | null;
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
  model.views.forEach((v, i) => {
    const cx = viewsAreaX + (i % cols) * cellW;
    const cy = viewsAreaY + Math.floor(i / cols) * cellH;
    parts.push(renderView(v, cx + 6, cy + 6, cellW - 12, cellH - 12));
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
  parts.push(
    `<text x="${W - pad - 8}" y="${fy + 26}" text-anchor="end" font-size="11" fill="#6b7280">SCALE: NTS</text>`,
  );
  parts.push(
    `<text x="${W - pad - 8}" y="${fy + 46}" text-anchor="end" font-size="11" fill="#6b7280">UNITS: mm</text>`,
  );

  parts.push("</svg>");
  return parts.join("\n");
}
