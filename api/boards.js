import { databaseUrl } from "../server/database-url.js";
import { neon } from "@neondatabase/serverless";
import { boards } from "../server/boards.js";

export default async function handler(req, res) {
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "private, no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.statusCode = 405;
    return res.end("{}");
  }
  if (req.headers["content-type"]?.split(";")[0] !== "application/json") {
    res.statusCode = 415;
    return res.end("{}");
  }

  try {
    const sql = neon(databaseUrl());
    const { status, body } = await boards(sql, req.body);
    res.statusCode = status;
    res.end(JSON.stringify(body));
  } catch {
    // Never send database diagnostics or credentials to the browser.
    res.statusCode = 500;
    res.end(JSON.stringify({ error: "Board service unavailable" }));
  }
}
