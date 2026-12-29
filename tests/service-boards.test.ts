import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { pushDatabase } from "../scripts/db-push.js";
import { manageServices } from "../server/service-accounts.js";
import { serviceBoards } from "../server/service-boards.js";
import type { Sql } from "../server/sql.js";
import type { BingoBoard } from "../src/types/bingo.js";

test("service boards enforce ownership, current admin grants and discrete scores", async t => {
  const pg = new PGlite();
  t.after(() => pg.close());
  await pushDatabase(drizzle(pg));
  const sql: Sql = async <T>(parts: TemplateStringsArray, ...args: unknown[]) => (await pg.sql<T>(parts, ...args)).rows;
  const [user, other] = await sql<{ id: string }>`
    INSERT INTO bingo.users (name,email) VALUES ('Player','a@example.org'),('Other','b@example.org') RETURNING id`;
  const [mine, older, theirs, anonymous] = await sql<{ id: string }>`
    INSERT INTO bingo.boards (name,year,user_id,email) VALUES
      ('Mine',2027,${user.id},null),('Older',2026,${user.id},null),
      ('Other',2027,${other.id},'a@example.org'),('Anonymous',2027,null,null) RETURNING id`;
  const [cell] = await sql<{ id: string }>`
    INSERT INTO bingo.predictions (board_id,position,is_correct) VALUES (${theirs.id},0,true) RETURNING id`;
  const created = (await manageServices(sql, user.id, { action: "create", name: "Test" })).body;
  assert.ok("key" in created && created.account);
  const headers = { authorization: "Bearer " + created.key, "content-type": "application/json" };
  const call = (route: Parameters<typeof serviceBoards>[1], query = {}, body?: unknown) =>
    serviceBoards(sql, route, { headers, query, body });
  const rationale = "The official result confirms the outcome.";
  const sourceUrl = "https://example.org/results";
  const score = (value: unknown) => call("score", cell, { score: value, rationale });
  const ids = async (admin = false) => {
    const { body } = admin ? await call("adminList", { year: "2027" }) : await call("list");
    assert.ok(Array.isArray(body));
    return body.map(b => b.id);
  };
  assert.equal((await serviceBoards(sql, "score", { headers: { cookie: "session=x" }, query: cell })).status, 401);
  assert.deepEqual(await ids(), [mine.id, older.id]);
  assert.equal((await call("get", mine)).status, 200);
  assert.equal((await call("get", theirs)).status, 404);
  assert.equal((await call("adminGet", theirs)).status, 403);
  assert.equal((await call("adminList", { year: "2027" })).status, 403);
  assert.equal((await score(0)).status, 403);
  await sql`UPDATE bingo.users SET is_admin = true WHERE id = ${user.id}`;
  assert.deepEqual(new Set(await ids(true)), new Set([mine.id, theirs.id, anonymous.id]));
  assert.equal((await call("get", theirs)).status, 404);
  for (const year of [undefined, "2025", "2027x", ["2027"]]) {
    assert.equal((await call("adminList", { year })).status, 400);
  }
  assert.equal((await call("adminGet", { id: "bad" })).status, 400);
  assert.equal((await call("score", mine, { score: 1, rationale })).status, 404);
  for (const value of [null, false, "1", -1, 0.25, 2]) assert.equal((await score(value)).status, 400);
  const read = async () => {
    const { body } = await call("adminGet", theirs);
    assert.ok(!("email" in body || "user_id" in body || "session_hash" in body));
    return (body as BingoBoard).predictions![0];
  };
  assert.equal((await read()).score, 1);
  assert.equal((await read()).rationale, null);
  for (const body of [{}, { rationale: "   " }, { rationale: 123 }, { rationale: "x".repeat(5001) },
    ...["javascript:alert(1)", "file:///etc/passwd", "https://user:pass@example.org", "bad url"].map(sourceUrl => ({ rationale, sourceUrl }))]) {
    assert.equal((await call("score", cell, { score: 0, ...body })).status, 400);
  }
  assert.equal((await read()).score, 1);
  for (const value of [0.5, 0, 1]) {
    const evidence = { score: value, rationale, sourceUrl };
    assert.equal((await call("score", cell, { ...evidence, rationale: "  " + rationale })).status, 200);
    const linked = await read();
    assert.equal(linked.rationale, rationale);
    assert.equal(linked.sourceUrl, sourceUrl);
    assert.deepEqual((await score(value)).body, { id: cell.id, board_id: theirs.id, score: value, rationale, sourceUrl: null });
    const saved = await read();
    assert.equal(saved.score, value);
    assert.equal(saved.rationale, rationale);
    assert.equal(saved.sourceUrl, null);
    assert.equal(saved.is_correct, value === 1);
  }
  await sql`UPDATE bingo.users SET is_admin = false WHERE id = ${user.id}`;
  assert.equal((await score(0)).status, 403);
  await manageServices(sql, user.id, { action: "revoke", id: created.account.id });
  assert.equal((await call("list")).status, 401);
});
