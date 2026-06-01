import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Trash2, Plus } from "lucide-react";
import { ConfidenceBadge } from "./confidence-badge";

interface DimensionEditorProps {
  dimensions: Record<string, number>;
  dimensionConfidence: Record<string, number> | null;
  onChange: (dims: Record<string, number>) => void;
}

export function DimensionEditor({ dimensions, dimensionConfidence, onChange }: DimensionEditorProps) {
  const entries = Object.entries(dimensions);

  function updateKey(oldKey: string, newKey: string) {
    const next = { ...dimensions };
    const val = next[oldKey];
    delete next[oldKey];
    next[newKey] = val;
    onChange(next);
  }

  function updateValue(key: string, raw: string) {
    const num = parseFloat(raw);
    if (!isNaN(num)) {
      onChange({ ...dimensions, [key]: num });
    }
  }

  function removeKey(key: string) {
    const next = { ...dimensions };
    delete next[key];
    onChange(next);
  }

  function addRow() {
    const newKey = `dim${entries.length + 1}`;
    onChange({ ...dimensions, [newKey]: 0 });
  }

  return (
    <div className="space-y-2">
      {entries.length === 0 && (
        <p className="text-sm text-muted-foreground italic py-2">No dimensions extracted — add them manually below.</p>
      )}
      {entries.map(([key, value]) => {
        const conf = dimensionConfidence?.[key];
        return (
          <div key={key} className="grid grid-cols-[1fr_1fr_auto_auto] items-center gap-2">
            <Input
              defaultValue={key}
              onBlur={(e) => e.target.value !== key && updateKey(key, e.target.value.trim())}
              className="h-8 text-sm font-medium"
              placeholder="dimension name"
            />
            <div className="flex items-center gap-1">
              <Input
                type="number"
                defaultValue={value}
                onBlur={(e) => updateValue(key, e.target.value)}
                className="h-8 text-sm"
                placeholder="mm"
              />
              <span className="text-xs text-muted-foreground shrink-0">mm</span>
            </div>
            {conf !== undefined ? (
              <ConfidenceBadge confidence={conf} />
            ) : (
              <span className="w-10" />
            )}
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground hover:text-destructive"
              onClick={() => removeKey(key)}
            >
              <Trash2 size={13} />
            </Button>
          </div>
        );
      })}
      <Button variant="outline" size="sm" onClick={addRow} className="h-7 text-xs gap-1 mt-1">
        <Plus size={12} /> Add dimension
      </Button>
    </div>
  );
}
