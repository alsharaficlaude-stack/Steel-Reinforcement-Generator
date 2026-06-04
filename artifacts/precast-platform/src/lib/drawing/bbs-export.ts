import * as XLSX from "xlsx";
import type {
  BBSResult,
  Element,
  ReinforcementBar,
  Settings,
} from "@workspace/api-client-react";
import { downloadBlob, downloadText, safeFileName } from "./download";

const HEADERS = [
  "Bar Mark",
  "Zone",
  "Bar Type",
  "Dia (mm)",
  "Shape Code",
  "Qty",
  "No. / Bar",
  "Total No.",
  "Cut Length (mm)",
  "A",
  "B",
  "C",
  "D",
  "Total Length (mm)",
  "Unit Wt (kg/m)",
  "Total Wt (kg)",
  "Remarks",
];

function rowValues(bbs: BBSResult): (string | number)[][] {
  return bbs.rows.map((r) => [
    r.barMark,
    r.element,
    (r.barType ?? "main").replace(/_/g, " "),
    r.diameter,
    r.shapeCode,
    r.quantity,
    r.noOfBars,
    r.total,
    r.cutLength,
    r.dimensionA ?? "",
    r.dimensionB ?? "",
    r.dimensionC ?? "",
    r.dimensionD ?? "",
    r.totalLength,
    Number(r.unitWeight.toFixed(4)),
    Number(r.totalWeight.toFixed(2)),
    r.remarks ?? "",
  ]);
}

function summaryRows(bbs: BBSResult): (string | number)[][] {
  const out: (string | number)[][] = [];
  out.push([]);
  out.push(["SUMMARY BY DIAMETER"]);
  out.push(["Diameter (mm)", "Bar Count", "Total Length (mm)", "Total Weight (kg)"]);
  for (const s of bbs.summary.byDiameter) {
    out.push([
      `T${s.diameter}`,
      s.barCount,
      Math.round(s.totalLength),
      Number(s.totalWeight.toFixed(2)),
    ]);
  }
  out.push([]);
  out.push([
    "GRAND TOTAL",
    "",
    Math.round(bbs.summary.totalLength),
    Number(bbs.summary.totalWeight.toFixed(2)),
  ]);
  return out;
}

export function exportBbsCsv(
  bbs: BBSResult,
  element: Element,
  settings?: Settings,
): void {
  const esc = (v: string | number) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines: string[] = [];
  if (settings?.companyName) lines.push(esc(settings.companyName));
  lines.push(esc(`Bar Bending Schedule - ${element.name}`));
  lines.push(esc(`Standard: ${bbs.standard}  Grade: ${element.concreteGrade}  Cover: ${element.cover}mm`));
  lines.push("");
  lines.push(HEADERS.map(esc).join(","));
  for (const r of rowValues(bbs)) lines.push(r.map(esc).join(","));
  for (const r of summaryRows(bbs)) lines.push(r.map(esc).join(","));
  downloadText(
    lines.join("\n"),
    `BBS_${safeFileName(element.name)}.csv`,
    "text/csv;charset=utf-8;",
  );
}

export function exportBbsExcel(
  bbs: BBSResult,
  element: Element,
  settings?: Settings,
): void {
  const aoa: (string | number)[][] = [];
  if (settings?.companyName) aoa.push([settings.companyName]);
  aoa.push([`Bar Bending Schedule - ${element.name}`]);
  aoa.push([`Standard: ${bbs.standard}`, `Grade: ${element.concreteGrade}`, `Cover: ${element.cover} mm`]);
  aoa.push([]);
  aoa.push(HEADERS);
  for (const r of rowValues(bbs)) aoa.push(r);
  for (const r of summaryRows(bbs)) aoa.push(r);

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws["!cols"] = HEADERS.map((h) => ({ wch: Math.max(8, h.length + 2) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "BBS");
  const out = XLSX.write(wb, { bookType: "xlsx", type: "array" }) as ArrayBuffer;
  downloadBlob(
    new Blob([out], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    `BBS_${safeFileName(element.name)}.xlsx`,
  );
}

export function exportReinforcementJson(
  element: Element,
  bars: ReinforcementBar[],
  bbs: BBSResult | undefined,
): void {
  const payload = {
    exportedAt: new Date().toISOString(),
    standard: bbs?.standard ?? "BS 8666:2020",
    element: {
      id: element.id,
      name: element.name,
      elementType: element.elementType,
      drawingNumber: element.drawingNumber,
      revision: element.revision,
      concreteGrade: element.concreteGrade,
      cover: element.cover,
      dimensions: element.dimensions,
      concreteVolume: element.concreteVolume,
      steelWeight: element.steelWeight,
      totalWeight: element.totalWeight,
    },
    reinforcement: bars,
    bbs: bbs
      ? { rows: bbs.rows, summary: bbs.summary, generatedAt: bbs.generatedAt }
      : null,
  };
  downloadText(
    JSON.stringify(payload, null, 2),
    `reinforcement_${safeFileName(element.name)}.json`,
    "application/json",
  );
}
