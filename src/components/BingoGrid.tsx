import { BingoPrediction } from "@/types/bingo";
import { cn } from "@/lib/utils";
import { Check } from "lucide-react";

interface BingoGridProps {
  predictions: BingoPrediction[];
  onToggle?: (id: string) => void;
  editable?: boolean;
  compact?: boolean;
}

export function BingoGrid({ predictions, onToggle, editable = false, compact = false }: BingoGridProps) {
  // Sort predictions by position
  const sortedPredictions = [...predictions].sort((a, b) => a.position - b.position);
  
  return (
    <div className={cn(
      "grid grid-cols-5 gap-2",
      compact ? "w-full max-w-[280px]" : "w-full max-w-[900px]"
    )}>
      {sortedPredictions.map((prediction) => {
        return (
          <button
            key={prediction.id}
            onClick={() => editable && onToggle?.(prediction.id)}
            disabled={!editable}
            className={cn(
              "aspect-square rounded-lg border transition-all duration-300 flex items-center justify-center p-2 relative overflow-hidden",
              compact ? "text-[8px]" : "text-sm",
              prediction.is_correct
                ? "bg-success/20 border-success/50 text-success-foreground"
                : "bg-card border-border hover:border-primary/50",
              editable && "cursor-pointer hover:scale-105",
              !editable && "cursor-default"
            )}
            title={prediction.text}
          >
            {prediction.is_correct && (
              <div className="absolute inset-0 flex items-center justify-center bg-success/30">
                <Check className={cn(compact ? "w-4 h-4" : "w-6 h-6", "text-success")} />
              </div>
            )}
            <span className={cn(
              "line-clamp-4 text-center leading-tight",
              prediction.is_correct && "opacity-50"
            )}>
              {compact ? (prediction.text.slice(0, 20) || "—") : (prediction.text || "—")}
            </span>
          </button>
        );
      })}
    </div>
  );
}
