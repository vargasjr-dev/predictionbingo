import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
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
  const [grant] = await db.exec(await readFile("db/grant-admin.sql", "utf8"));
  auth = "Bearer " + grant.rows[0].admin_key;
  await db.exec(`
    CREATE ROLE bingo_app;
    GRANT USAGE ON SCHEMA bingo TO bingo_app;
    GRANT SELECT, INSERT, UPDATE ON bingo.boards, bingo.predictions TO bingo_app;
    GRANT SELECT, INSERT (name, email, legacy_board_id) ON bingo.users TO bingo_app;
    SET ROLE bingo_app;
  `);
});
after(() => db.close());

test("every action requires an active admin and the runtime cannot elevate users", async () => {
  await assert.rejects(db.exec("UPDATE bingo.users SET is_admin = true"), { code: "42501" });
  await db.exec("RESET ROLE; UPDATE bingo.users SET is_admin = false; SET ROLE bingo_app;");
  for (const action of ["login", "preview", "import"]) {
    for (const key of [undefined, auth, "Bearer " + "f".repeat(64)]) {
      assert.equal((await recover(sql, key, { action })).status, 403);
    }
  }
  await db.exec("RESET ROLE; UPDATE bingo.users SET is_admin = true; SET ROLE bingo_app;");
  assert.equal((await recover(sql, auth, { action: "login" })).status, 200);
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
    grid(randomUUID(), "person@example.org"), grid(randomUUID(), "replace-me@example.com"));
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
