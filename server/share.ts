import type { IncomingMessage, ServerResponse } from "node:http";
import { z } from "zod";
import { connectSql } from "./sql.js";
import type { BingoBoard } from "../src/types/bingo.js";

const params = z.object({ id: z.string().uuid(), image: z.literal("1").optional() });

export async function shareBoard(req: IncomingMessage & { query?: unknown }, res: ServerResponse) {
  const query = params.safeParse(req.query);
  if (!query.success) return res.writeHead(400).end();
  try {
    const sql = connectSql();
    const [board] = await sql<BingoBoard>`SELECT * FROM bingo.public_boards WHERE id = ${query.data.id}`;
    if (!board) return res.writeHead(404).end();
    const origin = req.headers.host === "bingo.vargasjr.dev"
      ? "https://bingo.vargasjr.dev" : "https://predictionbingo.vercel.app";
    const { cardHtml, cardPng } = await import("./board-card.js");
    const image = query.data.image;
    const body = req.method === "HEAD" ? undefined : image ? await cardPng(board) : cardHtml(board, origin);
    res.setHeader("Content-Type", image ? "image/png" : "text/html; charset=utf-8");
    res.setHeader("Cache-Control", image ? "public, max-age=60, s-maxage=300" : "private, no-store");
    res.end(body);
  } catch {
    res.writeHead(500).end();
  }
}
