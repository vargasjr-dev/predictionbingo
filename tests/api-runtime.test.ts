import assert from "node:assert/strict";
import { test } from "node:test";
import signIn from "../api/auth/sign-in/email.js";
import signUp from "../api/auth/sign-up/email.js";
import signOut from "../api/auth/sign-out.js";
import admin from "../api/admin.js";
import boards from "../api/boards.js";
import services from "../api/service-accounts.js";

import list from "../api/service/boards.js";
import get from "../api/service/boards/[id].js";
import adminList from "../api/service/admin/boards.js";
import adminGet from "../api/service/admin/boards/[id].js";
import prediction from "../api/service/predictions/[position].js";
import score from "../api/service/admin/predictions/[id].js";

test("compiled API routes export callable handlers", () => {
  for (const handler of [signIn, signUp, signOut, admin, boards, services, list, get, adminList, adminGet, score, prediction]) {
    assert.equal(typeof handler, "function");
  }
});

test("public OpenAPI describes only the authenticated owner operations", async () => {
  const { readFile } = await import("node:fs/promises");
  const json = await readFile("public/openapi.json", "utf8");
  assert.doesNotMatch(json, /admin|bingo_sk_/i);
  const spec = JSON.parse(json);
  assert.equal(spec.components.securitySchemes.serviceKey.scheme, "bearer");
  assert.deepEqual(spec.security, [{ serviceKey: [] }]);
  assert.deepEqual(Object.entries(spec.paths).flatMap(([path, ops]) =>
    Object.keys(ops as object).filter(key => key !== "parameters").map(key => key + " " + path)
  ).sort(), [
    "delete /api/service/predictions/{position}",
    "get /api/service-accounts",
    "get /api/service/boards",
    "get /api/service/boards/{id}",
    "put /api/service/predictions/{position}",
  ]);
});
