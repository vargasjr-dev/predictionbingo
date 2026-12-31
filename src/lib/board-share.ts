import type { BingoBoard, BingoPrediction } from "../types/bingo.js";

export const getCorrectCount = (predictions: BingoPrediction[]) =>
  predictions.reduce((sum, p) => sum + (p.score ?? Number(p.is_correct)), 0);

export function hasGrades(board: BingoBoard) {
  return board.predictions?.some(p => p.score || p.is_correct || p.rationale) ?? false;
}

export function tweetText(board: BingoBoard) {
  if (!hasGrades(board)) return `Here’s my ${board.year} prediction bingo board! What would you put on yours?`;
  const count = Math.floor(getCorrectCount(board.predictions ?? []));
  return `Got ${count}/25 predictions right on my ${board.year} prediction bingo board! Check it out here:`;
}

export function twitterIntent(board: BingoBoard, url: string) {
  return "https://twitter.com/intent/tweet?" + new URLSearchParams({ text: tweetText(board), url });
}

// Version both URLs when the rendered content changes. Board timestamps alone
// don't capture cell edits or grades. Old shared links still show the live board.
function cardVersion(board: BingoBoard) {
  const cells = board.predictions?.map(p => [p.position, p.text, p.score, !!p.rationale]);
  const layoutVersion = 2;
  const content = JSON.stringify([layoutVersion, board.name, board.year, cells]);
  let hash = 0;
  for (let i = 0; i < content.length; i++) hash = Math.imul(31, hash) + content.charCodeAt(i) | 0;
  return (hash >>> 0).toString(36);
}

export function boardSharePath(board: BingoBoard) {
  return `/share/${encodeURIComponent(board.id)}?v=${cardVersion(board)}`;
}

export function boardImagePath(board: BingoBoard) {
  return `/cards/${encodeURIComponent(board.id)}.png?v=${cardVersion(board)}`;
}
