import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Trash2, Plus } from "lucide-react";
import { ConfidenceBadge } from "./confidence-badge";

export interface EditableEmbeddedItem {
  itemType: string;
  description: string;
  quantity: number;
  confidence: number;
}

interface EmbeddedItemsTableProps {
  items: EditableEmbeddedItem[];
  onChange: (items: EditableEmbeddedItem[]) => void;
}

const HEADER = ["Type", "Description", "Qty", "Conf."];

export function EmbeddedItemsTable({ items, onChange }: EmbeddedItemsTableProps) {
  function updateField<K extends keyof EditableEmbeddedItem>(idx: number, field: K, raw: string) {
    onChange(
      items.map((item, i) => {
        if (i !== idx) return item;
        if (field === "quantity" || field === "confidence") {
          const num = parseFloat(raw);
          return { ...item, [field]: isNaN(num) ? item[field] : num };
        }
        return { ...item, [field]: raw };
      })
    );
  }

  function removeItem(idx: number) {
    onChange(items.filter((_, i) => i !== idx));
  }

  function addItem() {
    onChange([...items, { itemType: "custom", description: "Embedded item", quantity: 1, confidence: 1.0 }]);
  }

  return (
    <div className="space-y-2 overflow-x-auto">
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground italic py-2">No embedded items detected.</p>
      ) : (
        <table className="w-full text-xs min-w-[500px]">
          <thead>
            <tr className="border-b">
              {HEADER.map((h) => (
                <th key={h} className="text-left font-medium text-muted-foreground pb-1.5 pr-2">
                  {h}
                </th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {items.map((item, idx) => (
              <tr key={idx} className="border-b last:border-0">
                <td className="py-1 pr-1">
                  <Input defaultValue={item.itemType} onBlur={(e) => updateField(idx, "itemType", e.target.value)} className="h-7 text-xs w-28" />
                </td>
                <td className="py-1 pr-1">
                  <Input defaultValue={item.description} onBlur={(e) => updateField(idx, "description", e.target.value)} className="h-7 text-xs w-40" />
                </td>
                <td className="py-1 pr-1">
                  <Input type="number" defaultValue={item.quantity} onBlur={(e) => updateField(idx, "quantity", e.target.value)} className="h-7 text-xs w-16" />
                </td>
                <td className="py-1 pr-1 whitespace-nowrap">
                  <ConfidenceBadge confidence={item.confidence} />
                </td>
                <td className="py-1">
                  <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground hover:text-destructive" onClick={() => removeItem(idx)}>
                    <Trash2 size={12} />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Button variant="outline" size="sm" onClick={addItem} className="h-7 text-xs gap-1">
        <Plus size={12} /> Add item
      </Button>
    </div>
  );
}
