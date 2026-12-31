import { createElement as h } from "react";
import { boardImagePath, boardSharePath, getCorrectCount, hasGrades } from "../src/lib/board-share.js";
import type { BingoBoard, BingoPrediction } from "../src/types/bingo.js";

function scoreLabel(board: BingoBoard) {
  return hasGrades(board) ? ` • ${getCorrectCount(board.predictions ?? [])}/25` : "";
}

function title(board: BingoBoard) {
  return `${board.name}’s ${board.year} Prediction Bingo${scoreLabel(board)}`;
}

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export function cardHtml(board: BingoBoard, origin: string) {
  const description = hasGrades(board) ? "See the predictions and how they scored." : "Explore the predictions and make your own board.";
  const heading = escapeHtml(title(board));
  const boardUrl = escapeHtml("/board/" + encodeURIComponent(board.id));
  const shareUrl = escapeHtml(origin + boardSharePath(board));
  const image = escapeHtml(origin + boardImagePath(board));
  return `<!doctype html><html lang="en"><head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${heading}</title>
    <meta property="og:type" content="website">
    <meta property="og:url" content="${shareUrl}">
    <meta property="og:title" content="${heading}">
    <meta property="og:description" content="${description}">
    <meta property="og:image" content="${image}">
    <meta property="og:image:type" content="image/png">
    <meta property="og:image:width" content="1600">
    <meta property="og:image:height" content="800">
    <meta property="og:image:alt" content="${heading}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${heading}">
    <meta name="twitter:description" content="${description}">
    <meta name="twitter:image" content="${image}">
    <meta name="twitter:image:alt" content="${heading}">
  </head><body>
    <a id="board" href="${boardUrl}">${heading}</a>
    <script>if (location.pathname.startsWith("/share/")) location.replace(document.getElementById("board").href)</script>
  </body></html>`;
}

function grade(cell: BingoPrediction) {
  if (cell.score === 1) return ["#16444a", "#54bca4", "✓"];
  if (cell.score === 0.5) return ["#f3cf48", "#ffe37b", "½"];
  if (cell.rationale) return ["#802535", "#ec6770", "×"];
  return ["#161831", "#42425c", ""];
}

function tile(cell: BingoPrediction) {
  const [backgroundColor, border, symbol] = grade(cell);
  // Use the space above and below short predictions without cropping longer ones.
  const text = Array.from(cell.text || "—").slice(0, 120).join("");
  const fontSize = text.length <= 28 ? 30 : text.length <= 46 ? 24 : 21;
  const icon = symbol === "✓"
    ? h("svg", { width: 26, height: 26, viewBox: "0 0 24 24" },
        h("path", { d: "M4 12l5 5L20 6", stroke: "white", strokeWidth: 2.5, fill: "none" }))
    : symbol && h("div", { style: { fontSize: 24 } }, symbol);
  return h("div", { key: cell.position, style: {
    display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center",
    boxSizing: "border-box", width: 304, height: 129, borderRadius: 14, backgroundColor,
    border: "2px solid " + border, color: cell.score === 0.5 ? "#382a06" : "white", padding: 8,
  } }, icon, h("div", {
    style: { fontSize, textAlign: "center", lineClamp: fontSize === 30 ? 2 : 3, wordBreak: "break-word" },
  }, text));
}

// A 2:1 layout keeps the whole grid within Twitter's large-image crop.
export async function cardPng(board: BingoBoard) {
  const { ImageResponse } = await import("@vercel/og");
  const predictions = board.predictions ?? [];
  const header = h("div", { style: {
    display: "flex", alignItems: "center", justifyContent: "space-between",
    boxSizing: "border-box", height: 72, padding: "0 10px 16px",
  } },
    h("div", { style: { fontSize: 34, maxWidth: 920, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } },
      `${board.name}’s ${board.year} predictions`),
    h("div", { style: { fontSize: 30, color: "#ffb52e" } }, `Prediction Bingo${scoreLabel(board)}`),
  );
  const card = h("div", { style: {
    display: "flex", flexDirection: "column", width: "100%", height: "100%", boxSizing: "border-box",
    padding: 24, color: "white", backgroundImage: "linear-gradient(130deg,#13152e,#371c42,#12142b)",
  } }, header, h("div", { style: { display: "flex", flexWrap: "wrap", gap: 8 } }, predictions.map(tile)));
  return Buffer.from(await new ImageResponse(card, { width: 1600, height: 800 }).arrayBuffer());
}
