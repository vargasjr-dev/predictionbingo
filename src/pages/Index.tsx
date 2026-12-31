import { useSeason } from "@/hooks/use-season";
import { useAccount } from "@/hooks/use-account";
import { useMyBoards } from "@/hooks/use-my-boards";
import { StartBoard } from "@/components/StartBoard";
import { currentSeason } from "@/lib/season.js";
import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import { YearTabs } from "@/components/YearTabs";
import { BingoBoardCard } from "@/components/BingoBoardCard";
import { CreateBoardDialog } from "@/components/CreateBoardDialog";
import { getBoardsByYear, getCorrectCount } from "@/lib/bingo-storage";
import { BingoBoard } from "@/types/bingo";
import { Sparkles, Grid3X3, Users, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";

const Index = () => {
  const { isOpen, label, data: dates, isError: datesError } = useSeason();
  const [selectedYear, setSelectedYear] = useState(currentSeason);
  const [boards, setBoards] = useState<BingoBoard[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const { data: account } = useAccount();
  const { data: mine } = useMyBoards();
  const ownBoard = mine?.find(board => board.year === selectedYear);
  const [loadFailed, setLoadFailed] = useState(false);

  const loadBoards = useCallback(async () => {
    setIsLoading(true);
    const loadedBoards = await getBoardsByYear(selectedYear);
    
    // Sort by score (correctCount) descending, then by filled count descending
    setLoadFailed(!loadedBoards);
    const sortedBoards = (loadedBoards ?? []).sort((a, b) => {
      const aScore = getCorrectCount(a.predictions || []);
      const bScore = getCorrectCount(b.predictions || []);
      const aFilled = (a.predictions || []).filter(p => p.text.trim().length > 0).length;
      const bFilled = (b.predictions || []).filter(p => p.text.trim().length > 0).length;
      
      if (bScore !== aScore) return bScore - aScore;
      return bFilled - aFilled;
    });
    
    setBoards(sortedBoards);
    setIsLoading(false);
  }, [selectedYear]);

  useEffect(() => {
    loadBoards();
  }, [loadBoards]);

  return (
    <div className="min-h-screen bg-gradient-hero">
      {/* Decorative elements */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-20 left-10 w-72 h-72 bg-primary/5 rounded-full blur-3xl animate-float" />
        <div className="absolute bottom-20 right-10 w-96 h-96 bg-accent/5 rounded-full blur-3xl animate-float" style={{ animationDelay: '-3s' }} />
      </div>

      <div className="relative container mx-auto px-4 pb-12 pt-20 lg:pt-12">
        {/* Header */}
        <header className="text-center mb-12 animate-fade-in">
          <div className="flex items-center justify-center gap-3 mb-4">
            <Grid3X3 className="w-10 h-10 text-primary" />
            <h1 className="text-4xl md:text-5xl font-bold text-gradient-gold">
              Prediction Bingo
            </h1>
            <Sparkles className="w-10 h-10 text-primary animate-pulse-slow" />
          </div>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto mb-4">
            Submit your predictions for the future. Track who got it right. See who achieves BINGO first!
          </p>
          <Link to="/rules">
            <Button variant="outline" size="sm" className="gap-2">
              <BookOpen className="w-4 h-4" />
              View Rules & Scoring
            </Button>
          </Link>
        </header>

        {/* Year Tabs */}
        <div className="mb-8 animate-fade-in" style={{ animationDelay: '0.1s' }}>
          <YearTabs selectedYear={selectedYear} onYearChange={setSelectedYear} />
        </div>

        {/* Stats & Actions */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-8 animate-fade-in" style={{ animationDelay: '0.2s' }}>
          <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-4 text-muted-foreground">
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5" />
              <span className="text-sm">
                {boards.length} {boards.length === 1 ? 'board' : 'boards'} submitted for {selectedYear}
              </span>
            </div>
            <span className="hidden sm:inline text-muted-foreground/50">•</span>
            <span className="text-sm text-muted-foreground/80">
              {dates ? label(selectedYear) : datesError ? "Lock date unavailable" : "Loading lock date…"}
            </span>
          </div>
          {isOpen(selectedYear) && (account ? ownBoard ?
            <Button asChild><Link to={`/board/${ownBoard.id}/edit`}>Edit my board</Link></Button>
            : <StartBoard year={selectedYear} /> : account === null &&
            <CreateBoardDialog year={selectedYear} onCreated={loadBoards} />)}
        </div>

        {/* Boards Grid */}
        {isLoading ? (
          <div className="text-center py-20">
            <div className="animate-pulse text-primary">Loading boards...</div>
          </div>
        ) : loadFailed ? (
          <p role="alert">Unable to load boards. Please try again later.</p>
        ) : boards.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {boards.map((board, index) => (
              <div key={board.id} style={{ animationDelay: `${0.3 + index * 0.1}s` }} className="animate-fade-in">
                <BingoBoardCard board={board} rank={index + 1} />
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-20 animate-fade-in" style={{ animationDelay: '0.3s' }}>
            <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-secondary mb-6">
              <Grid3X3 className="w-10 h-10 text-muted-foreground" />
            </div>
            <h3 className="text-xl font-semibold mb-2">No predictions yet for {selectedYear}</h3>
            <p className="text-muted-foreground mb-6">{isOpen(selectedYear) ? "Be the first to submit your bingo board!" : "Submissions are closed."}</p>
          </div>
        )}
      </div>

      {/* Footer */}
      <footer className="relative border-t border-border/50 py-6 mt-12">
        <div className="container mx-auto px-4 text-center text-sm text-muted-foreground space-y-2">
          <p>Create your predictions. Track the future. Achieve BINGO!</p>
          <p>&copy; 2026 VargasJR LLC. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
};

export default Index;
