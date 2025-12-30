import { BingoBoard } from "@/types/bingo";
import { getCorrectCount } from "@/lib/bingo-storage";
import { BingoGrid } from "./BingoGrid";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Trophy, Calendar } from "lucide-react";

interface BingoBoardCardProps {
  board: BingoBoard;
  onClick: () => void;
}

export function BingoBoardCard({ board, onClick }: BingoBoardCardProps) {
  const correctCount = getCorrectCount(board);
  const hasBingo = correctCount >= 5;
  
  return (
    <Card 
      onClick={onClick}
      className="cursor-pointer transition-all duration-300 hover:scale-[1.02] hover:glow-primary bg-gradient-card border-border/50 animate-fade-in"
    >
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg font-semibold text-foreground">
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
          <span>{new Date(board.createdAt).toLocaleDateString()}</span>
        </div>
      </CardHeader>
      <CardContent className="flex justify-center pt-2">
        <BingoGrid predictions={board.predictions} compact />
      </CardContent>
    </Card>
  );
}
