import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { pushDatabase } from "../scripts/db-push.js";
import { manageServices } from "../server/service-accounts.js";
import { serviceBoards, type ServiceRequest } from "../server/service-boards.js";
import type { Sql } from "../server/sql.js";

test("prediction writes use the linked owner, open season and a stable 25-cell grid", async t => {
  const pg = new PGlite();
  t.after(() => pg.close());
  await pushDatabase(drizzle(pg));
  const sql: Sql = async <T>(parts: TemplateStringsArray, ...args: unknown[]) => (await pg.sql<T>(parts, ...args)).rows;
  const [alice, bob] = await sql<{ id: string }>`
    INSERT INTO bingo.users (name,email,is_admin) VALUES ('Alice','a@example.org',false),('Bob','b@example.org',true)
    RETURNING id`;
  await sql`INSERT INTO bingo.boards (name, year, user_id)
    VALUES ('Historic', 2026, ${alice.id}), ('Unlinked', 2027, NULL), ('Bob board', 2027, ${bob.id})`;
  async function key(owner: string) {
    const result = await manageServices(sql, owner, { action: "create", name: "test" });
    assert.ok("key" in result.body && result.body.account);
    return { authorization: "Bearer " + result.body.key, "content-type": "application/json" };
  }
  const headers = await key(alice.id);
  const otherKey = await key(alice.id);
  const admin = await key(bob.id);
  const start = Date.UTC(2026, 11, 26);
  const end = Date.UTC(2027, 0, 12);
  const call = (overrides: Partial<ServiceRequest> = {}, now = start) => serviceBoards(sql, "prediction",
    { method: "PUT", headers, query: { position: "0" }, body: { text: " First " }, ...overrides }, now);
  const clear = { method: "DELETE", body: undefined };
  assert.equal((await call({ headers: { cookie: "session=foo" } })).status, 401);
  assert.equal((await call({ headers: { authorization: headers.authorization } })).status, 415);
  for (const now of [start - 1, end, Date.UTC(2027, 6, 1)]) assert.equal((await call({}, now)).status, 403);
  for (const position of ["-1", "25", "02", "1.1", ["1", "2"]]) {
    assert.equal((await call({ query: { position } })).status, 400);
  }
  for (const body of [{ text: " " }, { text: "a".repeat(5001) }, { text: "x", score: 1 },
    { text: "x", notes: "a".repeat(5001) }, { text: "x", notes: 42 },
    { text: "x", year: 2026 }, { text: "x", userId: bob.id }]) assert.equal((await call({ body })).status, 400);
  assert.equal((await call({ ...clear, query: { position: "0", year: "2026" } })).status, 400);
  assert.equal((await call(clear)).status, 404);
  assert.equal((await sql`SELECT id FROM bingo.boards`).length, 3);

  const [first, last] = await Promise.all([call(), call({ headers: otherKey, query: { position: "24" }, body: { text: "Last" } })]);
  assert.ok("board_id" in first.body && "board_id" in last.body);
  assert.equal(first.body.board_id, last.body.board_id);
  assert.ok("text" in first.body && "text" in last.body);
  assert.equal(first.body.text, "First");
  assert.equal(last.body.text, "Last");
  const board = first.body.board_id;
  const cells = () => sql<{ id: string; text: string }>`
    SELECT id, text FROM bingo.predictions WHERE board_id = ${board} ORDER BY position`;
  const before = await cells();
  assert.equal(before.length, 25);
  assert.deepEqual(await sql`SELECT name, year, user_id FROM bingo.boards WHERE id = ${board}`,
    [{ name: "Alice", year: 2027, user_id: alice.id }]);
  assert.equal((await call({ headers: admin, body: { text: "Bob's prediction" } })).status, 200);
  assert.deepEqual(await cells(), before);
  const evidence = { rationale: "Partly true.", sourceUrl: "https://example.org" };
  await sql`UPDATE bingo.predictions SET half_credit = true, rationale = ${evidence.rationale},
    source_url = ${evidence.sourceUrl} WHERE id = ${before[0].id}`;
  const annotated = { ...first.body, ...evidence, score: 0.5, notes: "Baseline" };
  assert.deepEqual((await call({ body: { text: "First", notes: " Baseline " } })).body, annotated);
  assert.deepEqual((await call()).body, annotated);
  assert.deepEqual((await call({ body: { text: "First", notes: " " } })).body, { ...annotated, notes: null });
  await call({ body: { text: "First", notes: "Baseline" } });
  assert.deepEqual((await call({ body: { text: "Changed" } }, end - 1)).body, { ...first.body, text: "Changed" });
  assert.equal((await call(clear, end)).status, 403);
  await sql`UPDATE bingo.predictions SET notes = 'Source', rationale = 'Incorrect' WHERE id = ${before[0].id}`;
  assert.deepEqual((await call(clear)).body, { ...first.body, text: "" });
  assert.deepEqual(await cells(), [{ id: before[0].id, text: "" }, ...before.slice(1)]);
  await sql`INSERT INTO bingo.season_locks VALUES (2027, '2027-01-14')`;
  assert.equal((await call({}, end)).status, 200);
  assert.equal((await call(clear, Date.UTC(2027, 0, 15))).status, 403);
  assert.equal((await call({}, Date.UTC(2027, 11, 26))).status, 200);
  assert.deepEqual(await sql`SELECT year FROM bingo.boards WHERE user_id = ${alice.id} ORDER BY year`,
    [{ year: 2026 }, { year: 2027 }, { year: 2028 }]);
  await sql`DELETE FROM bingo.service_accounts WHERE owner_id = ${alice.id}`;
  assert.equal((await call()).status, 401);
});
