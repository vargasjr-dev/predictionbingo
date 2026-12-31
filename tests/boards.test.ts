import { drizzle } from "drizzle-orm/pglite";
import { pushDatabase } from "../scripts/db-push.js";
import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { boards } from "../server/boards.js";
import { currentSeason, isOpen } from "../src/lib/season.js";

const db = new PGlite();
const sql = async <Row>(parts: TemplateStringsArray, ...args: unknown[]) => (await db.sql<Row>(parts, ...args)).rows;
const call = (payload: unknown, when = "2027-01-08") => boards(sql, payload, Date.parse(when));
const create = { action: "create", name: "Player", year: 2027, email: "owner@example.org", password: "a private phrase" };

async function createSession() {
  const { body } = await call(create);
  assert.ok(body && typeof body === "object" && "id" in body && "token" in body);
  return body;
}

async function getBoard(id: string) {
  const { body } = await call({ action: "get", id });
  assert.ok(body && typeof body === "object" && "predictions" in body && body.predictions);
  return { ...body, predictions: body.predictions };
}

before(async () => { await pushDatabase(drizzle(db)); });
after(() => db.close());

test("creation and edits respect the UTC submission window", async () => {
  assert.equal(currentSeason(Date.parse("2026-12-26")), 2027);
  assert.equal(isOpen(2027, Date.parse("2027-01-11T23:59:59Z")), true);
  for (const day of ["2026-12-25", "2027-01-12"]) {
    assert.equal((await call(create, day)).status, 403);
  }
  assert.equal((await call({ ...create, password: "short" })).status, 400);
});

test("public reads return ordered cells without email, password or session data", async () => {
  const { id, token } = await createSession();
  const [stored] = await sql<{ password_hash: string; session_hash: string }>`SELECT * FROM bingo.boards WHERE id = ${id}`;
  assert.match(stored.password_hash, /^scrypt:/);
  assert.notEqual(stored.session_hash, token);
  const board = await getBoard(id);
  assert.deepEqual(board.predictions.map(p => p.position), Array.from({ length: 25 }, (_, i) => i));
  const list = (await call({ action: "list", year: 2027 })).body;
  assert.deepEqual(list, [board]);
  assert.deepEqual(Object.keys(board).sort(), ["created_at", "editable", "id", "name", "predictions", "updated_at", "year"]);
  assert.ok(!JSON.stringify(list).includes(create.email));
});

test("writes require the correct board session and reject expired or superseded tokens", async () => {
  const { id, token } = await createSession();
  const other = await createSession();
  const firstCell = async (id: string) => (await getBoard(id)).predictions[0].id;
  const change = { action: "prediction", id, token, predictionId: await firstCell(id), text: "New prediction" };
  assert.equal((await call({ ...change, token: other.token })).status, 403);
  assert.equal((await call({ ...change, predictionId: await firstCell(other.id) })).status, 403);
  assert.equal((await call(change, "2027-01-12")).status, 403);
  assert.equal((await call(change)).status, 200);
  assert.equal((await getBoard(id)).predictions[0].text, change.text);
  await sql`UPDATE bingo.predictions SET is_correct = true, rationale = 'Confirmed',
    source_url = 'https://example.org' WHERE id = ${change.predictionId}`;
  assert.equal((await call(change)).status, 200);
  const graded = (await getBoard(id)).predictions[0];
  assert.equal(graded.rationale, "Confirmed");
  assert.equal(graded.sourceUrl, "https://example.org");
  assert.equal((await call({ ...change, text: "Different" })).status, 200);
  assert.deepEqual((await getBoard(id)).predictions[0], {
    ...graded, text: "Different", score: 0, is_correct: false, rationale: null, sourceUrl: null,
  });
  const unlock = { action: "unlock", id, password: create.password };
  assert.equal((await call({ ...unlock, password: "wrong password" })).status, 403);
  const owner = (await call(unlock)).body;
  assert.ok(owner && typeof owner === "object" && "email" in owner);
  assert.equal(owner.email, create.email);
  assert.equal((await call(change)).status, 403);
  const settings = { action: "settings", id, token: owner.token, email: "", newPassword: "a new phrase" };
  assert.equal((await call({ ...settings, token: other.token })).status, 403);
  const rotated = (await call(settings)).body;
  assert.ok(rotated && typeof rotated === "object" && "email" in rotated);
  assert.equal(rotated.email, null);
  assert.notEqual(rotated.token, owner.token);
  assert.equal((await call(settings)).status, 403);
  assert.equal((await call(unlock)).status, 403);
  const fresh = (await call({ ...unlock, password: settings.newPassword })).body;
  assert.ok(fresh && typeof fresh === "object" && "email" in fresh);
  assert.ok(fresh.token);
  await sql`UPDATE bingo.boards SET session_expires = now() WHERE id = ${id}`;
  assert.equal((await call({ ...change, token: fresh.token })).status, 403);
});

