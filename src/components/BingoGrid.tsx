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
  return (
    <div className={cn(
      "grid grid-cols-5 gap-1",
      compact ? "w-full max-w-[280px]" : "w-full max-w-[600px]"
    )}>
      {predictions.map((prediction, index) => {
        const isFreeSpace = index === 12;
        
        return (
          <button
            key={prediction.id}
            onClick={() => editable && onToggle?.(prediction.id)}
            disabled={!editable || isFreeSpace}
            className={cn(
              "aspect-square rounded-md border transition-all duration-300 flex items-center justify-center p-1 relative overflow-hidden",
              compact ? "text-[8px]" : "text-xs",
              prediction.isCorrect || isFreeSpace
                ? "bg-success/20 border-success/50 text-success-foreground"
                : "bg-card border-border hover:border-primary/50",
              editable && !isFreeSpace && "cursor-pointer hover:scale-105",
              !editable && "cursor-default"
            )}
            title={prediction.text}
          >
            {prediction.isCorrect && (
              <div className="absolute inset-0 flex items-center justify-center bg-success/30">
                <Check className={cn(compact ? "w-4 h-4" : "w-6 h-6", "text-success")} />
              </div>
            )}
            {isFreeSpace ? (
              <span className={cn("font-bold", compact ? "text-[10px]" : "text-sm", "text-primary")}>
                FREE
              </span>
            ) : (
              <span className={cn(
                "line-clamp-3 text-center",
                prediction.isCorrect && "opacity-50"
              )}>
                {compact ? prediction.text.slice(0, 20) : prediction.text}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
