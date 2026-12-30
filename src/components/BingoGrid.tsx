import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { BingoPrediction } from "@/types/bingo";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface BingoGridProps {
  predictions: BingoPrediction[];
  onToggle?: (id: string) => void;
  editable?: boolean;
  compact?: boolean;
}

const grades = {
  1: { label: "Correct", symbol: "✓", color: "border-emerald-400/60 bg-emerald-500/25 text-emerald-50", accent: "text-emerald-300" },
  0.5: { label: "Half credit", symbol: "½", color: "border-yellow-300 bg-yellow-300/90 text-yellow-950", accent: "text-yellow-200" },
  0: { label: "Incorrect", symbol: "×", color: "border-red-400/70 bg-red-600/50 text-red-50", accent: "text-red-300" },
};

function gradeFor(cell: BingoPrediction) {
  // Before rationales, untouched cells and incorrect grades both stored zero.
  return cell.score || cell.rationale ? grades[cell.score] : null;
}

export function BingoGrid({ predictions, onToggle, editable = false, compact = false }: BingoGridProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = predictions.find(p => p.id === selectedId);
  const selectedGrade = selected && gradeFor(selected);
  const sortedPredictions = [...predictions].sort((a, b) => a.position - b.position);

  return (
    <>
      <div className={cn(
        "grid grid-cols-5 gap-1 sm:gap-2",
        compact ? "w-full max-w-[280px]" : "w-full max-w-[900px]"
      )}>
        {sortedPredictions.map((prediction) => {
          const grade = gradeFor(prediction);
          return (
            <button
              type="button"
              key={prediction.id}
              onClick={() => editable ? onToggle?.(prediction.id) : setSelectedId(prediction.id)}
              aria-label={`Prediction ${prediction.position + 1}, ${grade?.label ?? "Ungraded"}, ${prediction.text || "Empty"}`}
              className={cn(
                "aspect-square min-w-0 rounded-lg border transition-colors flex flex-col items-center justify-center gap-0.5 sm:gap-1 p-1 sm:p-2 overflow-hidden hover:border-foreground/70 focus-visible:ring-2 focus-visible:ring-primary",
                compact ? "text-[8px]" : "text-[10px] sm:text-sm",
                grade?.color ?? "bg-card border-border",
                editable && "hover:scale-105"
              )}
              title={prediction.text}
            >
              {grade && (
                <span aria-hidden="true" className="font-bold text-sm sm:text-lg !leading-none">
                  {grade.symbol}
                </span>
              )}
              <span className={cn(
                "max-w-full [overflow-wrap:anywhere] text-center leading-tight sm:line-clamp-4",
                compact ? "line-clamp-2" : "line-clamp-3"
              )}>
                {prediction.text || "—"}
              </span>
            </button>
          );
        })}
      </div>

      <Dialog open={!!selected} onOpenChange={open => { if (!open) setSelectedId(null); }}>
        {selected && (
          <DialogContent className="w-[calc(100%-2rem)] max-w-md max-h-[85dvh] overflow-y-auto rounded-xl [overflow-wrap:anywhere]">
            <DialogHeader className="text-left space-y-3">
              <DialogTitle className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
                Prediction #{selected.position + 1}
              </DialogTitle>
              <DialogDescription className="text-lg font-semibold text-foreground whitespace-pre-wrap">
                {selected.text || "Empty prediction"}
              </DialogDescription>
            </DialogHeader>
            {selected.notes?.trim() && (
              <details key={selected.id} className="min-w-0 border-t pt-3">
                <summary className="cursor-pointer font-medium text-primary">Notes</summary>
                <div className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">
                  {selected.notes.split(/(https?:\/\/[^\s]+)/gi).map((part, index) =>
                    index % 2 === 1 ? (
                      <a key={index} href={part} target="_blank" rel="noopener noreferrer"
                        className="text-primary underline underline-offset-2">{part}</a>
                    ) : part
                  )}
                </div>
              </details>
            )}
            {selectedGrade && (
              <section className="min-w-0 border-t pt-4 space-y-3">
                <div className={cn("flex items-center gap-2 font-semibold", selectedGrade.accent)}>
                  <span aria-hidden="true">{selectedGrade.symbol}</span>
                  {selectedGrade.label} · {selected.score} {selected.score === 1 ? "point" : "points"}
                </div>
                <h3 className="text-sm font-semibold">Rationale</h3>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">
                  {selected.rationale || "No rationale was recorded for this earlier grade."}
                </p>
                {selected.sourceUrl && /^https?:\/\//i.test(selected.sourceUrl) && (
                  <a href={selected.sourceUrl} target="_blank" rel="noopener noreferrer"
                    className="inline-flex max-w-full items-center gap-1.5 text-sm font-medium text-primary underline underline-offset-4">
                    View source <ExternalLink className="size-3.5" aria-hidden="true" />
                  </a>
                )}
              </section>
            )}
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
