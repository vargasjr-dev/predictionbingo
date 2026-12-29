import type { IncomingMessage, ServerResponse } from "node:http";
import { z } from "zod";
import type { BingoBoard } from "../src/types/bingo.js";
import { writePrediction } from "./service-predictions.js";
import { authenticateService } from "./service-accounts.js";
import { connectSql, type Sql } from "./sql.js";

type Route = "list" | "get" | "adminList" | "adminGet" | "score" | "prediction";
export type ServiceRequest = Pick<IncomingMessage, "headers" | "method"> & {
  query: Record<string, string | string[] | undefined>;
  body?: unknown;
};

const grade = z.object({
  score: z.union([z.literal(0), z.literal(0.5), z.literal(1)]),
  rationale: z.string().trim().min(1).max(5000).refine(value => !value.includes("\0")),
  sourceUrl: z.string().trim().max(2048).url().refine(value => {
    const url = URL.parse(value);
    return url && /^https?:\/\//i.test(value) && !url.username && !url.password && !value.includes("\0");
  }).optional(),
}).strict();
const year = z.string().regex(/^\d{4}$/).transform(Number).pipe(z.number().min(2026));
const invalid = { status: 400, body: { error: "Invalid request." } };
const missing = { status: 404, body: { error: "Not found." } };
const ok = <T>(body: T) => ({ status: 200, body });

export async function serviceBoards(sql: Sql, route: Route, req: ServiceRequest, now = Date.now()) {
  const account = await authenticateService(sql, req.headers.authorization);
  if (!account) return { status: 401, body: { error: "Invalid service key." } };
  if (route === "prediction") return writePrediction(sql, account, req, now);
  const ownerOnly = route === "list" || route === "get";
  if (!ownerOnly && !account.isAdmin) return { status: 403, body: { error: "Admin access required." } };

  if (route === "list") {
    return ok(await sql<BingoBoard>`
      SELECT v.* FROM bingo.public_boards v JOIN bingo.boards b USING (id)
      WHERE b.user_id = ${account.ownerId} ORDER BY v.year DESC, v.created_at DESC, v.id`);
  }
  if (route === "adminList") {
    const parsed = year.safeParse(req.query.year);
    if (!parsed.success) return invalid;
    return ok(await sql<BingoBoard>`
      SELECT * FROM bingo.public_boards WHERE year = ${parsed.data} ORDER BY created_at DESC, id`);
  }

  const parsed = z.string().uuid().safeParse(req.query.id);
  if (!parsed.success) return invalid;
  const id = parsed.data;
  if (route === "score") {
    if (req.headers["content-type"]?.split(";")[0] !== "application/json") return { status: 415, body: {} };
    const input = grade.safeParse(req.body);
    if (!input.success) return { status: 400, body: {
      error: "Provide a score of 0, 0.5 or 1 and a nonempty rationale. Optional sourceUrl must be an HTTP(S) URL.",
    } };
    const { score, rationale, sourceUrl = null } = input.data;
    // Recheck the service grant in the write itself, including revocation and demotion.
    const [saved] = await sql<{ id: string; board_id: string }>`
      UPDATE bingo.predictions p SET is_correct = ${score === 1}, half_credit = ${score === 0.5},
        rationale = ${rationale}, source_url = ${sourceUrl}, updated_at = now()
      FROM bingo.service_accounts s JOIN bingo.users u ON u.id = s.owner_id
      WHERE p.id = ${id} AND s.id = ${account.id} AND u.is_admin
      RETURNING p.id, p.board_id`;
    return saved ? ok({ ...saved, score, rationale, sourceUrl }) : missing;
  }

  const [board] = await sql<BingoBoard>`
    SELECT v.* FROM bingo.public_boards v JOIN bingo.boards b USING (id)
    WHERE v.id = ${id} AND (${!ownerOnly} OR b.user_id = ${account.ownerId})`;
  return board ? ok(board) : missing;
}

export function serviceHandler(route: Route) {
  const methods = route === "prediction" ? ["PUT", "DELETE"] : [route === "score" ? "PATCH" : "GET"];
  return async (req: IncomingMessage & ServiceRequest, res: ServerResponse) => {
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "private, no-store");
    if (!methods.includes(req.method ?? "")) {
      res.setHeader("Allow", methods.join(", "));
      res.statusCode = 405;
      return res.end("{}");
    }
    try {
      const { status, body } = await serviceBoards(connectSql(), route, req);
      res.statusCode = status;
      res.end(JSON.stringify(body));
    } catch {
      res.statusCode = 500;
      res.end(JSON.stringify({ error: "Board service unavailable." }));
    }
  };
}
