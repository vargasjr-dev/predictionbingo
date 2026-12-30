import { useState } from "react";
import { Check, Link, Share2, Twitter } from "lucide-react";
import { BingoGrid } from "@/components/BingoGrid";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { boardImagePath, boardSharePath, tweetText, twitterIntent } from "@/lib/board-share";
import type { BingoBoard } from "@/types/bingo";

export function ShareBoard({ board }: { board: BingoBoard }) {
  const [copy, setCopy] = useState<"idle" | "copied" | "manual">("idle");
  const [failed, setFailed] = useState(false);
  const link = new URL(boardSharePath(board.id), window.location.origin).href;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setCopy("copied");
    } catch {
      setCopy("manual");
    }
  }

  return (
    <Dialog onOpenChange={() => { setCopy("idle"); setFailed(false); }}>
      <DialogTrigger asChild><Button variant="outline"><Share2 />Share</Button></DialogTrigger>
      <DialogContent aria-describedby={undefined} className="max-h-[94dvh] w-[calc(100%-2rem)] max-w-xl overflow-auto rounded-2xl">
        <DialogTitle>Share</DialogTitle>
        <div className="min-w-0 space-y-3">
          <p className="text-base leading-snug">
            {tweetText(board)}{" "}
            <span className="text-sky-300 [overflow-wrap:anywhere]">{link}</span>
          </p>
          {failed ? (
            <fieldset disabled role="img" aria-label={`${board.name}’s ${board.year} prediction board`}
              className="pointer-events-none flex justify-center rounded-xl bg-gradient-hero p-3">
              <BingoGrid predictions={board.predictions ?? []} compact />
            </fieldset>
          ) : (
            <img src={boardImagePath(board.id)} onError={() => setFailed(true)}
              alt={`${board.name}’s ${board.year} prediction board`} className="aspect-[2/1] w-full rounded-xl bg-secondary" />
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Button asChild>
            <a href={twitterIntent(board, link)} target="_blank" rel="noopener noreferrer"><Twitter />Twitter</a>
          </Button>
          <Button variant="outline" onClick={copyLink} aria-live="polite">
            {copy === "copied" ? <><Check />Copied!</> : <><Link />Copy link</>}
          </Button>
        </div>
        {copy === "manual" && <input readOnly autoFocus aria-label="Board link" value={link}
          className="w-full rounded-lg bg-secondary p-2 text-sm" onFocus={e => e.target.select()} />}
      </DialogContent>
    </Dialog>
  );
}
