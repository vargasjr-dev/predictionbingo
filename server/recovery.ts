import { userBoards } from "./user-boards.js";
import type { DirectoryUser } from "../src/types/bingo.js";
import type { Sql } from "./sql.js";
import { parse } from "csv-parse/sync";
import { z } from "zod";
import { readLockDates, saveLockDate } from "./lock-dates.js";
import { isOpen, type LockDates } from "../src/lib/season.js";

const uuid = z.string().uuid().transform(value => value.toLowerCase());
const date = z.string().datetime({ offset: true });
const rowSchema = z.object({
  board_id: uuid,
  name: z.string().trim().min(1).max(150),
  email: z.string().trim().toLowerCase().pipe(z.union([z.literal(""), z.string().email().max(254)])),
  year: z.string().regex(/^\d{4}$/).transform(Number).pipe(z.number().min(2026)),
  board_created_at: date,
  board_updated_at: date,
  prediction_id: uuid,
  position: z.string().regex(/^(?:[0-9]|1[0-9]|2[0-4])$/).transform(Number),
  text: z.string().max(5000),
  is_correct: z.enum(["true", "false"]).transform(value => value === "true"),
  created_at: date,
  updated_at: date,
}).strict();

class InvalidCsv extends Error {}

type Cell = Pick<z.infer<typeof rowSchema>, "position" | "text" | "is_correct" | "created_at" | "updated_at"> & { id: string };
type RestoredBoard = {
  id: string; name: string; email: string | null; year: number;
  created_at: string; updated_at: string; cells: Cell[];
};

export function parseRecovery(csv: unknown, dates: LockDates = {}) {
  if (typeof csv !== "string" || Buffer.byteLength(csv) > 1024 * 1024 || csv.includes("\0")) {
    throw new InvalidCsv("Choose a CSV up to 1 MiB.");
  }
  let records: unknown[];
  try {
    records = parse(csv, {
      bom: true, skip_empty_lines: true, to: 2501,
      columns(header: string[]) {
        const expected = Object.keys(rowSchema.shape);
        if (header.length !== expected.length || !expected.every(key => header.includes(key))) {
          throw new Error("Unexpected header");
        }
        return header;
      },
    });
  } catch {
    throw new InvalidCsv("Check the CSV header, quoting and column count.");
  }
  if (!records.length || records.length > 2500) throw new InvalidCsv("Upload 1–100 boards.");
  const boards = new Map<string, RestoredBoard>();
  const predictionIds = new Set<string>();
  for (const [index, record] of records.entries()) {
    const parsed = rowSchema.safeParse(record);
    if (!parsed.success) throw new InvalidCsv(`Invalid ${parsed.error.issues[0].path[0]} in record ${index + 1}.`);
    const { board_id, name, email, year, board_created_at, board_updated_at, prediction_id, ...cell } = parsed.data;
    if (!isOpen(year, Date.parse(board_created_at), dates)) {
      throw new InvalidCsv(`Record ${index + 1} is outside the submission window.`);
    }
    const details = { id: board_id, name, email: email || null, year, created_at: board_created_at, updated_at: board_updated_at };
    if (!boards.has(board_id)) boards.set(board_id, { ...details, cells: [] });
    const board = boards.get(board_id)!;
    if ((Object.keys(details) as (keyof typeof details)[]).some(key => board[key] !== details[key])) {
      throw new InvalidCsv(`Inconsistent board details in record ${index + 1}.`);
    }
    if (predictionIds.has(prediction_id) || board.cells.some(c => c.position === cell.position)) {
      throw new InvalidCsv(`Duplicate prediction ID or position in record ${index + 1}.`);
    }
    predictionIds.add(prediction_id);
    board.cells.push({ ...cell, id: prediction_id });
  }
  const result = [...boards.values()];
  if (result.some(board => board.cells.length !== 25)) throw new InvalidCsv("Each board needs all 25 positions, including blank cells.");
  return result;
}

const denied = { status: 403, body: { error: "Administrator access required." } };

