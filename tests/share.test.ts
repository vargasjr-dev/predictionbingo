import { readFileSync } from "node:fs";
import sharp from "sharp";
import assert from "node:assert/strict";
import { test } from "node:test";
import { cardHtml, cardPng } from "../server/board-card.js";
import { boardSharePath, boardImagePath, tweetText, twitterIntent } from "../src/lib/board-share.js";
import type { BingoBoard } from "../src/types/bingo.js";

const id = "12345678-1234-4123-9123-123456789012";
const board: BingoBoard = {
  id, year: 2026, editable: false, created_at: "", updated_at: "", name: 'Vargas <script>"&',
  predictions: Array.from({ length: 25 }, (_, position) => ({
    id: String(position), board_id: id, position, text: "Prediction " + (position + 1),
    is_correct: position < 10, score: position < 10 ? 1 : position === 10 ? 0.5 : 0,
    rationale: "Evidence", sourceUrl: null,
  })),
};
const origin = "https://bingo.vargasjr.dev";

test("Twitter draft rounds down and includes one public board link", () => {
  const link = origin + boardSharePath(board);
  const intent = new URL(twitterIntent(board, link));
  assert.equal(intent.origin + intent.pathname, "https://twitter.com/intent/tweet");
  assert.equal(intent.searchParams.get("text"), tweetText(board));
  assert.equal(intent.searchParams.get("text"), "Got 10/25 predictions right on my 2026 prediction bingo board! Check it out here:");
  assert.deepEqual(intent.searchParams.getAll("url"), [link]);
});

test("share and PNG routes precede the SPA fallback for every user agent", () => {
  const { rewrites } = JSON.parse(readFileSync("vercel.json", "utf8"));
  assert.deepEqual(rewrites.slice(0, 2), [
    { source: "/share/:id", destination: "/api/boards?id=:id" },
    { source: "/cards/:id.png", destination: "/api/boards?id=:id&image=1" },
  ]);
  assert.ok(boardSharePath(board).startsWith(`/share/${id}?v=`));
  assert.ok(boardImagePath(board).startsWith(`/cards/${id}.png?v=`));
});

test("board cards escape names and preserve the fractional score", () => {
  const html = cardHtml(board, origin);
  assert.ok(html.includes('name="twitter:card" content="summary_large_image"'));
  assert.ok(html.includes(`name="twitter:image" content="${origin}${boardImagePath(board)}"`));
  assert.ok(html.includes("10.5/25"));
  assert.ok(html.includes('Vargas &lt;script&gt;&quot;&amp;'));
  assert.equal(html.match(/<script>/g)?.length, 1);
  assert.ok(html.includes(`href="/board/${id}"`));
  assert.ok(html.includes(`property="og:url" content="${origin}${boardSharePath(board)}"`));
  assert.ok(html.includes(`property="og:image" content="${origin}${boardImagePath(board)}"`));
  assert.ok(!html.includes("Evidence"));
});

test("the board image is a landscape PNG for the Twitter card", async () => {
  const png = await cardPng(board);
  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal(png.readUInt32BE(16), 1600);
  assert.equal(png.readUInt32BE(20), 800);
  assert.ok(png.length < 5_000_000);

  // Sample inside each tile away from its border, label and grade symbol.
  const pixels = await sharp(png).removeAlpha().raw().toBuffer();
  // Leave background around the 1.91:1 crop and behind X’s lower title.
  for (let y = 0; y < 800; y++) {
    for (let x = 0; x < 1600; x++) {
      if (x >= 64 && x < 1536 && y >= 24 && y < 656) continue;
      const offset = (y * 1600 + x) * 3;
      if (pixels[offset] > 60 || pixels[offset + 1] > 35 || pixels[offset + 2] > 75) {
        assert.fail(`Card content outside grid at ${x},${y}`);
      }
    }
  }
  for (const { position, score } of board.predictions!) {
    const x = 84 + (position % 5) * 296;
    const y = 40 + Math.floor(position / 5) * 128;
    const offset = (y * 1600 + x) * 3;
    const expected = score === 1 ? "16444a" : score === 0.5 ? "f3cf48" : "802535";
    assert.equal(pixels.subarray(offset, offset + 3).toString("hex"), expected, `cell ${position + 1}`);
  }
});

test("ungraded boards invite predictions without claiming a score, and edits refresh both URLs", () => {
  const fresh: BingoBoard = { ...board, year: 2027, predictions: board.predictions!.map(p =>
    ({ ...p, score: 0, is_correct: false, rationale: null })) };
  assert.match(tweetText(fresh), /2027/);
  assert.doesNotMatch(tweetText(fresh) + cardHtml(fresh, origin), /\/25|how they scored/);
  const edited = structuredClone(fresh);
  edited.predictions![0].text = "Updated";
  assert.notEqual(boardSharePath(fresh), boardSharePath(edited));
  assert.notEqual(boardImagePath(fresh), boardImagePath(edited));
  edited.predictions![0].rationale = "Miss";
  assert.match(tweetText(edited), /0\/25/);
});
