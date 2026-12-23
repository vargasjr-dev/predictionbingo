import { after, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { migrate } from "../scripts/migrate.js";

const db = new PGlite();
const baseline = ["001_boards.sql", "002_auth.sql"];
beforeEach(async () => db.exec("DROP SCHEMA IF EXISTS bingo CASCADE"));
after(() => db.close());

async function boardsOnly() {
  await db.exec("CREATE SCHEMA bingo");
  await db.exec(await readFile("db/migrations/001_boards.sql", "utf8"));
  await db.exec("INSERT INTO bingo.boards (name, year) VALUES ('Existing board', 2026)");
}

test("a boards-only installation gains auth without losing boards", async () => {
  await boardsOnly();
  assert.deepEqual((await migrate(db)).slice(0, 2), baseline);
  assert.deepEqual((await db.query("SELECT name FROM bingo.public_boards")).rows, [{ name: "Existing board" }]);
  await db.query("SELECT email_verified FROM bingo.users");
  assert.deepEqual(await migrate(db), []);
});

test("adopting untracked Better Auth tables preserves accounts, sessions and admin access", async () => {
  await boardsOnly();
  await db.exec(await readFile("db/migrations/002_auth.sql", "utf8"));
  await db.exec(`
    INSERT INTO bingo.users (name, email, is_admin) VALUES ('Owner', 'owner@example.org', true);
    INSERT INTO bingo.sessions (user_id, token, expires_at) SELECT id, 'active', now() FROM bingo.users;
  `);
  assert.deepEqual((await migrate(db)).slice(0, 2), baseline);
  assert.deepEqual(await migrate(db), []);
  const { rows } = await db.query("SELECT email, is_admin FROM bingo.users JOIN bingo.sessions ON user_id = users.id");
  assert.deepEqual(rows, [{ email: "owner@example.org", is_admin: true }]);
});

test("old admin-key contacts cannot become login identities", async () => {
  await boardsOnly();
  await db.exec(`
    CREATE TABLE bingo.users (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, email text UNIQUE,
      legacy_board_id uuid UNIQUE, is_admin boolean DEFAULT false, admin_key_hash text,
      created_at timestamptz DEFAULT now(), CHECK (email IS NOT NULL OR legacy_board_id IS NOT NULL)
    );
    INSERT INTO bingo.users (name, email, is_admin) VALUES ('Old', 'old@example.org', true);
  `);
  await migrate(db);
  const { rows } = await db.query("SELECT email, import_email, is_admin FROM bingo.users");
  assert.deepEqual(rows, [{ email: null, import_email: "old@example.org", is_admin: false }]);
});

test("a failed migration rolls back schema and history, and applied SQL is immutable", async t => {
  const dir = await mkdtemp(join(tmpdir(), "bingo-migrations-"));
  t.after(() => rm(dir, { recursive: true }));
  const folder = pathToFileURL(dir + "/");
  const file = join(dir, "001_test.sql");
  await writeFile(file, "CREATE TABLE bingo.sample (id int); SELECT 1/0;");
  await assert.rejects(migrate(db, folder), { code: "22012" });
  assert.equal((await db.query("SELECT to_regnamespace('bingo') AS schema")).rows[0].schema, null);
  await writeFile(file, "CREATE TABLE bingo.sample (id int);");
  assert.deepEqual(await migrate(db, folder), ["001_test.sql"]);
  await writeFile(file, "SELECT 1;");
  await assert.rejects(migrate(db, folder), /Applied migration changed/);
});
