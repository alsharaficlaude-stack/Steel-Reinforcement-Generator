import { CheckCircle, AlertTriangle, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

interface ConfidenceBadgeProps {
  confidence: number;
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function ConfidenceBadge({ confidence, size = "sm", className }: ConfidenceBadgeProps) {
  const pct = Math.round(confidence * 100);

  const isGreen = confidence >= 0.85;
  const isYellow = confidence >= 0.60 && confidence < 0.85;
  const isRed = confidence < 0.60;

  const Icon = isGreen ? CheckCircle : isYellow ? AlertTriangle : AlertCircle;

  const sizeClasses = {
    sm: "text-xs px-1.5 py-0.5 gap-1",
    md: "text-sm px-2 py-1 gap-1",
    lg: "text-base px-3 py-1.5 gap-1.5",
  };

  const iconSize = { sm: 11, md: 13, lg: 16 };

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full font-medium border",
        sizeClasses[size],
        isGreen && "bg-green-50 text-green-700 border-green-200",
        isYellow && "bg-yellow-50 text-yellow-700 border-yellow-200",
        isRed && "bg-red-50 text-red-700 border-red-200",
        className
      )}
      title={`Confidence: ${pct}%`}
    >
      <Icon size={iconSize[size]} />
      {pct}%
    </span>
  );
}
