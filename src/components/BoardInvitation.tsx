import { useSeason } from "@/hooks/use-season";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { LoginForm } from "@/components/LoginForm";
import { currentSeason } from "@/lib/season";

export function BoardInvitation() {
  const { isOpen } = useSeason();
  const [visible, setVisible] = useState(false);
  const navigate = useNavigate();
  const season = currentSeason();
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), 30_000);
    return () => window.clearTimeout(timer);
  }, []);

  if (!visible) return null;
  return (
    <aside aria-label="Create your board" className="fixed bottom-4 right-4 z-40 w-[calc(100%-2rem)] max-w-xs rounded-2xl border border-primary/40 bg-card p-5 shadow-2xl">
      <Button variant="ghost" size="icon" aria-label="Dismiss invitation" className="absolute right-1 top-1"
        onClick={() => setVisible(false)}><X /></Button>
      <h2 className="pr-6 text-lg font-bold">What’s your prediction?</h2>
      <p className="my-3 text-sm text-muted-foreground">
        {isOpen(season) ? `Fill out your own ${season} board and compare scores with friends.`
          : "Sign up now to make your own board when submissions reopen December 26."}
      </p>
      <Dialog>
        <DialogTrigger asChild><Button className="w-full">Sign up for your board</Button></DialogTrigger>
        <DialogContent aria-describedby={undefined} className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-sm overflow-auto rounded-xl">
          <DialogTitle className="sr-only">Prediction Bingo account</DialogTitle>
          <LoginForm initialRegister onSuccess={() => navigate("/profile")} />
        </DialogContent>
      </Dialog>
    </aside>
  );
}
