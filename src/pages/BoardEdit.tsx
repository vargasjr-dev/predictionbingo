import { ShareBoard } from "@/components/ShareBoard";
import { useSeason } from "@/hooks/use-season";
import { useMyBoards } from "@/hooks/use-my-boards";
import { useAccount } from "@/hooks/use-account";

import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getBoardById, updatePrediction, verifyPassword, getSession, updateBoardDetails } from "@/lib/bingo-storage";
import { BingoBoard, BingoPrediction } from "@/types/bingo";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Grid3X3, Sparkles, Lock, Settings, ChevronDown, ChevronUp, Loader2, NotebookPen } from "lucide-react";
import { cn } from "@/lib/utils";
import { CelebrationModal } from "@/components/CelebrationModal";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

const BoardEdit = () => {
  const { isOpen, isPending: loadingDates, isError: datesError } = useSeason();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const account = useAccount();
  const mine = useMyBoards();
  const owner = mine.data?.some(b => b.id === id);

  const { toast } = useToast();
  
  const [board, setBoard] = useState<BingoBoard | null>(null);
  const [predictions, setPredictions] = useState<BingoPrediction[]>([]);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [savingCells, setSavingCells] = useState<Set<number>>(new Set());
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState(false);
  
  // Settings state
  const [showSettings, setShowSettings] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  
  // Celebration state
  const [showCelebration, setShowCelebration] = useState(false);
  // Inline edits update predictions before saving. Count only confirmed cells until first completion.
  const savedCells = useRef<Set<string> | null>(null);
  
  const isMobile = useIsMobile();
  const [dialogEditIndex, setDialogEditIndex] = useState<number | null>(null);
  const [dialogEditText, setDialogEditText] = useState("");
  const [dialogNotes, setDialogNotes] = useState("");
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setShowCelebration(false);
    setIsAuthenticated(false);
    const loadBoard = async () => {
      if (!id) return;
      
      const loadedBoard = await getBoardById(id);
      if (cancelled) return;
      setBoard(loadedBoard);
      if (loadedBoard) {
        const cells = loadedBoard.predictions ?? [];
        setPredictions(cells);
        const filled = new Set(cells.filter(p => p.text.trim()).map(p => p.id));
        savedCells.current = filled.size === 25 ? null : filled;
        
        // Initialize settings with current values
        setNewName(loadedBoard.name);
        const session = getSession(id);
        setNewEmail(session?.email || "");
        setIsAuthenticated(!!session);
      }
      setIsLoading(false);
    };

    loadBoard();
    return () => { cancelled = true; savedCells.current = null; };
  }, [id]);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const session = board && await verifyPassword(board, password);
    setPassword("");
    if (session) {
      setNewEmail(session.email || "");
      setIsAuthenticated(true);
      setPasswordError(false);
    } else {
      setPasswordError(true);
    }
  };

  const handlePredictionChange = (index: number, text: string) => {
    setPredictions(prev => 
      prev.map((p, i) => i === index ? { ...p, text } : p)
    );
  };

  const savePrediction = async (index: number, text: string, rawNotes?: string | null) => {
    const prediction = predictions[index];
    if (!prediction || savingCells.has(index)) return;
    const notes = text.trim() ? rawNotes?.trim() || null : null;
    setSavingCells(prev => new Set(prev).add(index));
    setEditingIndex(null);

    const filled = savedCells.current;
    const success = await updatePrediction(id, prediction.id, text, notes);
    setSavingCells(prev => {
      const next = new Set(prev);
      next.delete(index);
      return next;
    });

    if (!success) {
      toast({
        title: "Error",
        description: "Save failed. Copy your changes and check your sign-in or board access.",
        variant: "destructive",
      });
      return;
    }

    setPredictions(prev => prev.map((p, i) => i === index ? { ...p, text, notes } : p));
    if (filled && filled === savedCells.current) {
      if (text.trim()) filled.add(prediction.id);
      else filled.delete(prediction.id);
      if (filled.size === 25) {
        savedCells.current = null;
        setShowCelebration(true);
      }
    }
    return true;
  };

  const handleCellBlur = (index: number) => {
    const { text, notes } = predictions[index];
    void savePrediction(index, text, notes);
  };

  const handleDialogEditOpen = (index: number) => {
    setDialogEditIndex(index);
    setDialogEditText(predictions[index].text);
    setDialogNotes(predictions[index].notes ?? "");
  };

  const handleDialogEditSave = async () => {
    if (dialogEditIndex === null) return;
    if (await savePrediction(dialogEditIndex, dialogEditText, dialogNotes)) {
      setDialogEditIndex(null);
    }
  };

  const handleCellClick = (index: number) => {
    if (savingCells.has(index)) return;
    if (isMobile) {
      handleDialogEditOpen(index);
    } else {
      setEditingIndex(index);
    }
  };

  const handleSaveSettings = async () => {
    if (!board) return;
    
    // Validate password change
    if (newPassword && newPassword !== confirmNewPassword) {
      toast({
        title: "Password mismatch",
        description: "New passwords don't match.",
        variant: "destructive",
      });
      return;
    }

    if (newPassword && newPassword.length < 8) {
      toast({
        title: "Password too short",
        description: "Password must be at least 8 characters.",
        variant: "destructive",
      });
      return;
    }

    if (!newName.trim()) {
      toast({
        title: "Name required",
        description: "Please enter a name.",
        variant: "destructive",
      });
      return;
    }

    setIsSavingSettings(true);

    const updates: { name?: string; email?: string; newPassword?: string } = {};
    
    if (newName.trim() !== board.name) {
      updates.name = newName.trim();
    }
    if (newEmail.trim() !== (getSession(board.id)?.email || "")) {
      updates.email = newEmail.trim();
    }
    if (newPassword) {
      updates.newPassword = newPassword;
    }

    // Only call API if there are changes
    if (Object.keys(updates).length === 0) {
      toast({
        title: "No changes",
        description: "No changes to save.",
      });
      setIsSavingSettings(false);
      return;
    }

    const success = await updateBoardDetails(board.id, updates);
    
    setIsSavingSettings(false);

    if (success) {
      // Update local board state
      setBoard(prev => prev ? {
        ...prev,
        name: updates.name || prev.name,
      } : null);

      // Clear password fields
      setNewPassword("");
      setConfirmNewPassword("");
      
      toast({
        title: "Settings saved!",
        description: newPassword ? "Your details and password have been updated." : "Your details have been updated.",
      });
    } else {
      toast({
        title: "Error",
        description: "Failed to save settings. Please try again.",
        variant: "destructive",
      });
    }
  };

  const filledCount = predictions.filter(p => p.text.trim().length > 0).length;

  if (isLoading || account.isPending || (account.data && mine.isPending)) {
    return (
      <div className="min-h-screen bg-gradient-hero flex items-center justify-center">
        <div className="animate-pulse text-primary">Loading...</div>
      </div>
    );
  }

  if (!board) {
    return (
      <div className="min-h-screen bg-gradient-hero flex flex-col items-center justify-center gap-4">
        <h1 className="text-2xl font-bold">Board not found</h1>
        <Button onClick={() => navigate("/")} variant="outline">
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Home
        </Button>
      </div>
    );
  }

  if (loadingDates) return <p className="p-12">Loading lock date…</p>;
  if (datesError) return <p role="alert" className="p-12">Couldn’t load the lock date. Refresh to try again.</p>;
  if ((!owner && !board.editable) || !isOpen(board.year)) {
    return <div className="p-12 text-center">This board is read-only. <Button onClick={() => navigate(`/board/${board.id}`)}>View board</Button></div>;
  }

  if (!owner && !isAuthenticated) {
    return (
      <div className="min-h-screen bg-gradient-hero flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-card border border-border rounded-xl p-8 animate-fade-in">
          <div className="text-center mb-6">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/10 mb-4">
              <Lock className="w-8 h-8 text-primary" />
            </div>
            <h2 className="text-xl font-bold mb-2">Enter Password</h2>
            <p className="text-sm text-muted-foreground">
              Enter the password for <span className="font-semibold text-foreground">{board.name}'s</span> board
            </p>
          </div>
          
          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            <Input
              type="password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setPasswordError(false);
              }}
              placeholder="Enter password"
              className={cn(
                "bg-input border-border",
                passwordError && "border-destructive"
              )}
            />
            {passwordError && (
              <p className="text-sm text-destructive">Incorrect password</p>
            )}
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => navigate("/")}
              >
                Cancel
              </Button>
              <Button type="submit" className="flex-1">
                Unlock
              </Button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <>
    <CelebrationModal
      open={showCelebration}
      onClose={() => setShowCelebration(false)}
      boardName={board.name}
      year={board.year}
      boardId={board.id}
    />
    <div className="min-h-screen bg-gradient-hero">
      {/* Decorative elements */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-20 left-10 w-72 h-72 bg-primary/5 rounded-full blur-3xl animate-float" />
        <div className="absolute bottom-20 right-10 w-96 h-96 bg-accent/5 rounded-full blur-3xl animate-float" style={{ animationDelay: '-3s' }} />
      </div>

      <div className="relative container mx-auto px-4 pb-8 pt-20">
        {/* Header */}
        <header className="flex items-center justify-between mb-8 animate-fade-in">
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => navigate("/")}
              className="hover:bg-secondary"
            >
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div>
              <div className="flex items-center gap-2">
                <Grid3X3 className="w-6 h-6 text-primary" />
                <h1 className="text-2xl font-bold">{board.name}'s {board.year} Predictions</h1>
                <Sparkles className="w-5 h-5 text-primary animate-pulse-slow" />
              </div>
              <p className="text-sm text-muted-foreground mt-1">
                Click any cell to edit your prediction
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-2 sm:gap-4">
            {owner && filledCount === 25 && savingCells.size === 0 && (
              <ShareBoard board={{ ...board, predictions }} />
            )}
            {isAuthenticated && <Button
              variant="outline"
              size="sm"
              onClick={() => setShowSettings(!showSettings)}
              className="gap-2"
            >
              <Settings className="w-4 h-4" />
              <span className="hidden sm:inline">Settings</span>
              {showSettings ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </Button>}
            <span className={cn(
              "text-sm font-mono",
              filledCount === 25 ? "text-success" : "text-muted-foreground"
            )}>
              {filledCount}/25 filled
            </span>
          </div>
        </header>

        {/* Settings Panel */}
        {isAuthenticated && showSettings && (
          <div className="mb-8 animate-fade-in bg-card border border-border rounded-xl p-6 max-w-2xl mx-auto">
            <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <Settings className="w-5 h-5 text-primary" />
              Board Settings
            </h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="name">Name</Label>
                <Input
                  id="name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Your name"
                  className="bg-input border-border"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email (optional)</Label>
                <Input
                  id="email"
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="your@email.com"
                  className="bg-input border-border"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="newPassword">New Password (leave blank to keep current)</Label>
                <Input
                  id="newPassword"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password"
                  className="bg-input border-border"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirmPassword">Confirm New Password</Label>
                <Input
                  id="confirmPassword"
                  type="password"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Confirm new password"
                  className="bg-input border-border"
                />
              </div>
            </div>
            <div className="mt-4 flex justify-end">
              <Button
                onClick={handleSaveSettings}
                disabled={isSavingSettings}
                size="sm"
              >
                {isSavingSettings ? "Saving..." : "Save Settings"}
              </Button>
            </div>
          </div>
        )}

        {/* Bingo Grid */}
        <div className="flex justify-center animate-fade-in" style={{ animationDelay: '0.1s' }}>
          <div className="grid grid-cols-5 gap-1 sm:gap-2 w-full max-w-[800px]">
            {predictions.map((prediction, index) => (
              <div
                key={prediction.id}
                className={cn(
                  "group aspect-square rounded-lg border-2 transition-all duration-200 p-1 sm:p-2 flex items-center justify-center relative",
                  editingIndex === index
                    ? "border-primary bg-primary/10 ring-2 ring-primary/20"
                    : prediction.text.trim()
                      ? "border-success/50 bg-success/5 hover:border-primary/50"
                      : "border-border bg-card hover:border-primary/30 hover:bg-card/80",
                  "cursor-pointer"
                )}
                onClick={() => handleCellClick(index)}
              >
                {!isMobile && editingIndex !== index && !savingCells.has(index) && (
                  <button
                    type="button"
                    aria-label={`Edit notes for prediction ${index + 1}`}
                    title="Edit prediction and notes"
                    className={cn("absolute top-0 right-0 rounded-md p-2 text-primary hover:bg-secondary",
                      !prediction.notes && "opacity-0 group-hover:opacity-100 focus:opacity-100")}
                    onClick={event => {
                      event.stopPropagation();
                      handleDialogEditOpen(index);
                    }}
                  >
                    <NotebookPen className="size-4" />
                  </button>
                )}
                {savingCells.has(index) && (
                  <div className="absolute top-1 right-1">
                    <Loader2 className="w-3 h-3 animate-spin text-primary" />
                  </div>
                )}
                {editingIndex === index && !isMobile ? (
                  <textarea
                    autoFocus
                    value={prediction.text}
                    onChange={(e) => handlePredictionChange(index, e.target.value)}
                    onBlur={() => handleCellBlur(index)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleCellBlur(index);
                      }
                      if (e.key === "Escape") {
                        handleCellBlur(index);
                      }
                    }}
                    className="w-full h-full bg-transparent border-none outline-none resize-none text-center text-sm p-1"
                    placeholder="Enter prediction..."
                  />
                ) : (
                  <span className={cn(
                    "text-center break-words",
                    isMobile ? "text-[8px] line-clamp-2" : "text-sm line-clamp-4",
                    !prediction.text.trim() && "text-muted-foreground/50 italic"
                  )}>
                    {isMobile 
                      ? (prediction.text.trim() ? prediction.text.slice(0, 20) : `#${index + 1}`)
                      : (prediction.text.trim() || `#${index + 1}`)
                    }
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Prediction editor */}
        <Dialog open={dialogEditIndex !== null} onOpenChange={(open) => !open && setDialogEditIndex(null)}>
          <DialogContent className="max-w-md max-h-[85dvh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-lg">Prediction #{(dialogEditIndex ?? 0) + 1}</DialogTitle>
            </DialogHeader>
            <div className="py-4 space-y-4">
              <Textarea
                autoFocus
                aria-label="Prediction"
                maxLength={5000}
                value={dialogEditText}
                onChange={(e) => setDialogEditText(e.target.value)}
                placeholder="Enter your prediction..."
                className="min-h-[120px] resize-none"
              />
              <div className="space-y-2">
                <Label htmlFor="prediction-notes">Notes (optional, public)</Label>
                <Textarea
                  id="prediction-notes"
                  disabled={!dialogEditText.trim()}
                  value={dialogNotes}
                  maxLength={5000}
                  onChange={event => setDialogNotes(event.target.value)}
                  placeholder="Add context, baseline figures or source links…"
                  className="min-h-[120px]"
                />
              </div>
              {!dialogEditText.trim() && dialogNotes.trim() && (
                <p className="text-sm text-muted-foreground">Clearing the prediction also removes its notes.</p>
              )}
              <div className="flex gap-2 justify-end">
                <Button variant="outline" onClick={() => setDialogEditIndex(null)}>
                  Cancel
                </Button>
                <Button onClick={handleDialogEditSave}
                  disabled={savingCells.has(dialogEditIndex ?? -1)}>
                  Save
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Instructions */}
        <div className="mt-8 text-center animate-fade-in" style={{ animationDelay: '0.2s' }}>
          {isMobile ? (
            <p className="text-sm text-muted-foreground">Tap a cell to edit its prediction and public notes.</p>
          ) : (
            <p className="text-sm text-muted-foreground">
              Press <kbd className="px-1.5 py-0.5 bg-secondary rounded text-xs font-mono">Enter</kbd> to finish editing a cell,
              or <kbd className="px-1.5 py-0.5 bg-secondary rounded text-xs font-mono">Shift + Enter</kbd> for new line.
              Use the notebook icon to edit public notes.
            </p>
          )}
        </div>
      </div>
    </div>
    </>
  );
};

export default BoardEdit;
