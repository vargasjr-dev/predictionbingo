import { useNavigate } from "react-router-dom";
import { BingoBoard } from "@/types/bingo";
import { getCorrectCount } from "@/lib/bingo-storage";
import { BingoGrid } from "./BingoGrid";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Trophy, Calendar, User } from "lucide-react";
import { cn } from "@/lib/utils";

interface BingoBoardCardProps {
  board: BingoBoard;
}

export function BingoBoardCard({ board }: BingoBoardCardProps) {
  const navigate = useNavigate();
  const predictions = board.predictions || [];
  const correctCount = getCorrectCount(predictions);
  const hasBingo = correctCount >= 5;
  const filledCount = predictions.filter(p => p.text.trim().length > 0).length;
  
  return (
    <Card 
      onClick={() => navigate(`/board/${board.id}`)}
      className={cn(
        "cursor-pointer transition-all duration-300 hover:scale-[1.02] hover:shadow-lg border-border bg-card/50 backdrop-blur-sm",
        hasBingo && "ring-2 ring-primary/50 glow-primary"
      )}
    >
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-lg">
            <User className="w-4 h-4 text-muted-foreground" />
            {board.name}
          </CardTitle>
          <div className="flex items-center gap-2">
            {hasBingo && (
              <div className="flex items-center gap-1 text-primary animate-glow-pulse rounded-full px-2 py-1 bg-primary/10">
                <Trophy className="w-4 h-4" />
                <span className="text-xs font-bold">BINGO!</span>
              </div>
            )}
            <div className="flex items-center gap-1 text-success bg-success/10 rounded-full px-2 py-1">
              <span className="text-sm font-mono font-bold">{correctCount}/25</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 text-muted-foreground text-xs">
          <Calendar className="w-3 h-3" />
          <span>{new Date(board.created_at).toLocaleDateString()}</span>
        </div>
        {filledCount < 25 && (
          <div className="text-xs text-muted-foreground">
            {filledCount}/25 predictions filled
          </div>
        )}
      </CardHeader>
      <CardContent className="flex justify-center pt-2">
        <BingoGrid predictions={predictions} compact />
      </CardContent>
    </Card>
  );
}
