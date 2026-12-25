import type { IncomingMessage, ServerResponse } from "node:http";
import { databaseUrl } from "../server/database-url.js";
import { fromNodeHeaders } from "better-auth/node";
import { getAuth } from "../server/auth.js";
import { neon } from "@neondatabase/serverless";
import { recover } from "../server/recovery.js";

export default async function handler(req: IncomingMessage & { body?: { action?: unknown } | null }, res: ServerResponse) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Content-Type", "application/json");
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
    const session = await getAuth().api.getSession({ headers: fromNodeHeaders(req.headers) });
    const sql = neon(databaseUrl());
    const { status, body } = await recover(sql, session?.user.id, req.body);
    if (status === 200 && session && req.body?.action === "status") {
      const { name, email, image } = session.user;
      return res.end(JSON.stringify({ ...body, name, email, image: image ?? null }));
    }
    res.statusCode = status;
    res.end(JSON.stringify(body));
  } catch (error) {
    const conflict = error instanceof Error && "code" in error && error.code === "23505";
    res.statusCode = conflict ? 409 : 500;
    res.end(JSON.stringify({ error: conflict
      ? "A record ID conflicts with another import. No changes saved. Preview again."
      : "Recovery unavailable. Check the database migration and role permissions." }));
  }
}
