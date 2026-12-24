import { drizzle } from "drizzle-orm/pglite";
import { pushDatabase } from "../scripts/db-push.js";
import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { boards } from "../server/boards.js";
import { currentSeason, isOpen } from "../src/lib/season.js";

const db = new PGlite();
const sql = async (parts, ...args) => (await db.sql(parts, ...args)).rows;
const call = (payload, when = "2027-01-15") => boards(sql, payload, Date.parse(when));
const create = { action: "create", name: "Player", year: 2027, email: "owner@example.org", password: "a private phrase" };

before(async () => pushDatabase(drizzle(db)));
after(() => db.close());

test("creation and edits respect the UTC submission window", async () => {
  assert.equal(currentSeason(Date.parse("2026-12-26")), 2027);
  assert.equal(isOpen(2027, Date.parse("2027-01-20T23:59:59Z")), true);
  for (const day of ["2026-12-25", "2027-01-21"]) {
    assert.equal((await call(create, day)).status, 403);
  }
  assert.equal((await call({ ...create, password: "short" })).status, 400);
});

test("public reads return ordered cells without email, password or session data", async () => {
  const { id, token } = (await call(create)).body;
  const [stored] = await sql`SELECT * FROM bingo.boards WHERE id = ${id}`;
  assert.match(stored.password_hash, /^scrypt:/);
  assert.notEqual(stored.session_hash, token);
  const board = (await call({ action: "get", id })).body;
  assert.deepEqual(board.predictions.map(p => p.position), Array.from({ length: 25 }, (_, i) => i));
  const list = (await call({ action: "list", year: 2027 })).body;
  assert.deepEqual(list, [board]);
  assert.deepEqual(Object.keys(board).sort(), ["created_at", "editable", "id", "name", "predictions", "updated_at", "year"]);
  assert.ok(!JSON.stringify(list).includes(create.email));
});

test("writes require the correct board session and reject expired or superseded tokens", async () => {
  const { id, token } = (await call(create)).body;
  const other = (await call(create)).body;
  const firstCell = async id => (await call({ action: "get", id })).body.predictions[0].id;
  const change = { action: "prediction", id, token, predictionId: await firstCell(id), text: "New prediction" };
  assert.equal((await call({ ...change, token: other.token })).status, 403);
  assert.equal((await call({ ...change, predictionId: await firstCell(other.id) })).status, 403);
  assert.equal((await call(change, "2027-01-21")).status, 403);
  assert.equal((await call(change)).status, 200);
  assert.equal((await call({ action: "get", id })).body.predictions[0].text, change.text);
  const unlock = { action: "unlock", id, password: create.password };
  assert.equal((await call({ ...unlock, password: "wrong password" })).status, 403);
  const owner = (await call(unlock)).body;
  assert.equal(owner.email, create.email);
  assert.equal((await call(change)).status, 403);
  const settings = { action: "settings", id, token: owner.token, email: "", newPassword: "a new phrase" };
  assert.equal((await call({ ...settings, token: other.token })).status, 403);
  const rotated = (await call(settings)).body;
  assert.equal(rotated.email, null);
  assert.notEqual(rotated.token, owner.token);
  assert.equal((await call(settings)).status, 403);
  assert.equal((await call(unlock)).status, 403);
  const fresh = (await call({ ...unlock, password: settings.newPassword })).body;
  assert.ok(fresh.token);
  await sql`UPDATE bingo.boards SET session_expires = now() WHERE id = ${id}`;
  assert.equal((await call({ ...change, token: fresh.token })).status, 403);
});

test("imported boards are public but cannot be unlocked with legacy credentials", async () => {
  const [{ id }] = await sql`INSERT INTO bingo.boards(name, year, email) VALUES ('Archive', 2027, 'private@example.org') RETURNING id`;
  const board = (await call({ action: "get", id })).body;
  assert.equal(board.editable, false);
  assert.equal(board.email, undefined);
  assert.equal((await call({ action: "unlock", id, password: "old password" })).status, 403);
});

test("source retirement removes public access to tables, the view and legacy RPCs", async () => {
  await db.exec(`
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE TABLE public.bingo_boards (email text);
    CREATE TABLE public.bingo_predictions (id uuid);
    CREATE VIEW public.bingo_boards_public AS SELECT 1;
    GRANT ALL ON public.bingo_boards, public.bingo_predictions TO anon, authenticated;
    GRANT SELECT ON public.bingo_boards_public TO PUBLIC;
    CREATE FUNCTION public.verify_board_password(uuid, text) RETURNS boolean LANGUAGE SQL AS 'SELECT true';
    GRANT EXECUTE ON FUNCTION public.verify_board_password(uuid, text) TO authenticated;
  `);
  await db.exec(await readFile("scripts/legacy/retire-supabase.sql", "utf8"));
  for (const role of ["anon", "authenticated"]) {
    const [access] = await sql`SELECT
      has_table_privilege(${role}, 'public.bingo_boards', 'SELECT') AS read,
      has_table_privilege(${role}, 'public.bingo_predictions', 'INSERT') AS write,
      has_table_privilege(${role}, 'public.bingo_boards_public', 'SELECT') AS view,
      has_function_privilege(${role}, 'public.verify_board_password(uuid,text)', 'EXECUTE') AS rpc`;
    assert.deepEqual(access, { read: false, write: false, view: false, rpc: false });
  }
});
