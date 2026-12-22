import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { createAuth } from "../server/auth.js";
import { recover } from "../server/recovery.js";

const db = new PGlite();
const sql = async (parts, ...args) => (await db.sql(parts, ...args)).rows;
const header = "board_id,name,email,year,board_created_at,board_updated_at,prediction_id,position,text,is_correct,created_at,updated_at";
const timestamp = "2026-01-01T12:00:00+00:00";
const csv = (...rows) => [header, ...rows.flat()].join("\r\n");
function grid(id, email = "", first = randomUUID()) {
  return Array.from({ length: 25 }, (_, i) => [
    id, "Player", email, 2026, timestamp, timestamp, i ? randomUUID() : first, i,
    i ? "" : '"New, quoted ""prediction""\nline"', i === 0, timestamp, timestamp,
  ].join(","));
}

let auth;
before(async () => {
  for (const file of ["schema", "admin"]) await db.exec(await readFile(`db/${file}.sql`, "utf8"));
  await db.exec(`
    CREATE ROLE bingo_app;
    GRANT USAGE ON SCHEMA bingo TO bingo_app;
    GRANT SELECT, INSERT, UPDATE ON bingo.boards, bingo.predictions TO bingo_app;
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
  const post = (path, body, cookie = "") => service.handler(new Request(origin + "/api/auth/" + path, {
    method: "POST", headers: { "content-type": "application/json", cookie, origin }, body: JSON.stringify(body),
  }));
  const cookies = response => response.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
  const session = cookie => service.api.getSession({ headers: new Headers({ cookie }) });

  const signup = await post("sign-up/email", { ...credentials, name: "Owner", is_admin: true, isAdmin: true });
  assert.equal(signup.status, 200);
  const cookie = cookies(signup);
  const { user } = await session(cookie);
  auth = user.id;
  assert.equal((await recover(sql, auth, { action: "status" })).body.isAdmin, false);
  await assert.rejects(db.exec("UPDATE bingo.users SET is_admin = true"), { code: "42501" });
  for (const action of ["preview", "import"]) {
    assert.equal((await recover(sql, null, { action })).status, 401);
    assert.equal((await recover(sql, auth, { action })).status, 403);
  }
  async function grant(value) {
    await db.exec("RESET ROLE");
    await sql`UPDATE bingo.users SET is_admin = ${value} WHERE id = ${auth}`;
    await db.exec("SET ROLE bingo_app");
  }
  await grant(true);
  assert.equal((await recover(sql, (await session(cookie)).user.id, { action: "status" })).body.isAdmin, true);
  await grant(false);
  assert.equal((await recover(sql, (await session(cookie)).user.id, { action: "import" })).status, 403);
  assert.equal((await post("sign-out", {}, cookie)).status, 200);
  assert.equal(await session(cookie), null);
  const login = await post("sign-in/email", credentials);
  assert.equal((await session(cookies(login))).user.id, auth);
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
  assert.equal(preview.body.boards.length, 5);
  assert.deepEqual(await sql`SELECT id FROM bingo.boards`, []);
  const upload = () => recover(sql, auth, { action: "import", csv: file });
  const { body } = await upload();
  assert.equal(body.users, 3);
  assert.equal(body.imported, 5);
  assert.equal(body.cells, 125);
  assert.equal((await upload()).body.skipped, 5);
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
    const post = (origin, action, body, cookie = "") => service.handler(new Request(origin + "/api/auth/" + action, {
      method: "POST", headers: { "content-type": "application/json", origin, cookie }, body: JSON.stringify(body),
    }));
    const cookie = response => response.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
    for (const origin of domains) {
      const credentials = { name: "Player", email: randomUUID() + "@example.org", password: randomUUID() };
      const signup = await post(origin, "sign-up/email", credentials);
      assert.equal(signup.status, 200, `Signup on ${origin} with base ${baseURL}`);
      assert.doesNotMatch(signup.headers.get("set-cookie"), /;\s*domain=/i);
      assert.match(signup.headers.get("set-cookie"), /;\s*secure/i);
      const session = await service.api.getSession({ headers: new Headers({ cookie: cookie(signup), host: new URL(origin).host }) });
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
