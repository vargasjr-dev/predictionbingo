import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Plus, Sparkles } from "lucide-react";
import { createBoard } from "@/lib/bingo-storage";
import { BingoBoardFormData } from "@/types/bingo";
import { useToast } from "@/hooks/use-toast";

interface CreateBoardDialogProps {
  year: number;
  onCreated: () => void;
}

export function CreateBoardDialog({ year, onCreated }: CreateBoardDialogProps) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [predictionsText, setPredictionsText] = useState("");
  const { toast } = useToast();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    const predictions = predictionsText
      .split("\n")
      .map(p => p.trim())
      .filter(p => p.length > 0);
    
    if (predictions.length !== 25) {
      toast({
        title: "Invalid predictions",
        description: `You need exactly 25 predictions. You have ${predictions.length}.`,
        variant: "destructive",
      });
      return;
    }

    if (name.trim().length === 0) {
      toast({
        title: "Name required",
        description: "Please enter your name.",
        variant: "destructive",
      });
      return;
    }

    if (password.length < 4) {
      toast({
        title: "Password too short",
        description: "Password must be at least 4 characters.",
        variant: "destructive",
      });
      return;
    }

    const formData: BingoBoardFormData = {
      name: name.trim(),
      password,
      predictions,
    };

    createBoard(formData, year);
    
    toast({
      title: "Board created!",
      description: "Your prediction bingo board has been saved.",
    });

    setName("");
    setPassword("");
    setPredictionsText("");
    setOpen(false);
    onCreated();
  };

  const predictionCount = predictionsText
    .split("\n")
    .map(p => p.trim())
    .filter(p => p.length > 0).length;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="gap-2 bg-primary text-primary-foreground hover:bg-primary/90 glow-primary">
          <Plus className="w-4 h-4" />
          Create Board
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto bg-card border-border">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <Sparkles className="w-5 h-5 text-primary" />
            Create Your {year} Prediction Board
          </DialogTitle>
        </DialogHeader>
        
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="name">Your Name</Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter your name"
                className="bg-input border-border"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password (to edit later)</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 4 characters"
                className="bg-input border-border"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="predictions">25 Predictions (one per line)</Label>
              <span className={`text-sm font-mono ${predictionCount === 25 ? 'text-success' : 'text-muted-foreground'}`}>
                {predictionCount}/25
              </span>
            </div>
            <Textarea
              id="predictions"
              value={predictionsText}
              onChange={(e) => setPredictionsText(e.target.value)}
              placeholder={`Enter your 25 predictions for ${year}, one per line...\n\nExample:\nAI achieves AGI\nBitcoin hits $200k\nFirst Mars colony established\n...`}
              rows={15}
              className="bg-input border-border font-mono text-sm resize-none"
            />
            <p className="text-xs text-muted-foreground">
              The 13th prediction (middle of the board) will be replaced with a FREE space.
            </p>
          </div>

          <Button 
            type="submit" 
            className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
            disabled={predictionCount !== 25}
          >
            Create Bingo Board
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
