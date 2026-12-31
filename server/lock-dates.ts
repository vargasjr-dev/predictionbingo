import { z } from "zod";
import type { Sql } from "./sql.js";
import type { LockDates } from "../src/lib/season.js";

export async function readLockDates(sql: Sql): Promise<LockDates> {
  const rows = await sql<{ year: number; day: string }>`
    SELECT year, to_char(lock_date, 'YYYY-MM-DD') AS day FROM bingo.season_locks`;
  return Object.fromEntries(rows.map(row => [row.year, row.day]));
}

const change = z.object({
  action: z.literal("setLockDate"),
  year: z.number().int().min(2026).max(9999),
  lockDate: z.string().date(),
}).strict();

export async function saveLockDate(sql: Sql, userId: string, input: unknown) {
  const parsed = change.safeParse(input);
  if (!parsed.success || parsed.data.lockDate < `${parsed.data.year - 1}-12-26`
    || parsed.data.lockDate > `${parsed.data.year}-12-25`) {
    return { status: 400, body: { error: "Choose a valid date within this board season." } };
  }
  const { year, lockDate } = parsed.data;
  const [saved] = await sql<{ year: number }>`
    INSERT INTO bingo.season_locks (year, lock_date)
    SELECT ${year}::int, ${lockDate}::date
    WHERE EXISTS (SELECT FROM bingo.users WHERE id = ${userId} AND is_admin)
    ON CONFLICT (year) DO UPDATE SET lock_date = excluded.lock_date RETURNING year`;
  return saved ? { status: 200, body: { year, lockDate } }
    : { status: 403, body: { error: "Administrator access required." } };
}
