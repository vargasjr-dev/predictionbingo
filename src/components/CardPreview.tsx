import { useState } from "react";
import { boardImagePath } from "@/lib/board-share";
import type { BingoBoard } from "@/types/bingo";

export function CardPreview({ board }: { board: BingoBoard }) {
  const [failed, setFailed] = useState(false);
  const image = boardImagePath(board);
  if (failed) return <p role="alert" className="text-sm text-red-300">Couldn’t load the board image.</p>;
  return (
    <a href={image} target="_blank" rel="noopener noreferrer" className="block" title="Open full-size board image">
      <img src={image} alt={`${board.name}’s ${board.year} prediction board`}
        onError={() => setFailed(true)} className="aspect-[2/1] w-full rounded-xl bg-secondary" />
    </a>
  );
}
