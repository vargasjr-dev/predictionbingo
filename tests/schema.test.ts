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
    INSERT INTO bingo.boards (name, year) VALUES ('Player', 2027);
    ALTER TABLE bingo.boards DROP COLUMN user_id;
    DROP TABLE bingo.service_accounts, bingo.sessions, bingo.accounts, bingo.verifications, bingo.users;
  `);
  assert.ok(await pushDatabase(db));
  await pg.exec(`
    INSERT INTO bingo.users (name, email, is_admin) VALUES ('Owner', 'owner@example.org', true);
    UPDATE bingo.boards SET user_id = (SELECT id FROM bingo.users);
  `);
  assert.equal(await pushDatabase(db), 0);
  assert.deepEqual((await pg.query(`
    SELECT b.name, u.is_admin FROM bingo.boards b JOIN bingo.users u ON u.id = b.user_id
  `)).rows, [{ name: "Player", is_admin: true }]);
  assert.deepEqual((await pg.query("SELECT * FROM other.boards")).rows, [{ id: 1 }]);
  assert.deepEqual((await pg.query("SELECT * FROM public.users")).rows, [{ id: 2 }]);

  await pg.exec("ALTER TABLE bingo.users ADD COLUMN admin_key_hash text");
  await assert.rejects(pushDatabase(db), /Retire legacy admin keys/);
});
