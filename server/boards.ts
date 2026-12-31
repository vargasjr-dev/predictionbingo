import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import type { Sql } from "./sql.js";
import type { BingoBoard } from "../src/types/bingo.js";
import { predictionNotes } from "./prediction-notes.js";
import { z } from "zod";
import { readLockDates } from "./lock-dates.js";
import { currentSeason, isOpen } from "../src/lib/season.js";


const digest = (token: string) => createHash("sha256").update(token).digest("hex");

async function passwordKey(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 ** 2 },
      (error, key) => error ? reject(error) : resolve(key));
  });
}

async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const key = await passwordKey(password, salt);
  return `scrypt:${salt}:${key.toString("hex")}`;
}

const uuid = z.string().uuid();
const name = z.string().trim().min(1).max(150);
const email = z.string().trim().max(254).email().or(z.literal("")).optional();
const password = z.string().min(8).max(256);
const year = z.number().int().min(2026).max(9999);
const session = { id: uuid, token: z.string().regex(/^[a-f0-9]{64}$/) };
const request = z.discriminatedUnion("action", [
  z.object({ action: z.literal("lockDates") }),
  z.object({ action: z.literal("mine") }),
  z.object({ action: z.literal("start") }),
  z.object({ action: z.literal("list"), year }),
  z.object({ action: z.literal("get"), id: uuid }),
  z.object({ action: z.literal("create"), year, name, email, password }),
  z.object({ action: z.literal("unlock"), id: uuid, password }),
  z.object({ action: z.literal("prediction"), id: uuid, token: session.token.optional(), predictionId: uuid, text: z.string().max(5000), notes: predictionNotes }),
  z.object({ action: z.literal("settings"), ...session, name: name.optional(), email, newPassword: password.optional() }),
]);

const denied = { status: 403, body: { error: "Board locked or credentials invalid" } };
const ok = <T>(body: T) => ({ status: 200, body });