export async function recover(sql: Sql, userId: string | null | undefined, input?: { action?: unknown; id?: unknown; csv?: unknown; year?: unknown; lockDate?: unknown } | null) {
  if (!userId) return { status: 401, body: { error: "Please sign in." } };
  const [admin] = await sql<{ id: string }>`SELECT id FROM bingo.users WHERE is_admin AND id = ${userId}`;
  if (input?.action === "status") return { status: 200, body: { userId, isAdmin: !!admin } };
  if (!admin) return denied;
  if (input?.action === "users") {
    const users = await sql<DirectoryUser & { boardCount: number }>`
      SELECT u.id, u.name, coalesce(u.email, u.import_email) AS email, count(b.id)::int AS "boardCount"
      FROM bingo.users u LEFT JOIN bingo.boards b ON b.user_id = u.id
      GROUP BY u.id ORDER BY lower(u.name), u.id`;
    return { status: 200, body: { users } };
  }
  if (input?.action === "userBoards") {
    const id = uuid.safeParse(input.id);
    if (!id.success) return { status: 400, body: { error: "Invalid user ID." } };
    const [user] = await sql<DirectoryUser>`
      SELECT id, name, coalesce(email, import_email) AS email FROM bingo.users WHERE id = ${id.data}`;
    if (!user) return { status: 404, body: { error: "User not found." } };
    return { status: 200, body: { user, boards: await userBoards(sql, user.id) } };
  }
  if (input?.action === "setLockDate") return saveLockDate(sql, userId, input);
  if (input?.action !== "preview" && input?.action !== "import") return { status: 400, body: { error: "Invalid action." } };

  let boards;
  try {
    boards = parseRecovery(input.csv, await readLockDates(sql));
  } catch (error) {
    if (!(error instanceof InvalidCsv)) throw error;
    return { status: 400, body: { error: error.message } };
  }

  const ids = JSON.stringify(boards.map(b => b.id));
  const existing = await sql<{ id: string }>`SELECT id FROM bingo.boards WHERE id IN
    (SELECT jsonb_array_elements_text(${ids}::jsonb)::uuid)`;
  const summary = boards.map(board => ({
    id: board.id, name: board.name, year: board.year,
    filled: board.cells.filter(c => c.text.trim()).length,
    exists: existing.some(row => row.id === board.id),
  }));
  if (input.action === "preview") return { status: 200, body: { boards: summary } };

  // One statement keeps user creation, board restoration and all cells atomic.
  // Never infer account ownership from a display name or assign privileges from a CSV.
  const [result] = await sql<{ imported: number; users: number; cells: number; authorized: boolean }>`
    WITH incoming AS (
      SELECT src.* FROM jsonb_to_recordset(${JSON.stringify(boards)}::jsonb)
        AS src(id uuid, name text, email text, year int, created_at timestamptz, updated_at timestamptz, cells jsonb)
      WHERE EXISTS (SELECT FROM bingo.users WHERE is_admin AND id = ${userId})
        AND NOT EXISTS (SELECT FROM bingo.boards b WHERE b.id = src.id)
    ), identities AS (
      SELECT DISTINCT ON (email, legacy_board_id) name, email, legacy_board_id
      FROM (SELECT name, email, CASE WHEN email IS NULL THEN id END AS legacy_board_id FROM incoming) u
      ORDER BY email, legacy_board_id, name
    ), added AS (
      INSERT INTO bingo.users (name, import_email, legacy_board_id)
      SELECT u.name, u.email, u.legacy_board_id FROM identities u
      WHERE NOT EXISTS (SELECT FROM bingo.users x WHERE x.import_email = u.email OR ((x.email_verified OR x.is_admin) AND x.email = u.email) OR x.legacy_board_id = u.legacy_board_id)
      RETURNING id, import_email AS email, legacy_board_id
    ), owners AS (
      SELECT id, coalesce(import_email, email) AS email, legacy_board_id, email IS NULL AS imported FROM bingo.users
      WHERE email IS NULL OR email_verified OR is_admin
      UNION ALL SELECT *, true FROM added
    ), restored AS (
      INSERT INTO bingo.boards (id, name, email, year, created_at, updated_at, user_id)
      SELECT i.id, i.name, i.email, i.year, i.created_at, i.updated_at,
        (SELECT id FROM owners WHERE email = i.email OR (i.email IS NULL AND legacy_board_id = i.id)
         ORDER BY imported DESC LIMIT 1)
      FROM incoming i RETURNING id, user_id
    ), cells AS (
      INSERT INTO bingo.predictions (id, board_id, position, text, is_correct, created_at, updated_at)
      SELECT c.id, r.id, c.position, c.text, c.is_correct, c.created_at, c.updated_at
      FROM restored r JOIN incoming i USING (id)
      CROSS JOIN LATERAL jsonb_to_recordset(i.cells)
        AS c(id uuid, position int, text text, is_correct boolean, created_at timestamptz, updated_at timestamptz)
      RETURNING id
    )
    SELECT (SELECT count(*)::int FROM restored) AS imported,
           (SELECT count(*)::int FROM added) AS users,
           (SELECT count(*)::int FROM cells) AS cells,
           EXISTS (SELECT FROM bingo.users WHERE is_admin AND id = ${userId}) AS authorized`;
  if (!result.authorized) return denied;
  return { status: 200, body: { ...result, skipped: boards.length - result.imported } };
}
