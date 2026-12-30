import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { pushDatabase } from "../scripts/db-push.js";

test("push initializes only bingo, upgrades boards and preserves admin grants on repeat", async t => {
  const pg = new PGlite();
  t.after(() => pg.close());
  const db = drizzle(pg);
  await pg.exec(`
    CREATE SCHEMA other;
    CREATE TABLE other.boards (id int);
    INSERT INTO other.boards VALUES (1);
    CREATE TABLE public.users (id int);
    INSERT INTO public.users VALUES (2);
  `);
  assert.ok(await pushDatabase(db));
  await pg.exec(`
    INSERT INTO bingo.boards (id, name, year) VALUES ('32c584e4-6109-4578-8d4e-604cf38bf421', 'Player', 2027);
    -- Simulate the previous view and a full-credit prediction before half credit existed.
    CREATE OR REPLACE VIEW bingo.public_boards AS
      SELECT id, name, year, created_at, updated_at, false AS editable, NULL::json AS predictions
      FROM bingo.boards;
    ALTER TABLE bingo.predictions DROP COLUMN notes, DROP COLUMN half_credit, DROP COLUMN rationale, DROP COLUMN source_url;
    INSERT INTO bingo.predictions (board_id, position, is_correct) SELECT id, 0, true FROM bingo.boards;
    INSERT INTO bingo.predictions (id, board_id, position, text)
      SELECT '2bb8b34f-16e7-4215-86f2-8124ceed5009', id, 18, 'US datacenters self-generate 8GW' FROM bingo.boards;
    ALTER TABLE bingo.boards DROP COLUMN user_id;
    DROP TABLE bingo.service_accounts, bingo.sessions, bingo.accounts, bingo.verifications, bingo.users;
  `);
  assert.ok(await pushDatabase(db));
  const readNotes = async () => (await pg.query<{ notes: string }>(
    "SELECT predictions->1->>'notes' AS notes FROM bingo.public_boards")).rows[0].notes;
  assert.match(await readNotes(), /cleanview.co/);
  await pg.exec(`
    UPDATE bingo.predictions SET notes = NULL;
    INSERT INTO bingo.users (name, email, is_admin) VALUES ('Owner', 'owner@example.org', true);
    UPDATE bingo.boards SET user_id = (SELECT id FROM bingo.users);
  `);
  assert.equal(await pushDatabase(db), 0);
  assert.equal(await readNotes(), null);
  assert.deepEqual((await pg.query("SELECT predictions->0->'score' AS score FROM bingo.public_boards")).rows,
    [{ score: 1 }]);
  assert.deepEqual((await pg.query(`
    SELECT b.name, u.is_admin FROM bingo.boards b JOIN bingo.users u ON u.id = b.user_id
  `)).rows, [{ name: "Player", is_admin: true }]);
  assert.deepEqual((await pg.query("SELECT * FROM other.boards")).rows, [{ id: 1 }]);
  assert.deepEqual((await pg.query("SELECT * FROM public.users")).rows, [{ id: 2 }]);

  await pg.exec("ALTER TABLE bingo.users ADD COLUMN admin_key_hash text");
  await assert.rejects(pushDatabase(db), /Retire legacy admin keys/);
});
