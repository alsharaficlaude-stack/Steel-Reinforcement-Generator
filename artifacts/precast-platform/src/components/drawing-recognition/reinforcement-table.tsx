import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Trash2, Plus } from "lucide-react";
import { ConfidenceBadge } from "./confidence-badge";

export interface EditableBar {
  barMark: string;
  barType: string;
  shapeCode: string;
  diameter: number;
  quantity: number;
  spacing: number | null;
  dimensionA: number | null;
  location: string;
  grade: string;
  confidence: number;
}

interface ReinforcementTableProps {
  bars: EditableBar[];
  onChange: (bars: EditableBar[]) => void;
}

const HEADER = ["Bar Mark", "Type", "Shape", "Dia (mm)", "Qty", "Spacing (mm)", "Length A (mm)", "Location", "Grade", "Conf."];

export function ReinforcementTable({ bars, onChange }: ReinforcementTableProps) {
  function updateField<K extends keyof EditableBar>(idx: number, field: K, raw: string) {
    const next = bars.map((b, i) => {
      if (i !== idx) return b;
      const numFields: (keyof EditableBar)[] = ["diameter", "quantity", "spacing", "dimensionA", "confidence"];
      if (numFields.includes(field)) {
        const num = parseFloat(raw);
        return { ...b, [field]: isNaN(num) ? null : num };
      }
      return { ...b, [field]: raw };
    });
    onChange(next);
  }

  function removeBar(idx: number) {
    onChange(bars.filter((_, i) => i !== idx));
  }

  function addBar() {
    const mark = String.fromCharCode(65 + bars.length);
    onChange([
      ...bars,
      { barMark: mark, barType: "main", shapeCode: "00", diameter: 16, quantity: 4, spacing: null, dimensionA: null, location: "", grade: "B500B", confidence: 1.0 },
    ]);
  }

  return (
    <div className="space-y-2 overflow-x-auto">
      {bars.length === 0 ? (
        <p className="text-sm text-muted-foreground italic py-2">No reinforcement bars detected.</p>
      ) : (
        <table className="w-full text-xs min-w-[700px]">
          <thead>
            <tr className="border-b">
              {HEADER.map((h) => (
                <th key={h} className="text-left font-medium text-muted-foreground pb-1.5 pr-2 whitespace-nowrap">
                  {h}
                </th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {bars.map((bar, idx) => (
              <tr key={idx} className="border-b last:border-0">
                <td className="py-1 pr-1">
                  <Input defaultValue={bar.barMark} onBlur={(e) => updateField(idx, "barMark", e.target.value)} className="h-7 text-xs w-14" />
                </td>
                <td className="py-1 pr-1">
                  <Input defaultValue={bar.barType} onBlur={(e) => updateField(idx, "barType", e.target.value)} className="h-7 text-xs w-20" />
                </td>
                <td className="py-1 pr-1">
                  <Input defaultValue={bar.shapeCode} onBlur={(e) => updateField(idx, "shapeCode", e.target.value)} className="h-7 text-xs w-14" />
                </td>
                <td className="py-1 pr-1">
                  <Input type="number" defaultValue={bar.diameter} onBlur={(e) => updateField(idx, "diameter", e.target.value)} className="h-7 text-xs w-16" />
                </td>
                <td className="py-1 pr-1">
                  <Input type="number" defaultValue={bar.quantity} onBlur={(e) => updateField(idx, "quantity", e.target.value)} className="h-7 text-xs w-14" />
                </td>
                <td className="py-1 pr-1">
                  <Input type="number" defaultValue={bar.spacing ?? ""} onBlur={(e) => updateField(idx, "spacing", e.target.value)} className="h-7 text-xs w-20" placeholder="—" />
                </td>
                <td className="py-1 pr-1">
                  <Input type="number" defaultValue={bar.dimensionA ?? ""} onBlur={(e) => updateField(idx, "dimensionA", e.target.value)} className="h-7 text-xs w-20" placeholder="—" />
                </td>
                <td className="py-1 pr-1">
                  <Input defaultValue={bar.location} onBlur={(e) => updateField(idx, "location", e.target.value)} className="h-7 text-xs w-20" />
                </td>
                <td className="py-1 pr-1">
                  <Input defaultValue={bar.grade} onBlur={(e) => updateField(idx, "grade", e.target.value)} className="h-7 text-xs w-16" />
                </td>
                <td className="py-1 pr-1 whitespace-nowrap">
                  <ConfidenceBadge confidence={bar.confidence} />
                </td>
                <td className="py-1">
                  <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground hover:text-destructive" onClick={() => removeBar(idx)}>
                    <Trash2 size={12} />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Button variant="outline" size="sm" onClick={addBar} className="h-7 text-xs gap-1">
        <Plus size={12} /> Add bar
      </Button>
    </div>
  );
}