export async function boards(sql: Sql, input: unknown, now = Date.now(), userId?: string) {
  const parsed = request.safeParse(input);
  if (!parsed.success) return { status: 400, body: { error: "Invalid request" } };
  const data = parsed.data;
  if (data.action === "list") {
    return ok(await sql<BingoBoard>`SELECT * FROM bingo.public_boards WHERE year = ${data.year} ORDER BY created_at DESC`);
  }
  if (data.action === "get") {
    const [board] = await sql<BingoBoard | undefined>`SELECT * FROM bingo.public_boards WHERE id = ${data.id}`;
    return ok(board ?? null);
  }

  if (data.action === "mine") {
    if (!userId) return denied;
    return ok(await sql<{ id: string; name: string; year: number; score: number }>`
      SELECT b.id, b.name, b.year,
        sum(CASE WHEN p.is_correct THEN 1 WHEN p.half_credit THEN 0.5 ELSE 0 END)::float8 AS score
      FROM bingo.boards b LEFT JOIN bingo.predictions p ON p.board_id = b.id
      WHERE b.user_id = ${userId}
      GROUP BY b.id ORDER BY b.year DESC, b.created_at DESC`);
  }
  const dates = await readLockDates(sql);
  if (data.action === "lockDates") return ok(dates);
  if (data.action === "start") {
    const season = currentSeason(now);
    if (!userId || season < 2027 || !isOpen(season, now, dates)) return denied;
    const [board] = await sql<{ id: string }>`
      WITH owned AS (
        INSERT INTO bingo.boards (name, user_id, year)
        SELECT name, id, ${season} FROM bingo.users WHERE id = ${userId}
        ON CONFLICT (user_id, year) WHERE year >= 2027
        DO UPDATE SET updated_at = now() RETURNING id
      ), cells AS (
        INSERT INTO bingo.predictions (board_id, position)
        SELECT id, i FROM owned CROSS JOIN generate_series(0, 24) i
        ON CONFLICT (board_id, position) DO NOTHING
      )
      SELECT id FROM owned`;
    return board ? ok(board) : denied;
  }

  if (data.action === "create") {
    if (!isOpen(data.year, now, dates)) return denied;
    const token = randomBytes(32).toString("hex");
    const hash = await hashPassword(data.password);
    const [board] = await sql<{ id: string }>`
      WITH created AS (
        INSERT INTO bingo.boards (name, email, year, password_hash, session_hash, session_expires)
        VALUES (${data.name}, ${data.email || null}, ${data.year}, ${hash}, ${digest(token)}, now() + interval '2 hours')
        RETURNING id
      ), cells AS (
        INSERT INTO bingo.predictions (board_id, position)
        SELECT id, i FROM created CROSS JOIN generate_series(0, 24) i
      )
      SELECT id FROM created`;
    return ok({ id: board.id, token });
  }

  if (data.action === "unlock") {
    // Reserve an attempt atomically before doing expensive password work.
    const [board] = await sql<{ year: number; password_hash: string }>`
      UPDATE bingo.boards SET
        attempts = CASE WHEN attempts_until > now() THEN attempts + 1 ELSE 1 END,
        attempts_until = CASE WHEN attempts_until > now() THEN attempts_until ELSE now() + interval '5 minutes' END
      WHERE id = ${data.id} AND password_hash IS NOT NULL
        AND (attempts_until IS NULL OR attempts_until <= now() OR attempts < 10)
      RETURNING year, password_hash`;
    if (!board || !isOpen(board.year, now, dates)) return denied;
    const [, salt, expected] = board.password_hash.split(":");
    const key = await passwordKey(data.password, salt);
    if (!timingSafeEqual(key, Buffer.from(expected, "hex"))) return denied;
    const token = randomBytes(32).toString("hex");
    const [owner] = await sql<{ email: string | null }>`
      UPDATE bingo.boards SET session_hash = ${digest(token)}, session_expires = now() + interval '2 hours',
        attempts = 0, attempts_until = NULL
      WHERE id = ${data.id} AND password_hash = ${board.password_hash}
      RETURNING email`;
    return owner ? ok({ token, email: owner.email }) : denied;
  }

  if (data.action === "prediction") {
    const season = currentSeason(now);
    if (!isOpen(season, now, dates) || (!userId && !data.token)) return denied;
    const sessionHash = data.token ? digest(data.token) : null;
    const [saved] = await sql<{ id: string }>`
      UPDATE bingo.predictions p SET text = ${data.text}, updated_at = now(),
        notes = CASE WHEN ${!data.text.trim()} THEN NULL
                     WHEN ${data.notes !== undefined} THEN ${data.notes ?? null}::text
                     WHEN p.text = ${data.text} THEN p.notes END,
        is_correct = p.text = ${data.text} AND p.is_correct,
        half_credit = p.text = ${data.text} AND p.half_credit,
        rationale = CASE WHEN p.text = ${data.text} THEN p.rationale END,
        source_url = CASE WHEN p.text = ${data.text} THEN p.source_url END
      FROM bingo.boards b WHERE p.id = ${data.predictionId} AND p.board_id = b.id
      AND b.id = ${data.id} AND b.year = ${season}
      AND (b.user_id = ${userId ?? null}
        OR (b.session_hash = ${sessionHash} AND b.session_expires > now()))
      RETURNING p.id`;
    return saved ? ok(true) : denied;
  }

  const sessionHash = digest(data.token);
  const [board] = await sql<{ year: number }>`
    SELECT year FROM bingo.boards WHERE id = ${data.id}
    AND session_hash = ${sessionHash} AND session_expires > now()`;
  if (!board || !isOpen(board.year, now, dates)) return denied;

  const hash = data.newPassword ? await hashPassword(data.newPassword) : null;
  const token = hash ? randomBytes(32).toString("hex") : data.token;
  const [saved] = await sql<{ email: string | null }>`
    UPDATE bingo.boards SET name = coalesce(${data.name ?? null}, name),
      email = CASE WHEN ${data.email !== undefined} THEN ${data.email || null} ELSE email END,
      password_hash = coalesce(${hash}, password_hash), session_hash = ${digest(token)}, updated_at = now()
    WHERE id = ${data.id} AND session_hash = ${sessionHash} AND session_expires > now()
    RETURNING email`;
  return saved ? ok({ token, email: saved.email }) : denied;
}
