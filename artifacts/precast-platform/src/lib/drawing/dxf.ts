import type { DrawingModel, DrawView } from "./geometry";

// Minimal but valid DXF (R12 ASCII) writer. Emits LINE, CIRCLE, POLYLINE and
// TEXT entities on named layers so the reinforcement drawing opens in any CAD.
// R12 (AC1009) predates LWPOLYLINE, so closed shapes use the classic
// POLYLINE/VERTEX/SEQEND form for maximum compatibility.

const LAYERS = [
  { name: "CONCRETE", color: 7 },
  { name: "REBAR", color: 1 },
  { name: "TEXT", color: 3 },
  { name: "DIM", color: 5 },
  { name: "VOID", color: 8 },
];

class DxfWriter {
  private parts: string[] = [];

  private g(code: number, value: string | number) {
    this.parts.push(String(code));
    this.parts.push(String(value));
  }

  header() {
    this.g(0, "SECTION");
    this.g(2, "HEADER");
    this.g(9, "$ACADVER");
    this.g(1, "AC1009");
    this.g(0, "ENDSEC");
    // tables (layers)
    this.g(0, "SECTION");
    this.g(2, "TABLES");
    this.g(0, "TABLE");
    this.g(2, "LAYER");
    this.g(70, LAYERS.length);
    for (const l of LAYERS) {
      this.g(0, "LAYER");
      this.g(2, l.name);
      this.g(70, 0);
      this.g(62, l.color);
      this.g(6, "CONTINUOUS");
    }
    this.g(0, "ENDTAB");
    this.g(0, "ENDSEC");
    this.g(0, "SECTION");
    this.g(2, "ENTITIES");
  }

  line(layer: string, x1: number, y1: number, x2: number, y2: number) {
    this.g(0, "LINE");
    this.g(8, layer);
    this.g(10, x1);
    this.g(20, y1);
    this.g(11, x2);
    this.g(21, y2);
  }

  circle(layer: string, cx: number, cy: number, r: number) {
    this.g(0, "CIRCLE");
    this.g(8, layer);
    this.g(10, cx);
    this.g(20, cy);
    this.g(40, r);
  }

  polyline(layer: string, pts: [number, number][], closed: boolean) {
    this.g(0, "POLYLINE");
    this.g(8, layer);
    this.g(66, 1);
    this.g(70, closed ? 1 : 0);
    for (const [x, y] of pts) {
      this.g(0, "VERTEX");
      this.g(8, layer);
      this.g(10, x);
      this.g(20, y);
    }
    this.g(0, "SEQEND");
    this.g(8, layer);
  }

  text(layer: string, x: number, y: number, h: number, s: string) {
    this.g(0, "TEXT");
    this.g(8, layer);
    this.g(10, x);
    this.g(20, y);
    this.g(40, h);
    this.g(1, s.replace(/\n/g, " "));
  }

  end(): string {
    this.g(0, "ENDSEC");
    this.g(0, "EOF");
    return this.parts.join("\n");
  }
}

function emitView(w: DxfWriter, view: DrawView, dx: number, dy: number) {
  const ox = dx - view.minX;
  const oy = dy - view.minY;
  // view title
  const titleH = Math.max(40, (view.maxY - view.minY) * 0.05);
  w.text("TEXT", dx, dy + (view.maxY - view.minY) + titleH * 2, titleH, view.name);
  for (const e of view.entities) {
    if (e.type === "line") {
      w.line(e.layer, e.x1! + ox, e.y1! + oy, e.x2! + ox, e.y2! + oy);
    } else if (e.type === "circle") {
      w.circle(e.layer, e.cx! + ox, e.cy! + oy, e.r!);
    } else if (e.type === "polyline") {
      w.polyline(
        e.layer,
        e.points!.map(([x, y]) => [x + ox, y + oy] as [number, number]),
        !!e.closed,
      );
    } else if (e.type === "text") {
      w.text(e.layer, e.tx! + ox, e.ty! + oy, e.size ?? 60, e.text ?? "");
    }
  }
}

export function buildDrawingDxf(model: DrawingModel): string {
  const w = new DxfWriter();
  w.header();
  // lay views left-to-right with a gap
  let cursorX = 0;
  for (const view of model.views) {
    const vw = view.maxX - view.minX || 1;
    emitView(w, view, cursorX, 0);
    cursorX += vw * 1.25 + vw * 0.25;
  }
  // notes block at top-left above views
  const totalW = cursorX || 1000;
  let ny = (model.views[0]?.maxY ?? 1000) + totalW * 0.08;
  w.text("TEXT", 0, ny + totalW * 0.05, totalW * 0.025, model.title);
  for (const note of model.notes) {
    ny += totalW * 0.03;
    w.text("TEXT", 0, ny, totalW * 0.018, `- ${note}`);
  }
  return w.end();
}
