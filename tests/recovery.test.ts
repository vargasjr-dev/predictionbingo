import { pushDatabase } from "../scripts/db-push.js";
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { createAuth } from "../server/auth.js";
import { recover } from "../server/recovery.js";

const db = new PGlite();
const sql = async <Row>(parts: TemplateStringsArray, ...args: unknown[]) => (await db.sql<Row>(parts, ...args)).rows;
const header = "board_id,name,email,year,board_created_at,board_updated_at,prediction_id,position,text,is_correct,created_at,updated_at";
const timestamp = "2026-01-01T12:00:00+00:00";
const csv = (...rows: (string | string[])[]) => [header, ...rows.flat()].join("\r\n");
function grid(id: string, email = "", first = randomUUID()) {
  return Array.from({ length: 25 }, (_, i) => [
    id, "Player", email, 2026, timestamp, timestamp, i ? randomUUID() : first, i,
    i ? "" : '"New, quoted ""prediction""\nline"', i === 0, timestamp, timestamp,
  ].join(","));
}

let auth: string;
before(async () => {
  await pushDatabase(drizzle(db));
  await db.exec(`
    CREATE ROLE bingo_app;
    GRANT USAGE ON SCHEMA bingo TO bingo_app;
    GRANT SELECT, INSERT, UPDATE ON bingo.boards, bingo.predictions, bingo.season_locks TO bingo_app;
    GRANT SELECT, INSERT (id, name, email, import_email, legacy_board_id, email_verified, image, created_at, updated_at),
      UPDATE (name, email, email_verified, image, updated_at) ON bingo.users TO bingo_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON bingo.sessions, bingo.accounts, bingo.verifications TO bingo_app;
    SET ROLE bingo_app;
  `);
});
after(() => db.close());

test("Better Auth sessions need a manual grant, honor revocation and support sign-out", async () => {
  const origin = "https://bingo.example.org";
  const service = createAuth(drizzle(db), origin, randomUUID() + randomUUID());
  const credentials = { email: "owner@example.com", password: randomUUID() };
  const post = (path: string, body: unknown, cookie = "") => service.handler(new Request(origin + "/api/auth/" + path, {
    method: "POST", headers: { "content-type": "application/json", cookie, origin }, body: JSON.stringify(body),
  }));
  const cookies = (response: Response) => response.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
  const session = (cookie: string) => service.api.getSession({ headers: new Headers({ cookie }) });

  const signup = await post("sign-up/email", { ...credentials, name: "Owner", is_admin: true, isAdmin: true });
  assert.equal(signup.status, 200);
  const cookie = cookies(signup);
  async function sessionUser(cookie: string) {
    const current = await session(cookie);
    assert.ok(current);
    return current.user;
  }
  auth = (await sessionUser(cookie)).id;
  assert.deepEqual((await recover(sql, auth, { action: "status" })).body, { userId: auth, isAdmin: false });
  await assert.rejects(db.exec("UPDATE bingo.users SET is_admin = true"), { code: "42501" });
  for (const action of ["preview", "import", "users", "userBoards"]) {
    assert.equal((await recover(sql, null, { action })).status, 401);
    assert.equal((await recover(sql, auth, { action })).status, 403);
  }
  async function grant(value: boolean) {
    await db.exec("RESET ROLE");
    await sql`UPDATE bingo.users SET is_admin = ${value} WHERE id = ${auth}`;
    await db.exec("SET ROLE bingo_app");
  }
  await grant(true);
  assert.deepEqual((await recover(sql, (await sessionUser(cookie)).id, { action: "status" })).body, { userId: auth, isAdmin: true });
  await grant(false);
  assert.equal((await recover(sql, (await sessionUser(cookie)).id, { action: "import" })).status, 403);
  assert.equal((await post("sign-out", {}, cookie)).status, 200);
  assert.equal(await session(cookie), null);
  const login = await post("sign-in/email", credentials);
  assert.equal((await sessionUser(cookies(login))).id, auth);
  await grant(true);
});

test("invalid records, out-of-window boards, privilege columns and partial grids fail closed", async () => {
  const rows = grid(randomUUID());
  for (const file of [csv(rows.slice(1)), csv(rows, rows[0]), csv(rows).replaceAll("2026-01-01", "2026-02-01"),
    csv(rows).replace("email", "is_admin"), csv(rows).replace("Player", "Changed")]) {
    assert.equal((await recover(sql, auth, { action: "import", csv: file })).status, 400);
  }
});

