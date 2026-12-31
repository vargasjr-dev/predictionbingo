import { useSeason } from "@/hooks/use-season";
import { useAccount } from "@/hooks/use-account";
import { useMyBoards } from "@/hooks/use-my-boards";
import { BoardInvitation } from "@/components/BoardInvitation";
import { ShareBoard } from "@/components/ShareBoard";

import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BingoBoard } from "@/types/bingo";
import { getBoardById, getSession, verifyPassword, getCorrectCount } from "@/lib/bingo-storage";
import { CreateBoardDialog } from "@/components/CreateBoardDialog";
import { useToast } from "@/hooks/use-toast";
import { Lock, Unlock, Eye, Edit, ArrowLeft, Grid3X3 } from "lucide-react";
import { BingoGrid } from "@/components/BingoGrid";

const BoardView = () => {
  const { isOpen } = useSeason();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const account = useAccount();
  const mine = useMyBoards();
  const owner = mine.data?.some(b => b.id === id);
  const { toast } = useToast();

  const [board, setBoard] = useState<BingoBoard | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [password, setPassword] = useState("");
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [showUnlockForm, setShowUnlockForm] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const loadBoard = async () => {
      if (!id) return;
      setIsLoading(true);
      const loadedBoard = await getBoardById(id);
      if (cancelled) return;
      setBoard(loadedBoard);
      setIsLoading(false);
    };
    loadBoard();
    return () => { cancelled = true; };
  }, [id]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-hero flex items-center justify-center">
        <div className="animate-pulse text-primary">Loading board...</div>
      </div>
    );
  }

  if (!board) {
    return (
      <div className="min-h-screen bg-gradient-hero flex flex-col items-center justify-center gap-4">
        <Grid3X3 className="w-16 h-16 text-muted-foreground" />
        <h1 className="text-2xl font-bold">Board not found</h1>
        <Button onClick={() => navigate("/")} variant="outline" className="gap-2">
          <ArrowLeft className="w-4 h-4" />
          Back to Home
        </Button>
      </div>
    );
  }

  const correctCount = getCorrectCount(board.predictions || []);
  const filledCount = (board.predictions || []).filter(p => p.text.trim()).length;

  const handleUnlock = async () => {
    setIsUnlocking(true);
    
    if (await verifyPassword(board, password)) {
      navigate(`/board/${board.id}/edit`);
    } else {
      toast({
        title: "Wrong password",
        description: "Please try again.",
        variant: "destructive",
      });
      setPassword("");
    }
    
    setIsUnlocking(false);
  };

  const handleBoardCreated = () => {
    // The CreateBoardDialog will navigate to the edit page
  };

  return (
    <div className="min-h-screen bg-gradient-hero">
      {/* Decorative elements */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-20 left-10 w-72 h-72 bg-primary/5 rounded-full blur-3xl animate-float" />
        <div className="absolute bottom-20 right-10 w-96 h-96 bg-accent/5 rounded-full blur-3xl animate-float" style={{ animationDelay: '-3s' }} />
      </div>

      <div className="relative container mx-auto px-4 pb-8 pt-4 sm:pt-6">
        {/* Back Button */}
        <Button 
          onClick={() => navigate("/")} 
          variant="ghost" 
          className="mb-6 gap-2 text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to All Boards
        </Button>

        {/* Header */}
        <header className="text-center mb-8 animate-fade-in">
          <div className="flex items-center justify-center gap-3 mb-4">
            <Eye className="w-8 h-8 text-primary" />
            <h1 className="text-3xl md:text-4xl font-bold text-gradient-gold">
              {board.name}'s {board.year} Predictions
            </h1>
          </div>
          <div className="flex items-center justify-center gap-4 text-sm">
            <div className="flex items-center gap-1 text-muted-foreground bg-secondary rounded-full px-3 py-1">
              <span className="font-mono">{filledCount}/25 filled</span>
            </div>
            <div className="flex items-center gap-1 text-success bg-success/10 rounded-full px-3 py-1">
              <span className="font-mono font-bold">{correctCount}/25 correct</span>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2 justify-center">
            {isOpen(board.year) && owner && (
              <Button onClick={() => navigate(`/board/${board.id}/edit`)}><Edit />Edit this board</Button>
            )}
            {owner && (!isOpen(board.year) || filledCount === 25) && <ShareBoard board={board} />}
          </div>
        </header>

        {/* Bingo Grid */}
        <div className="flex justify-center mb-8 animate-fade-in" style={{ animationDelay: '0.1s' }}>
          <BingoGrid predictions={board.predictions || []} editable={false} />
        </div>

        {/* Action Buttons */}
        <div className="max-w-xl mx-auto space-y-4 animate-fade-in" style={{ animationDelay: '0.2s' }}>
          {/* Unlock/Edit Section */}
          {owner && isOpen(board.year) ? null : !isOpen(board.year) || !board.editable ? (
            <p className="text-center text-muted-foreground">
              {isOpen(board.year) && account.data === null
                ? "Is this your board? Log in to edit your predictions."
                : "This board is read-only."}
            </p>
          ) : showUnlockForm ? (
            <div className="flex items-center gap-3 p-4 bg-card border border-border rounded-lg">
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
                disabled={isUnlocking || !password}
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
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Button 
                onClick={() => setShowUnlockForm(true)} 
                variant="outline"
                className="gap-2 w-full sm:w-auto"
              >
                <Edit className="w-4 h-4" />
                Edit this board
              </Button>
              
              {account.data === null && <CreateBoardDialog year={board.year} onCreated={handleBoardCreated} />}
            </div>
          )}
        </div>
      </div>

      {account.isSuccess && account.data === null && !getSession(board.id) && !showUnlockForm &&
        <BoardInvitation key={board.id} />}

      {/* Footer */}
      <footer className="relative border-t border-border/50 py-6 mt-12">
        <div className="container mx-auto px-4 text-center text-sm text-muted-foreground space-y-2">
          <p>Create your predictions. Track the future. Achieve BINGO!</p>
        </div>
      </footer>
    </div>
  );
};

export default BoardView;
