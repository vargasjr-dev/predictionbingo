import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BingoBoard } from "@/types/bingo";
import { verifyPassword, getCorrectCount } from "@/lib/bingo-storage";
import { useToast } from "@/hooks/use-toast";
import { Lock, Unlock, Eye, Edit } from "lucide-react";
import { BingoGrid } from "@/components/BingoGrid";

interface ViewBoardDialogProps {
  board: BingoBoard | null;
  onClose: () => void;
  onUpdate: () => void;
}

export function ViewBoardDialog({ board, onClose }: ViewBoardDialogProps) {
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showUnlockForm, setShowUnlockForm] = useState(false);
  const { toast } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    if (board) {
      setPassword("");
      setShowUnlockForm(false);
    }
  }, [board]);

  if (!board) return null;

  const correctCount = getCorrectCount(board.predictions || []);
  const filledCount = (board.predictions || []).filter(p => p.text.trim()).length;

  const handleUnlock = () => {
    setIsLoading(true);
    
    if (verifyPassword(board, password)) {
      onClose();
      navigate(`/board/${board.id}/edit`, { state: { password } });
    } else {
      toast({
        title: "Wrong password",
        description: "Please try again.",
        variant: "destructive",
      });
      setPassword("");
    }
    
    setIsLoading(false);
  };

  return (
    <Dialog open={!!board} onOpenChange={() => onClose()}>
      <DialogContent className="max-w-5xl w-[95vw] bg-card border-border max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between text-xl">
            <div className="flex items-center gap-2">
              <Eye className="w-5 h-5 text-primary" />
              <span>{board.name}'s {board.year} Predictions</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 text-muted-foreground bg-secondary rounded-full px-3 py-1">
                <span className="text-sm font-mono">{filledCount}/25 filled</span>
              </div>
              <div className="flex items-center gap-1 text-success bg-success/10 rounded-full px-3 py-1">
                <span className="text-sm font-mono font-bold">{correctCount}/25 correct</span>
              </div>
            </div>
          </DialogTitle>
          <DialogDescription>
            View predictions for this board. Enter password to edit.
          </DialogDescription>
        </DialogHeader>

        {/* Bingo Grid - Read Only View */}
        <div className="flex justify-center py-4">
          <BingoGrid predictions={board.predictions || []} editable={false} />
        </div>

        {/* Unlock Section */}
        {showUnlockForm ? (
          <div className="flex items-center gap-3 p-4 bg-secondary/50 rounded-lg">
            <Lock className="w-5 h-5 text-muted-foreground flex-shrink-0" />
            <Input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password to edit"
              className="bg-input border-border"
              onKeyDown={(e) => e.key === "Enter" && handleUnlock()}
              autoFocus
            />
            <Button 
              onClick={handleUnlock} 
              size="sm" 
              disabled={isLoading || !password}
            >
              <Unlock className="w-4 h-4 mr-2" />
              Unlock
            </Button>
            <Button 
              onClick={() => setShowUnlockForm(false)} 
              size="sm" 
              variant="ghost"
            >
              Cancel
            </Button>
          </div>
        ) : (
          <div className="flex justify-center">
            <Button 
              onClick={() => setShowUnlockForm(true)} 
              variant="outline"
              className="gap-2"
            >
              <Edit className="w-4 h-4" />
              Edit this board
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
