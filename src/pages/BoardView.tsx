import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BingoBoard } from "@/types/bingo";
import { getBoardById, verifyPassword, getCorrectCount } from "@/lib/bingo-storage";
import { CreateBoardDialog } from "@/components/CreateBoardDialog";
import { useToast } from "@/hooks/use-toast";
import { Lock, Unlock, Eye, Edit, ArrowLeft, Plus, Grid3X3, Sparkles } from "lucide-react";
import { BingoGrid } from "@/components/BingoGrid";

const BoardView = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [board, setBoard] = useState<BingoBoard | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [password, setPassword] = useState("");
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [showUnlockForm, setShowUnlockForm] = useState(false);

  useEffect(() => {
    const loadBoard = async () => {
      if (!id) return;
      setIsLoading(true);
      const loadedBoard = await getBoardById(id);
      setBoard(loadedBoard);
      setIsLoading(false);
    };
    loadBoard();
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

  const handleUnlock = () => {
    setIsUnlocking(true);
    
    if (verifyPassword(board, password)) {
      navigate(`/board/${board.id}/edit`, { state: { password } });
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

  // Generate OG image URL using a template service or fallback to default
  const ogTitle = encodeURIComponent(`${board.name}'s ${board.year} Predictions`);
  const ogDescription = encodeURIComponent(`${filledCount}/25 predictions filled • ${correctCount} correct • Prediction Bingo`);
  
  // Use a dynamic OG image service that doesn't require auth
  const ogImageUrl = `https://og.tailgraph.com/og?fontFamily=Inter&title=${ogTitle}&titleTailwind=text-amber-400+font-bold+text-5xl&text=${ogDescription}&textTailwind=text-gray-300+text-xl+mt-4&logoTailwind=h-8&bgTailwind=bg-gradient-to-br+from-slate-900+to-purple-950&footer=predictionbingo.demo.vellum.ai&footerTailwind=text-gray-500`;
  const pageUrl = `${window.location.origin}/board/${board.id}`;

  return (
    <div className="min-h-screen bg-gradient-hero">
      <Helmet>
        <title>{board.name}'s {board.year} Predictions - Prediction Bingo</title>
        <meta name="description" content={`Check out ${board.name}'s ${board.year} prediction bingo board with ${filledCount} predictions and ${correctCount} correct!`} />
        <meta property="og:title" content={`${board.name}'s ${board.year} Predictions`} />
        <meta property="og:description" content={`${filledCount}/25 predictions filled • ${correctCount} correct`} />
        <meta property="og:image" content={ogImageUrl} />
        <meta property="og:url" content={pageUrl} />
        <meta property="og:type" content="website" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={`${board.name}'s ${board.year} Predictions`} />
        <meta name="twitter:description" content={`${filledCount}/25 predictions filled • ${correctCount} correct`} />
        <meta name="twitter:image" content={ogImageUrl} />
      </Helmet>

      {/* Decorative elements */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-20 left-10 w-72 h-72 bg-primary/5 rounded-full blur-3xl animate-float" />
        <div className="absolute bottom-20 right-10 w-96 h-96 bg-accent/5 rounded-full blur-3xl animate-float" style={{ animationDelay: '-3s' }} />
      </div>

      <div className="relative container mx-auto px-4 py-8">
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
        </header>

        {/* Bingo Grid */}
        <div className="flex justify-center mb-8 animate-fade-in" style={{ animationDelay: '0.1s' }}>
          <BingoGrid predictions={board.predictions || []} editable={false} />
        </div>

        {/* Action Buttons */}
        <div className="max-w-xl mx-auto space-y-4 animate-fade-in" style={{ animationDelay: '0.2s' }}>
          {/* Unlock/Edit Section */}
          {showUnlockForm ? (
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
              
              <CreateBoardDialog year={board.year} onCreated={handleBoardCreated} />
            </div>
          )}
        </div>
      </div>

      {/* Footer */}
      <footer className="relative border-t border-border/50 py-6 mt-12">
        <div className="container mx-auto px-4 text-center text-sm text-muted-foreground space-y-2">
          <p>Create your predictions. Track the future. Achieve BINGO!</p>
          <p>
            Verification powered by{" "}
            <a 
              href="https://vellum.ai" 
              target="_blank" 
              rel="noopener noreferrer"
              className="text-primary hover:underline"
            >
              Vellum
            </a>
          </p>
        </div>
      </footer>
    </div>
  );
};

export default BoardView;
