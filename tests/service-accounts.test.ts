import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { pushDatabase } from "../scripts/db-push.js";
import { identifyService, manageServices } from "../server/service-accounts.js";
import type { Sql } from "../server/sql.js";

test("service keys are private, owner-scoped, limited to three and revocable", async t => {
  const pg = new PGlite();
  t.after(() => pg.close());
  await pushDatabase(drizzle(pg));
  const sql: Sql = async <T>(parts: TemplateStringsArray, ...args: unknown[]) => (await pg.sql<T>(parts, ...args)).rows;
  const [alice, bob] = await sql<{ id: string }>`
    INSERT INTO bingo.users (name,email) VALUES ('Alice','a@example.org'),('Bob','b@example.org') RETURNING id`;
  const create = { action: "create", name: "  Comet  " };
  assert.equal((await manageServices(sql, undefined, create)).status, 401);
  for (const bad of [{ name: " " }, { name: "x".repeat(61) }, { ownerId: bob.id }, { key: "chosen" }]) {
    assert.equal((await manageServices(sql, alice.id, { ...create, ...bad })).status, 400);
  }
  const results = await Promise.all(Array.from({ length: 5 }, () => manageServices(sql, alice.id, create)));
  assert.deepEqual(results.map(r => r.status).sort(), [201, 201, 201, 409, 409]);
  const first = results.find(r => r.status === 201)!.body;
  assert.ok("key" in first && first.key && first.account);
  const { key, account } = first;
  assert.equal(account.name, "Comet");
  assert.equal(account.suffix, key.slice(-6));
  assert.equal(typeof account.avatar, "number");
  const bearer = "Bearer " + key;
  assert.deepEqual(await identifyService(sql, bearer), { id: account.id, name: "Comet", avatar: account.avatar });
  assert.equal(await identifyService(sql, bearer.slice(0, -2)), null);
  const stored = await sql<{ key_hash: string }>`SELECT key_hash FROM bingo.service_accounts`;
  assert.equal(new Set(stored.map(s => s.key_hash)).size, 3);
  for (const row of stored) assert.match(row.key_hash, /^[0-9a-f]{64}$/);
  const list = await manageServices(sql, alice.id, { action: "list" });
  assert.ok("accounts" in list.body && list.body.accounts);
  assert.equal(list.body.accounts.length, 3);
  for (const row of list.body.accounts) assert.deepEqual(Object.keys(row).sort(), ["avatar", "createdAt", "id", "name", "suffix"]);
  assert.deepEqual((await manageServices(sql, bob.id, { action: "list" })).body, { accounts: [] });
  assert.equal((await manageServices(sql, bob.id, create)).status, 201);
  const revoke = { action: "revoke", id: account.id };
  assert.equal((await manageServices(sql, bob.id, revoke)).status, 404);
  assert.equal((await manageServices(sql, alice.id, revoke)).status, 200);
  assert.equal(await identifyService(sql, bearer), null);
  assert.equal((await manageServices(sql, alice.id, create)).status, 201);
  await sql`DELETE FROM bingo.users WHERE id = ${alice.id}`;
  assert.equal((await sql`SELECT id FROM bingo.service_accounts`).length, 1);
});