test("imported boards are public but cannot be unlocked with legacy credentials", async () => {
  const [{ id }] = await sql<{ id: string }>`INSERT INTO bingo.boards(name, year, email) VALUES ('Archive', 2027, 'private@example.org') RETURNING id`;
  const { body: board } = await call({ action: "get", id });
  assert.ok(board && typeof board === "object" && "editable" in board);
  assert.equal(board.editable, false);
  assert.ok(!("email" in board));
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

test("signed-in owners can resume, list and edit only their own open boards", async () => {
  const [alice, bob] = await sql<{ id: string }>`
    INSERT INTO bingo.users (name,email) VALUES ('Alice','alice@example.org'), ('Bob','bob@example.org') RETURNING id`;
  const open = Date.UTC(2026, 11, 30);
  const closed = Date.UTC(2027, 0, 12);
  const start = { action: "start" };
  const mine = { action: "mine" };
  for (const action of [start, mine]) {
    assert.equal((await boards(sql, { ...action, userId: alice.id }, open)).status, 403);
  }
  assert.equal((await boards(sql, start, closed, alice.id)).status, 403);
  const result = await boards(sql, start, open, alice.id);
  assert.ok(result.body && typeof result.body === "object" && "id" in result.body);
  const { id } = result.body;
  const board = await getBoard(id);
  assert.equal(board.editable, false);
  assert.equal(board.predictions.length, 25);
  const change = { action: "prediction", id, predictionId: board.predictions[0].id, text: "From the UI", notes: " Public notes " };
  assert.equal((await boards(sql, change, open)).status, 403);
  assert.equal((await boards(sql, change, open, bob.id)).status, 403);
  assert.equal((await boards(sql, change, closed, alice.id)).status, 403);
  assert.equal((await boards(sql, change, open, alice.id)).status, 200);
  assert.deepEqual(await boards(sql, start, open, alice.id), result);
  assert.equal((await getBoard(id)).predictions[0].text, change.text);
  assert.equal((await getBoard(id)).predictions[0].notes, "Public notes");
  const [old] = await sql<{ id: string }>`
    INSERT INTO bingo.boards (name, year, user_id) VALUES ('Prior', 2026, ${alice.id}) RETURNING id`;
  const [prior] = await sql<{ id: string }>`
    INSERT INTO bingo.predictions (board_id, position, text, half_credit)
    VALUES (${old.id}, 0, 'Previously graded', true) RETURNING id`;
  assert.equal((await boards(sql, { ...change, id: old.id, predictionId: prior.id }, open, alice.id)).status, 403);
  assert.equal((await boards(sql, { ...change, predictionId: prior.id }, open, alice.id)).status, 403);
  assert.deepEqual((await boards(sql, mine, open, alice.id)).body, [
    { id, name: "Alice", year: 2027, score: 0 },
    { id: old.id, name: "Prior", year: 2026, score: 0.5 },
  ]);
  assert.deepEqual((await boards(sql, mine, open, bob.id)).body, []);
});

test("only admins can change a single year's inclusive UTC lock date", async () => {
  const { recover } = await import("../server/recovery.js");
  const [admin, user] = await sql<{ id: string }>`
    INSERT INTO bingo.users (name, is_admin, email) VALUES ('Admin', true, 'a@demo.test'), ('Player', false, 'p@demo.test') RETURNING id`;
  const save = { action: "setLockDate", year: 2027, lockDate: "2027-02-05" };
  assert.equal((await recover(sql, null, save)).status, 401);
  assert.equal((await recover(sql, user.id, save)).status, 403);
  for (const lockDate of ["2027-02-29", "2026-12-25", "2027-12-26", "invalid"]) {
    assert.equal((await recover(sql, admin.id, { ...save, lockDate })).status, 400);
  }
  assert.equal((await recover(sql, admin.id, save)).status, 200);
  assert.deepEqual((await call({ action: "lockDates" })).body, { 2027: save.lockDate });
  const start = (date: string) => boards(sql, { action: "start" }, Date.parse(date), user.id);
  assert.equal((await start("2027-02-05T23:59:59.999Z")).status, 200);
  assert.equal((await start("2027-02-06")).status, 403);
  assert.equal((await start("2028-01-21")).status, 403);
  assert.equal((await recover(sql, admin.id, { ...save, lockDate: "2026-12-31" })).status, 200);
  assert.equal((await start("2027-01-01")).status, 403);
});
