import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BingoGrid } from "./BingoGrid";
import { BingoBoard, BingoPrediction } from "@/types/bingo";
import { verifyPassword, updateBoard, getCorrectCount } from "@/lib/bingo-storage";
import { useToast } from "@/hooks/use-toast";
import { Lock, Unlock, Trophy, Save } from "lucide-react";

interface ViewBoardDialogProps {
  board: BingoBoard | null;
  onClose: () => void;
  onUpdate: () => void;
}

export function ViewBoardDialog({ board, onClose, onUpdate }: ViewBoardDialogProps) {
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [password, setPassword] = useState("");
  const [predictions, setPredictions] = useState<BingoPrediction[]>([]);
  const [hasChanges, setHasChanges] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (board) {
      setPredictions([...board.predictions]);
      setIsUnlocked(false);
      setPassword("");
      setHasChanges(false);
    }
  }, [board]);

  if (!board) return null;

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

  const handleToggle = (id: string) => {
    setPredictions(prev => 
      prev.map(p => p.id === id ? { ...p, isCorrect: !p.isCorrect } : p)
    );
    setHasChanges(true);
  };

  const handleSave = () => {
    updateBoard(board.id, predictions);
    setHasChanges(false);
    onUpdate();
    toast({
      title: "Saved!",
      description: "Your predictions have been updated.",
    });
  };

  const correctCount = predictions.filter(p => p.isCorrect).length;
  const hasBingo = correctCount >= 5;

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
            <div className="flex items-center justify-between p-4 bg-success/10 rounded-lg">
              <div className="flex items-center gap-2 text-success">
                <Unlock className="w-4 h-4" />
                <span className="text-sm font-medium">Editing mode - Click predictions to mark them correct</span>
              </div>
              {hasChanges && (
                <Button onClick={handleSave} size="sm" className="gap-2 bg-success text-success-foreground hover:bg-success/90">
                  <Save className="w-4 h-4" />
                  Save Changes
                </Button>
              )}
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
                className={`flex items-center gap-2 text-sm ${prediction.isCorrect ? 'text-success' : 'text-foreground'}`}
              >
                <span className="font-mono text-muted-foreground w-6">{index + 1}.</span>
                <span className={prediction.isCorrect ? 'line-through opacity-70' : ''}>
                  {index === 12 ? '(FREE SPACE)' : prediction.text}
                </span>
              </div>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
