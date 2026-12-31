import { predictionNotes } from "./prediction-notes.js";
import { z } from "zod";
import type { BingoPrediction } from "../src/types/bingo.js";
import { readLockDates } from "./lock-dates.js";
import { currentSeason, isOpen } from "../src/lib/season.js";
import type { ServiceRequest } from "./service-boards.js";
import type { Sql } from "./sql.js";

const params = z.object({ position: z.string().regex(/^(?:[0-9]|1[0-9]|2[0-4])$/).transform(Number) }).strict();
const payload = z.object({ notes: predictionNotes, text: z.string().trim().min(1).max(5000).refine(s => !s.includes("\0")) }).strict();
const invalid = { status: 400, body: { error: "Invalid position or prediction." } };

export async function writePrediction(
  sql: Sql, account: { id: string; ownerId: string }, req: ServiceRequest, now: number
) {
  const year = currentSeason(now);
  if (year < 2027 || !isOpen(year, now, await readLockDates(sql))) {
    return { status: 403, body: { error: "Predictions are closed." } };
  }
  const parsed = params.safeParse(req.query);
  if (!parsed.success) return invalid;
  const { position } = parsed.data;
  const clear = req.method === "DELETE";
  let text = "";
  let notes: string | null | undefined;
  if (clear) {
    if (req.body != null && req.body !== "") return invalid;
  } else {
    if (req.method !== "PUT") return { status: 405, body: {} };
    if (req.headers["content-type"]?.split(";")[0] !== "application/json") return { status: 415, body: {} };
    const input = payload.safeParse(req.body);
    if (!input.success) return invalid;
    text = input.data.text;
    notes = input.data.notes;
  }

  // Serialize concurrent first writes on the owner/season index. Only seed missing cells,
  // and never overwrite a sibling cell or carry a grade over to a different prediction.
  const [cell] = await sql<BingoPrediction>`
    WITH board AS (
      INSERT INTO bingo.boards (user_id, year, name)
      SELECT u.id, ${year}, u.name
      FROM bingo.service_accounts s JOIN bingo.users u ON u.id = s.owner_id
      WHERE s.id = ${account.id} AND u.id = ${account.ownerId}
        AND (NOT ${clear} OR EXISTS (
          SELECT FROM bingo.boards WHERE user_id = u.id AND year = ${year}
        ))
      ON CONFLICT (user_id, year) WHERE year >= 2027
      DO UPDATE SET updated_at = now()
      RETURNING id
    ), saved AS (
      INSERT INTO bingo.predictions AS p (board_id, position, text, notes)
      SELECT board.id, i, CASE WHEN i = ${position} THEN ${text} ELSE '' END,
        CASE WHEN i = ${position} THEN ${notes ?? null}::text END
      FROM board CROSS JOIN generate_series(0, 24) i
      ON CONFLICT (board_id, position) DO UPDATE SET
        text = excluded.text, updated_at = now(),
        notes = CASE WHEN ${notes !== undefined} THEN excluded.notes
                     WHEN excluded.text <> '' AND p.text = excluded.text THEN p.notes END,
        rationale = CASE WHEN excluded.text <> '' AND p.text = excluded.text THEN p.rationale END,
        source_url = CASE WHEN excluded.text <> '' AND p.text = excluded.text THEN p.source_url END,
        is_correct = excluded.text <> '' AND p.text = excluded.text AND p.is_correct,
        half_credit = excluded.text <> '' AND p.text = excluded.text AND p.half_credit
      WHERE p.position = ${position}
      RETURNING id, board_id, position, text, notes, is_correct, half_credit, rationale, source_url
    )
    SELECT id, board_id, position, text, notes, is_correct, rationale, source_url AS "sourceUrl",
      CASE WHEN is_correct THEN 1 WHEN half_credit THEN 0.5 ELSE 0 END::float8 AS score
    FROM saved WHERE position = ${position}`;
  return cell ? { status: 200, body: cell } : { status: 404, body: { error: "Board not found." } };
}
