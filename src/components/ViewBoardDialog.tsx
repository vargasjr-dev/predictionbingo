import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BingoBoard } from "@/types/bingo";
import { verifyPassword, getCorrectCount } from "@/lib/bingo-storage";
import { useToast } from "@/hooks/use-toast";
import { Lock, Unlock } from "lucide-react";

interface ViewBoardDialogProps {
  board: BingoBoard | null;
  onClose: () => void;
  onUpdate: () => void;
}

export function ViewBoardDialog({ board, onClose }: ViewBoardDialogProps) {
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    if (board) {
      setPassword("");
    }
  }, [board]);

  if (!board) return null;

  const correctCount = getCorrectCount(board.predictions || []);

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
      <DialogContent className="max-w-md bg-card border-border">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between text-xl">
            <span>{board.name}'s {board.year} Predictions</span>
            <div className="flex items-center gap-1 text-success bg-success/10 rounded-full px-3 py-1">
              <span className="text-sm font-mono font-bold">{correctCount}/25</span>
            </div>
          </DialogTitle>
          <DialogDescription>
            Enter your password to view and edit your predictions.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-3 p-4 bg-secondary/50 rounded-lg">
          <Lock className="w-5 h-5 text-muted-foreground flex-shrink-0" />
          <Input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            className="bg-input border-border"
            onKeyDown={(e) => e.key === "Enter" && handleUnlock()}
            autoFocus
          />
          <Button 
            onClick={handleUnlock} 
            size="icon" 
            variant="secondary"
            disabled={isLoading || !password}
          >
            <Unlock className="w-4 h-4" />
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
