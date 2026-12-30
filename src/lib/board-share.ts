import type { BingoBoard, BingoPrediction } from "../types/bingo.js";

export const getCorrectCount = (predictions: BingoPrediction[]) =>
  predictions.reduce((sum, p) => sum + (p.score ?? Number(p.is_correct)), 0);

export function tweetText(board: BingoBoard) {
  const count = Math.floor(getCorrectCount(board.predictions ?? []));
  return `Got ${count}/25 predictions right on my ${board.year} prediction bingo board! Check it out here:`;
}

export function twitterIntent(board: BingoBoard, url: string) {
  return "https://twitter.com/intent/tweet?" + new URLSearchParams({ text: tweetText(board), url });
}

export function boardSharePath(id: string) {
  return `/share/${encodeURIComponent(id)}`;
}

export function boardImagePath(id: string) {
  return `/cards/${encodeURIComponent(id)}.png`;
}
