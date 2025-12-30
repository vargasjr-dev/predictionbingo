import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BingoGrid } from "./BingoGrid";
import { BingoBoard, BingoPrediction } from "@/types/bingo";
import { verifyPassword, getCorrectCount, togglePredictionCorrect } from "@/lib/bingo-storage";
import { useToast } from "@/hooks/use-toast";
import { Lock, Unlock, Trophy, Pencil } from "lucide-react";
import { cn } from "@/lib/utils";

interface ViewBoardDialogProps {
  board: BingoBoard | null;
  onClose: () => void;
  onUpdate: () => void;
}

export function ViewBoardDialog({ board, onClose, onUpdate }: ViewBoardDialogProps) {
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [password, setPassword] = useState("");
  const [predictions, setPredictions] = useState<BingoPrediction[]>([]);
  const { toast } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    if (board) {
      setPredictions(board.predictions || []);
      setIsUnlocked(false);
      setPassword("");
    }
  }, [board]);

  if (!board) return null;

  const correctCount = getCorrectCount(predictions);
  const hasBingo = correctCount >= 5;

  const handleUnlock = () => {
    if (verifyPassword(board, password)) {
      setIsUnlocked(true);
      toast({
        title: "Unlocked!",
        description: "You can now mark predictions as correct.",
      });
    } else {
      toast({
        title: "Wrong password",
        description: "Please try again.",
        variant: "destructive",
      });
    }
    setPassword("");
  };

  const handleToggle = async (id: string) => {
    const prediction = predictions.find(p => p.id === id);
    if (!prediction) return;

    const newValue = !prediction.is_correct;
    
    // Optimistically update UI
    setPredictions(prev => 
      prev.map(p => p.id === id ? { ...p, is_correct: newValue } : p)
    );

    const success = await togglePredictionCorrect(id, newValue);
    
    if (success) {
      onUpdate();
    } else {
      // Revert on failure
      setPredictions(prev => 
        prev.map(p => p.id === id ? { ...p, is_correct: !newValue } : p)
      );
      toast({
        title: "Error",
        description: "Failed to update prediction.",
        variant: "destructive",
      });
    }
  };

  const handleEditBoard = () => {
    onClose();
    navigate(`/board/${board.id}/edit`, { state: { password } });
  };

  return (
    <Dialog open={!!board} onOpenChange={() => onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto bg-card border-border">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between text-xl">
            <div className="flex items-center gap-2">
              <span>{board.name}'s {board.year} Predictions</span>
              {hasBingo && (
                <div className="flex items-center gap-1 text-primary animate-glow-pulse rounded-full px-2 py-1 bg-primary/10">
                  <Trophy className="w-4 h-4" />
                  <span className="text-xs font-bold">BINGO!</span>
                </div>
              )}
            </div>
            <div className="flex items-center gap-1 text-success bg-success/10 rounded-full px-3 py-1">
              <span className="text-sm font-mono font-bold">{correctCount}/25</span>
            </div>
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-6">
          {!isUnlocked ? (
            <div className="flex items-center gap-2 p-4 bg-secondary/50 rounded-lg">
              <Lock className="w-4 h-4 text-muted-foreground" />
              <Label className="text-sm text-muted-foreground">
                Enter password to edit:
              </Label>
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="max-w-[200px] bg-input border-border"
                onKeyDown={(e) => e.key === "Enter" && handleUnlock()}
              />
              <Button onClick={handleUnlock} size="sm" variant="secondary">
                <Unlock className="w-4 h-4" />
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-4 p-4 bg-success/10 rounded-lg">
              <div className="flex items-center gap-2 text-success">
                <Unlock className="w-4 h-4" />
                <span className="text-sm font-medium">Editing mode - Click predictions to mark them correct</span>
              </div>
              <Button 
                onClick={handleEditBoard}
                variant="outline"
                className="gap-2"
              >
                <Pencil className="w-4 h-4" />
                Edit Predictions
              </Button>
            </div>
          )}

          <div className="flex justify-center">
            <BingoGrid 
              predictions={predictions} 
              editable={isUnlocked}
              onToggle={handleToggle}
            />
          </div>

          <div className="grid grid-cols-1 gap-2 max-h-[200px] overflow-y-auto p-4 bg-secondary/30 rounded-lg">
            {predictions.map((prediction, index) => (
              <div 
                key={prediction.id}
                className={cn(
                  "flex items-center gap-2 text-sm",
                  prediction.is_correct ? 'text-success' : 'text-foreground'
                )}
              >
                <span className="font-mono text-muted-foreground w-6">{index + 1}.</span>
                <span className={prediction.is_correct ? 'line-through opacity-70' : ''}>
                  {prediction.text || '(empty)'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
