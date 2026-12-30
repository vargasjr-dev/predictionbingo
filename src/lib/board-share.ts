import type { BingoBoard, BingoPrediction } from "../types/bingo.js";

export const getCorrectCount = (predictions: BingoPrediction[]) =>
  predictions.reduce((sum, p) => sum + (p.score ?? Number(p.is_correct)), 0);

export function twitterIntent(board: BingoBoard, url: string) {
  const count = Math.floor(getCorrectCount(board.predictions ?? []));
  const text = `Got ${count}/25 predictions right on my ${board.year} prediction bingo board! Check it out here:`;
  return "https://twitter.com/intent/tweet?" + new URLSearchParams({ text, url });
}

export function boardImagePath(id: string) {
  return `/api/boards?id=${encodeURIComponent(id)}&image=1`;
}
