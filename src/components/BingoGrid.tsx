import { useState } from "react";
import { BingoPrediction } from "@/types/bingo";
import { cn } from "@/lib/utils";
import { Check } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface BingoGridProps {
  predictions: BingoPrediction[];
  onToggle?: (id: string) => void;
  editable?: boolean;
  compact?: boolean;
}

export function BingoGrid({ predictions, onToggle, editable = false, compact = false }: BingoGridProps) {
  const [selectedPrediction, setSelectedPrediction] = useState<BingoPrediction | null>(null);
  
  // Sort predictions by position
  const sortedPredictions = [...predictions].sort((a, b) => a.position - b.position);

  const handleCellClick = (prediction: BingoPrediction) => {
    if (editable) {
      onToggle?.(prediction.id);
    } else {
      setSelectedPrediction(prediction);
    }
  };
  
  return (
    <>
      <div className={cn(
        "grid grid-cols-5 gap-1 sm:gap-2",
        compact ? "w-full max-w-[280px]" : "w-full max-w-[900px]"
      )}>
        {sortedPredictions.map((prediction) => {
          return (
            <button
              key={prediction.id}
              onClick={() => handleCellClick(prediction)}
              className={cn(
                "aspect-square rounded-lg border transition-all duration-300 flex items-center justify-center p-1 sm:p-2 relative overflow-hidden",
                compact ? "text-[8px]" : "text-[10px] sm:text-sm",
                prediction.is_correct
                  ? "bg-success/20 border-success/50 text-success-foreground"
                  : "bg-card border-border hover:border-primary/50",
                editable && "cursor-pointer hover:scale-105",
                !editable && "cursor-pointer"
              )}
              title={prediction.text}
            >
              {prediction.score === 0.5 && (
                <span className="absolute right-0 top-0 bg-primary px-1 text-primary-foreground" aria-label="Half credit">½</span>
              )}
              {prediction.is_correct && (
                <div className="absolute inset-0 flex items-center justify-center bg-success/30">
                  <Check className={cn(compact ? "w-4 h-4" : "w-4 h-4 sm:w-6 sm:h-6", "text-success")} />
                </div>
              )}
              <span className={cn(
                "line-clamp-2 sm:line-clamp-4 text-center leading-tight",
                prediction.is_correct && "opacity-50"
              )}>
                {compact ? (prediction.text.slice(0, 20) || "—") : (prediction.text || "—")}
              </span>
            </button>
          );
        })}
      </div>

      <Dialog open={!!selectedPrediction} onOpenChange={() => setSelectedPrediction(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-lg">Prediction #{(selectedPrediction?.position ?? 0) + 1}</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <p className="text-foreground leading-relaxed">{selectedPrediction?.text || "Empty prediction"}</p>
            {selectedPrediction?.score === 0.5 && <p className="mt-4 font-medium">Half credit (0.5 points)</p>}
            {selectedPrediction?.is_correct && (
              <div className="mt-4 flex items-center gap-2 text-success">
                <Check className="w-5 h-5" />
                <span className="font-medium">Marked as correct!</span>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
