import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { svg2pdf } from "svg2pdf.js";
import type {
  BBSResult,
  Element,
  ReinforcementBar,
  Settings,
} from "@workspace/api-client-react";
import { computeDrawingModel } from "./geometry";
import { buildDrawingSvg, PAPER_MM_PER_SVG_UNIT } from "./svg";
import { downloadBlob, safeFileName } from "./download";

const SVG_W = 1190;
const SVG_H = 842;

function svgStringToElement(svg: string): SVGSVGElement {
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  return doc.documentElement as unknown as SVGSVGElement;
}

export async function exportProductionPdf(
  element: Element,
  bars: ReinforcementBar[],
  bbs: BBSResult | undefined,
  settings?: Settings,
  scale?: number,
): Promise<void> {
  const model = computeDrawingModel(element, bars);
  const svg = buildDrawingSvg(model, {
    width: SVG_W,
    height: SVG_H,
    companyName: settings?.companyName,
    scale,
  });

  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 10;
  // Place the sheet at exactly the factor the SVG was built around, so the
  // chosen 1:N scale measures correctly with a ruler off the printout.
  const pdfScale = PAPER_MM_PER_SVG_UNIT;
  const drawW = SVG_W * pdfScale;
  const drawH = SVG_H * pdfScale;

  // Render the drawing SVG into the PDF. svg2pdf needs the node attached.
  const holder = document.createElement("div");
  holder.style.position = "fixed";
  holder.style.left = "-10000px";
  holder.style.top = "0";
  const el = svgStringToElement(svg);
  holder.appendChild(el);
  document.body.appendChild(holder);
  try {
    await svg2pdf(el, doc, {
      x: (pageW - drawW) / 2,
      y: margin,
      width: drawW,
      height: drawH,
    });
  } finally {
    document.body.removeChild(holder);
  }

  // BBS table page(s).
  if (bbs && bbs.rows.length > 0) {
    doc.addPage("a4", "landscape");
    doc.setFontSize(14);
    doc.text(`Bar Bending Schedule — ${element.name}`, margin, 14);
    doc.setFontSize(9);
    doc.text(
      `${settings?.companyName ? settings.companyName + "  ·  " : ""}${bbs.standard}  ·  Grade ${element.concreteGrade}  ·  Cover ${element.cover} mm`,
      margin,
      20,
    );

    autoTable(doc, {
      startY: 24,
      styles: { fontSize: 7, cellPadding: 1.2 },
      headStyles: { fillColor: [31, 41, 55], textColor: 255 },
      head: [
        [
          "Mark",
          "Zone",
          "Type",
          "Dia",
          "Shape",
          "Qty",
          "No.",
          "Total",
          "Cut Len",
          "A",
          "B",
          "C",
          "D",
          "Unit Wt",
          "Wt (kg)",
          "Remarks",
        ],
      ],
      body: bbs.rows.map((r) => [
        r.barMark,
        r.element,
        (r.barType ?? "main").replace(/_/g, " "),
        `T${r.diameter}`,
        r.shapeCode,
        r.quantity,
        r.noOfBars,
        r.total,
        r.cutLength,
        r.dimensionA ?? "-",
        r.dimensionB ?? "-",
        r.dimensionC ?? "-",
        r.dimensionD ?? "-",
        r.unitWeight.toFixed(3),
        r.totalWeight.toFixed(2),
        r.remarks ?? "",
      ]),
    });

    const afterY =
      (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
        ?.finalY ?? 24;
    autoTable(doc, {
      startY: afterY + 6,
      styles: { fontSize: 8, cellPadding: 1.5 },
      headStyles: { fillColor: [37, 99, 235], textColor: 255 },
      head: [["Diameter", "Bar Count", "Total Length (mm)", "Total Weight (kg)"]],
      body: bbs.summary.byDiameter.map((s) => [
        `T${s.diameter}`,
        s.barCount,
        Math.round(s.totalLength),
        s.totalWeight.toFixed(2),
      ]),
      foot: [
        [
          "GRAND TOTAL",
          "",
          Math.round(bbs.summary.totalLength),
          bbs.summary.totalWeight.toFixed(2),
        ],
      ],
      footStyles: { fillColor: [17, 24, 39], textColor: 255, fontStyle: "bold" },
    });
  }

  downloadBlob(doc.output("blob"), `drawing_${safeFileName(element.name)}.pdf`);
}
