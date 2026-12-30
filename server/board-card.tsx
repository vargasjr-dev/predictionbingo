import { ImageResponse } from "@vercel/og";
import { boardImagePath, getCorrectCount } from "../src/lib/board-share.js";
import type { BingoBoard, BingoPrediction } from "../src/types/bingo.js";

function title(board: BingoBoard) {
  return `${board.name}’s ${board.year} Prediction Bingo • ${getCorrectCount(board.predictions ?? [])}/25`;
}

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export function cardHtml(board: BingoBoard, origin: string) {
  const heading = escapeHtml(title(board));
  const boardUrl = escapeHtml(origin + "/board/" + board.id);
  const image = escapeHtml(origin + boardImagePath(board.id));
  return `<!doctype html><html lang="en"><head>
    <meta charset="utf-8">
    <title>${heading}</title>
    <meta property="og:type" content="website">
    <meta property="og:url" content="${boardUrl}">
    <meta property="og:title" content="${heading}">
    <meta property="og:description" content="See all 25 predictions and how they scored.">
    <meta property="og:image" content="${image}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${heading}">
    <meta name="twitter:image" content="${image}">
    <meta name="twitter:image:alt" content="${heading}">
  </head><body><a href="${boardUrl}">${heading}</a></body></html>`;
}

function grade(cell: BingoPrediction) {
  if (cell.score === 1) return ["#16444a", "#54bca4", "✓"];
  if (cell.score === 0.5) return ["#f3cf48", "#ffe37b", "½"];
  if (cell.rationale) return ["#802535", "#ec6770", "×"];
  return ["#161831", "#42425c", ""];
}

// A 2:1 layout keeps the whole grid within Twitter's large-image crop.
export async function cardPng(board: BingoBoard) {
  const predictions = board.predictions ?? [];
  const card = (
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%",
      boxSizing: "border-box", padding: 24, color: "white", backgroundImage: "linear-gradient(130deg,#13152e,#371c42,#12142b)" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", boxSizing: "border-box", height: 72, padding: "0 10px 16px" }}>
        <div style={{ fontSize: 34, maxWidth: 920, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {board.name}’s {board.year} predictions
        </div>
        <div style={{ fontSize: 30, color: "#ffb52e" }}>Prediction Bingo • {getCorrectCount(predictions)}/25</div>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {predictions.map(cell => {
          const [backgroundColor, border, symbol] = grade(cell);
          return (
            <div key={cell.position} style={{ display: "flex", flexDirection: "column", justifyContent: "center",
              alignItems: "center", boxSizing: "border-box", width: 304, height: 129, borderRadius: 14, backgroundColor,
              border: "2px solid " + border, color: cell.score === 0.5 ? "#382a06" : "white", padding: 8 }}>
              {symbol === "✓" ? (
                <svg width="26" height="26" viewBox="0 0 24 24">
                  <path d="M4 12l5 5L20 6" stroke="white" strokeWidth="2.5" fill="none" />
                </svg>
              ) : symbol && <div style={{ fontSize: 24 }}>{symbol}</div>}
              <div style={{ fontSize: 21, textAlign: "center", lineClamp: 3, wordBreak: "break-word" }}>
                {Array.from(cell.text || "—").slice(0, 120).join("")}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
  return Buffer.from(await new ImageResponse(card, { width: 1600, height: 800 }).arrayBuffer());
}
