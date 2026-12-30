import { shareBoard } from "../server/share.js";
import { fromNodeHeaders } from "better-auth/node";
import { getAuth } from "../server/auth.js";
import type { IncomingMessage, ServerResponse } from "node:http";
import { connectSql } from "../server/sql.js";
import { boards } from "../server/boards.js";

export default async function handler(req: IncomingMessage & { body: unknown }, res: ServerResponse) {
  if (req.method === "GET" || req.method === "HEAD") return shareBoard(req, res);
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "private, no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, HEAD, POST");
    res.statusCode = 405;
    return res.end("{}");
  }
  if (req.headers["content-type"]?.split(";")[0] !== "application/json") {
    res.statusCode = 415;
    return res.end("{}");
  }

  try {
    const sql = connectSql();
    const action = (req.body as { action?: unknown } | null)?.action;
    const session = action === "mine" || action === "start" || action === "prediction"
      ? await getAuth().api.getSession({ headers: fromNodeHeaders(req.headers) })
      : null;
    const { status, body } = await boards(sql, req.body, Date.now(), session?.user.id);
    res.statusCode = status;
    res.end(JSON.stringify(body));
  } catch {
    // Never send database diagnostics or credentials to the browser.
    res.statusCode = 500;
    res.end(JSON.stringify({ error: "Board service unavailable" }));
  }
}
