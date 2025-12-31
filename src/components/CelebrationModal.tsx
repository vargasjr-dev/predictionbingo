import { useEffect } from "react";
import confetti from "canvas-confetti";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Share2, Twitter, Sparkles, PartyPopper } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface CelebrationModalProps {
  open: boolean;
  onClose: () => void;
  boardName: string;
  year: number;
  boardId: string;
}

export function CelebrationModal({ open, onClose, boardName, year, boardId }: CelebrationModalProps) {
  const { toast } = useToast();

  useEffect(() => {
    if (open) {
      // Fire confetti from multiple angles
      const duration = 3000;
      const end = Date.now() + duration;

      const colors = ["#fbbf24", "#f59e0b", "#d97706", "#8b5cf6", "#a855f7"];

      const frame = () => {
        confetti({
          particleCount: 3,
          angle: 60,
          spread: 55,
          origin: { x: 0, y: 0.7 },
          colors,
        });
        confetti({
          particleCount: 3,
          angle: 120,
          spread: 55,
          origin: { x: 1, y: 0.7 },
          colors,
        });

        if (Date.now() < end) {
          requestAnimationFrame(frame);
        }
      };

      frame();

      // Big burst in the center
      setTimeout(() => {
        confetti({
          particleCount: 100,
          spread: 70,
          origin: { y: 0.6 },
          colors,
        });
      }, 300);
    }
  }, [open]);

  const shareUrl = `${window.location.origin}/board/${boardId}`;
  const shareText = `I just filled out all 25 predictions for my ${year} Bingo Board! 🎉 Check out my predictions:`;

  const handleCopyLink = async () => {
    await navigator.clipboard.writeText(shareUrl);
    toast({
      title: "Link copied!",
      description: "Share it with your friends!",
    });
  };

  const handleTwitterShare = () => {
    const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`;
    window.open(twitterUrl, "_blank", "noopener,noreferrer");
  };

  return (
    <Dialog open={open} onOpenChange={() => onClose()}>
      <DialogContent className="max-w-md bg-card border-border text-center">
        <DialogHeader>
          <div className="flex justify-center mb-4">
            <div className="relative">
              <PartyPopper className="w-16 h-16 text-primary animate-bounce" />
              <Sparkles className="w-6 h-6 text-accent absolute -top-1 -right-1 animate-pulse" />
            </div>
          </div>
          <DialogTitle className="text-2xl font-bold text-center">
            🎉 Board Complete! 🎉
          </DialogTitle>
          <DialogDescription className="text-center text-base mt-2">
            Amazing, <span className="font-semibold text-foreground">{boardName}</span>! You've filled out all 25 predictions for {year}. Now share it and challenge your friends!
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 mt-6">
          <Button
            onClick={handleTwitterShare}
            className="w-full gap-2 bg-[#1DA1F2] hover:bg-[#1a8cd8] text-white"
          >
            <Twitter className="w-5 h-5" />
            Share on X (Twitter)
          </Button>
          
          <Button
            onClick={handleCopyLink}
            variant="outline"
            className="w-full gap-2"
          >
            <Share2 className="w-5 h-5" />
            Copy Link
          </Button>
        </div>

        <p className="text-xs text-muted-foreground mt-4">
          Let's see how many predictions come true! ✨
        </p>
      </DialogContent>
    </Dialog>
  );
}
