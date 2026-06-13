/**
 * Engine regression tests — run with Node 24's native TypeScript:
 *   node src/utils/engineering.test.ts
 *
 * Guards the two things most likely to regress:
 *  1. The calibrated "shop" rule reproduces the approved Baniyas M4-2 sheet
 *     (cut lengths and bar weight) exactly.
 *  2. BS8666 / ACI318 / shop are genuinely different standards (not aliases),
 *     and BS/ACI schedule to 25 mm while the shop rule keeps exact lengths.
 */
import { calcBar, getStandard } from "./engineering.ts";

let failures = 0;
function check(name: string, cond: boolean, detail = "") {
  if (cond) {
    console.log(`  ok   ${name}`);
  } else {
    failures += 1;
    console.error(`  FAIL ${name}${detail ? "  — " + detail : ""}`);
  }
}
const near = (a: number, b: number, tol = 0.05) => Math.abs(a - b) <= tol;

// M4-2 base/top bars are U-bars (shape 25): two legs A + base B, two 90° bends.
// On the supplier sheet cut = 2·A + B − 2·(25 mm shop deduction) = (B + 550) for A=300.
const ubar = (B: number, d = 16, std = "SHOP") =>
  calcBar({ diameter: d, quantity: 1, shapeCode: "25", dimensionA: 300, dimensionB: B }, std);

console.log("M4-2 reproduction under the shop rule:");
for (const [B, expected] of [[2546, 3096], [2510, 3060], [2437, 2987], [1643, 2193]] as const) {
  const r = ubar(B);
  check(`U-bar B=${B} → ${expected}mm`, r.cutLength === expected, `got ${r.cutLength}`);
}
// Item 8: both legs 1470, base 1520 → 2·1470 + 1520 − 50 = 4410.
{
  const r = calcBar({ diameter: 16, quantity: 10, shapeCode: "25", dimensionA: 1470, dimensionB: 1520 }, "SHOP");
  check("U-bar item-8 → 4410mm", r.cutLength === 4410, `got ${r.cutLength}`);
  // 10 bars × 4.410 m × 1.579 kg/m ≈ 69.6 kg (sheet shows 69.63).
  check("item-8 weight ≈ 69.6kg", near(r.totalWeight, 69.6, 0.3), `got ${r.totalWeight}`);
}
{
  // Row 1 weight: 2 × 3.096 m × 1.579 ≈ 9.78 kg.
  const r = calcBar({ diameter: 16, quantity: 2, shapeCode: "25", dimensionA: 300, dimensionB: 2546 }, "SHOP");
  check("row-1 weight ≈ 9.78kg", near(r.totalWeight, 9.78, 0.03), `got ${r.totalWeight}`);
}

console.log("\nStandards are distinct:");
const bs = ubar(2546, 16, "BS8666").cutLength;
const aci = ubar(2546, 16, "ACI318").cutLength;
const shop = ubar(2546, 16, "SHOP").cutLength;
check("BS8666 ≠ ACI318 ≠ SHOP", new Set([bs, aci, shop]).size === 3, `BS=${bs} ACI=${aci} SHOP=${shop}`);
check("BS8666 schedules to 25mm", bs % 25 === 0, `got ${bs}`);
check("ACI318 schedules to 25mm", aci % 25 === 0, `got ${aci}`);
check("shop keeps exact length (3096, not 25-rounded)", shop === 3096, `got ${shop}`);

console.log("\nLap practice differs (ring shape 60, Ø2050 mean, T16):");
const ring = (std: string) => calcBar({ diameter: 16, quantity: 1, shapeCode: "60", dimensionA: 2050 }, std).cutLength;
check("ACI lap (40d) < BS lap (50d)", ring("ACI318") < ring("BS8666"), `ACI=${ring("ACI318")} BS=${ring("BS8666")}`);

console.log("\nStandard resolution is tolerant:");
check("'ACI318' → ACI318", getStandard("ACI318").key === "ACI318");
check("'BS8666' → BS8666", getStandard("BS8666").key === "BS8666");
check("unknown → BS8666 default", getStandard("whatever").key === "BS8666");
check("empty → BS8666 default", getStandard(null).key === "BS8666");

console.log(`\n${failures === 0 ? "PASS — all checks green" : `FAIL — ${failures} check(s) failed`}`);
process.exit(failures === 0 ? 0 : 1);
