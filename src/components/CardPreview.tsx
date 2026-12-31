import { useEffect, useState } from "react";
import { boardImagePath } from "@/lib/board-share";
import type { BingoBoard } from "@/types/bingo";

export function CardPreview({ board, link }: { board: BingoBoard; link: string }) {
  const image = new URL(boardImagePath(board), window.location.origin).href;
  const [imageState, setImageState] = useState<"loading" | "ready" | "error">("loading");
  const [metadata, setMetadata] = useState("");
  const [issue, setIssue] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function check() {
      const response = await fetch(link, { signal: controller.signal, credentials: "omit", cache: "no-store" });
      if (!response.ok) throw new Error(`Share page returned HTTP ${response.status}.`);
      const page = new DOMParser().parseFromString(await response.text(), "text/html");
      const meta = (name: string) => page.querySelector<HTMLMetaElement>(`meta[name="${name}"],meta[property="${name}"]`)?.content;
      if (meta("twitter:card") !== "summary_large_image" || !meta("twitter:title")) {
        throw new Error("The share page is missing large-image card tags.");
      }
      if (meta("twitter:image") !== image || meta("og:image") !== image) {
        throw new Error("The share page points to a different image. Refresh the board and try again.");
      }
      setMetadata(meta("twitter:title")!);
    }
    check().catch(error => {
      if (!controller.signal.aborted) setIssue(error instanceof TypeError ? "Couldn’t reach the share page." : error.message);
    });
    return () => controller.abort();
  }, [link, image]);

  const problem = imageState === "error" ? "The board PNG failed to load at 1600 × 800." : issue;
  const ready = metadata && imageState === "ready";
  return (
    <div className="space-y-2">
      {imageState !== "error" && (
        <a href={image} target="_blank" rel="noopener noreferrer" className="block" title="Open full-size board image">
          <img src={image} alt={`${board.name}’s ${board.year} prediction board`}
            onError={() => setImageState("error")}
            onLoad={({ currentTarget: img }) => setImageState(img.naturalWidth === 1600 && img.naturalHeight === 800 ? "ready" : "error")}
            className="aspect-[2/1] w-full rounded-xl bg-secondary" />
        </a>
      )}
      <details className="text-sm text-muted-foreground">
        <summary className="cursor-pointer hover:text-foreground">
          <span role="status" className={problem ? "text-red-300" : ""}>
            {problem || (ready ? "Preview checks passed · 1600 × 800" : "Checking public preview…")}
          </span>
        </summary>
        <div className="mt-2 space-y-2 rounded-lg bg-secondary/60 p-3">
          {metadata && <p>Large image card · {metadata}</p>}
          <p>This checks the public link and image from your browser. X controls the final preview and may cache older cards.</p>
          <p>If X shows no preview, paste the copied link into a fresh draft. For a guaranteed attachment,{" "}
            <a className="underline text-primary" href={image} download={`bingo-${board.year}.png`}>download the PNG</a>
            {" "}and add it to the draft as a photo.</p>
        </div>
      </details>
    </div>
  );
}
