import { useEffect, useRef, useState } from "react";
import { Copy, Download, Share2 } from "lucide-react";
import { toBlob } from "html-to-image";
import { toast } from "sonner";
import { BingoGrid } from "@/components/BingoGrid";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { getCorrectCount } from "@/lib/bingo-storage";
import type { BingoBoard } from "@/types/bingo";

export function ShareBoard({ board }: { board: BingoBoard }) {
  const capture = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [picture, setPicture] = useState<{ file: File; url: string }>();
  const [failed, setFailed] = useState(false);
  const link = new URL(`/board/${board.id}`, window.location.origin).href;
  const score = getCorrectCount(board.predictions ?? []);
  const text = `${board.year} Prediction Bingo • ${score}/25`;
  const tweet = "https://twitter.com/intent/tweet?" + new URLSearchParams({ text, url: link });

  useEffect(() => {
    if (!open || !capture.current) return;
    let cancelled = false;
    let url: string;
    setFailed(false);
    setPicture(undefined);
    toBlob(capture.current, { pixelRatio: 2, skipFonts: true }).then(blob => {
      if (cancelled) return;
      if (!blob) throw new Error();
      url = URL.createObjectURL(blob);
      const file = new File([blob], `prediction-bingo-${board.year}.png`, { type: "image/png" });
      setPicture({ file, url });
    }).catch(() => { if (!cancelled) setFailed(true); });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [open, board]);

  const share = picture && { files: [picture.file], text: `${text}\n${link}` };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="outline"><Share2 />Share on Twitter</Button></DialogTrigger>
      {open && <div aria-hidden="true" className="pointer-events-none fixed top-0 -left-[1200px]">
        <div ref={capture} className="w-[964px] bg-gradient-hero p-8 text-center" style={{ fontFamily: "sans-serif" }}>
          <div className="text-xl font-bold uppercase tracking-widest text-primary">{text}</div>
          <div className="my-5 truncate text-4xl font-bold">{board.name}’s predictions</div>
          <div className="[&_button]:p-2 [&_button]:text-lg [&_button_span:last-child]:line-clamp-5 [&_button_span[aria-hidden]]:text-xl">
            <BingoGrid predictions={board.predictions ?? []} />
          </div>
        </div>
      </div>}
      <DialogContent className="max-h-[94dvh] w-[calc(100%-2rem)] overflow-auto rounded-2xl">
        <DialogTitle>Share on Twitter</DialogTitle>
        <DialogDescription>
          {failed ? "Couldn’t create the screenshot. You can still share the board link."
            : "Copy or save the screenshot, then attach it to your tweet. The board link is included."}
        </DialogDescription>
        {picture ? <>
          <img src={picture.url} alt={text} className="mx-auto max-h-[48dvh] rounded-lg" />
          {share && navigator.canShare?.(share) &&
            <Button onClick={() => navigator.share(share).catch(error => {
              if (error.name !== "AbortError") toast.error("Try saving the screenshot instead.");
            })}><Share2 />Share image and link…</Button>}
          <div className="flex flex-wrap gap-2">
            {navigator.clipboard?.write && typeof ClipboardItem !== "undefined" &&
              <Button variant="outline" onClick={async () => {
                try {
                  await navigator.clipboard.write([new ClipboardItem({ "image/png": picture.file })]);
                  toast.success("Screenshot copied. Paste it into your tweet.");
                } catch {
                  toast.error("Couldn’t copy. Save the image instead.");
                }
              }}><Copy />Copy image</Button>}
            <Button asChild variant="outline"><a href={picture.url} download={picture.file.name}><Download />Save PNG</a></Button>
          </div>
        </> : !failed && <p role="status">Preparing screenshot…</p>}
        <Button asChild><a href={tweet} target="_blank" rel="noopener noreferrer">Open Twitter with link</a></Button>
      </DialogContent>
    </Dialog>
  );
}