test("preview writes nothing, imports link users safely and a repeat skips existing IDs", async () => {
  const id = randomUUID();
  const file = csv(grid(id), grid(randomUUID()), grid(randomUUID(), "Person@example.org"),
    grid(randomUUID(), "person@example.org"), grid(randomUUID(), "owner@example.com"));
  const preview = await recover(sql, auth, { action: "preview", csv: file });
  assert.ok("boards" in preview.body && preview.body.boards);
  assert.equal(preview.body.boards.length, 5);
  assert.deepEqual(await sql`SELECT id FROM bingo.boards`, []);
  const upload = () => recover(sql, auth, { action: "import", csv: file });
  const { body } = await upload();
  assert.ok("imported" in body);
  assert.equal(body.users, 3);
  assert.equal(body.imported, 5);
  assert.equal(body.cells, 125);
  const repeat = await upload();
  assert.ok("skipped" in repeat.body);
  assert.equal(repeat.body.skipped, 5);
  const [counts] = await sql`SELECT count(DISTINCT user_id)::int AS owners, count(password_hash)::int AS passwords FROM bingo.boards`;
  assert.deepEqual(counts, { owners: 4, passwords: 0 });
  assert.equal((await sql`SELECT * FROM bingo.users WHERE is_admin`).length, 1);
  const [cell] = await sql`SELECT text, is_correct FROM bingo.predictions WHERE board_id = ${id} AND position = 0`;
  assert.deepEqual(cell, { text: 'New, quoted "prediction"\nline', is_correct: true });
});

test("a prediction conflict rolls back the entire upload including users", async () => {
  const first = randomUUID();
  await recover(sql, auth, { action: "import", csv: csv(grid(randomUUID(), "", first)) });
  const id = randomUUID();
  const file = csv(grid(id), grid(randomUUID(), "", first));
  await assert.rejects(recover(sql, auth, { action: "import", csv: file }), { code: "23505" });
  assert.deepEqual(await sql`SELECT id FROM bingo.boards WHERE id = ${id}`, []);
  assert.deepEqual(await sql`SELECT id FROM bingo.users WHERE legacy_board_id = ${id}`, []);
});

test("both production domains accept local auth requests and reject unrelated origins", async () => {
  const domains = ["https://bingo.vargasjr.dev", "https://predictionbingo.vercel.app"];
  for (const baseURL of domains) {
    const service = createAuth(drizzle(db), baseURL, randomUUID() + randomUUID());
    const post = (origin: string, action: string, body: unknown, cookie = "") => service.handler(new Request(origin + "/api/auth/" + action, {
      method: "POST", headers: { "content-type": "application/json", origin, cookie }, body: JSON.stringify(body),
    }));
    const cookie = (response: Response) => response.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
    for (const origin of domains) {
      const credentials = { name: "Player", email: randomUUID() + "@example.org", password: randomUUID() };
      const signup = await post(origin, "sign-up/email", credentials);
      assert.equal(signup.status, 200, `Signup on ${origin} with base ${baseURL}`);
      assert.doesNotMatch(signup.headers.get("set-cookie") ?? "", /;\s*domain=/i);
      assert.match(signup.headers.get("set-cookie") ?? "", /;\s*secure/i);
      const session = await service.api.getSession({ headers: new Headers({ cookie: cookie(signup), host: new URL(origin).host }) });
      assert.ok(session);
      assert.equal(session.user.email, credentials.email);
      assert.equal((await post(origin, "sign-out", {}, cookie(signup))).status, 200);
      const login = await post(origin, "sign-in/email", credentials);
      assert.equal(login.status, 200);
      assert.equal((await post(origin, "sign-out", {}, cookie(login))).status, 200);
    }
    const rejected = await service.handler(new Request(baseURL + "/api/auth/sign-up/email", {
      method: "POST", headers: { "content-type": "application/json", origin: "https://another-project.vercel.app" },
      body: JSON.stringify({ name: "Player", email: "rejected@example.org", password: randomUUID() }),
    }));
    assert.equal(rejected.status, 403);
  }
});

test("admin directory includes empty accounts and only returns the selected user's scored boards", async () => {
  const [empty] = await sql<{id: string}>`INSERT INTO bingo.users (name, email)
    VALUES ('Empty', 'empty@example.org') RETURNING id`;
  const { body } = await recover(sql, auth, { action: "users" });
  assert.ok("users" in body && Array.isArray(body.users));
  assert.ok(body.users.some(u => u.id === empty.id && u.boardCount === 0));
  const detail = (id: string) => recover(sql, auth, { action: "userBoards", id });
  assert.equal((await detail("bad")).status, 400);
  assert.equal((await detail(randomUUID())).status, 404);
  assert.deepEqual((await detail(empty.id)).body, {
    user: { id: empty.id, name: "Empty", email: "empty@example.org" }, boards: [],
  });
  const owner = body.users.find(u => u.boardCount === 2);
  assert.ok(owner);
  const result = await detail(owner.id);
  assert.ok("user" in result.body && result.body.user);
  const expected = await sql<{ id: string }>`SELECT id FROM bingo.boards WHERE user_id = ${owner.id}`;
  assert.deepEqual(result.body.boards.map(b => b.id).sort(), expected.map(b => b.id).sort());
  assert.ok(result.body.boards.every(b => b.score === 1));
});
