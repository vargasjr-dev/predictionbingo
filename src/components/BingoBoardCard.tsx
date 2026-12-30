import { useNavigate } from "react-router-dom";
import { BingoBoard } from "@/types/bingo";
import { getCorrectCount } from "@/lib/bingo-storage";
import { Card, CardContent } from "@/components/ui/card";
import { Trophy, User, FileText } from "lucide-react";
import { cn } from "@/lib/utils";

interface BingoBoardCardProps {
  board: BingoBoard;
  rank: number;
}

const medals = [
  { label: "Gold", color: "text-amber-400 bg-amber-400/10 ring-amber-400/50" },
  { label: "Silver", color: "text-slate-300 bg-slate-300/10 ring-slate-300/50" },
  { label: "Bronze", color: "text-orange-400 bg-orange-400/10 ring-orange-400/50" },
];

export function BingoBoardCard({ board, rank }: BingoBoardCardProps) {
  const navigate = useNavigate();
  const predictions = board.predictions || [];
  const correctCount = getCorrectCount(predictions);
  const medal = correctCount > 0 ? medals[rank - 1] : undefined;
  const filledCount = predictions.filter(p => p.text.trim().length > 0).length;
  
  return (
    <Card 
      onClick={() => navigate(`/board/${board.id}`)}
      className={cn(
        "cursor-pointer transition-all duration-300 hover:scale-[1.02] hover:shadow-lg border-border bg-card/50 backdrop-blur-sm",
        medal && ["ring-1", medal.color]
      )}
    >
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <User className="w-4 h-4 text-muted-foreground shrink-0" />
            <span className="font-semibold truncate">{board.name}</span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center gap-1 text-muted-foreground">
              <FileText className="w-4 h-4" />
              <span className="text-sm">{filledCount}/25</span>
            </div>
            <div className={cn(
              "flex items-center gap-1 rounded-full px-2 py-1",
              medal ? medal.color : "text-success bg-success/10"
            )}>
              {medal && <Trophy aria-label={medal.label + " trophy"} className="w-4 h-4" />}
              <span className="text-sm font-mono font-bold">{correctCount}</span>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
