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
import score from "../api/service/admin/predictions/[id].js";

test("compiled API routes export callable handlers", () => {
  for (const handler of [signIn, signUp, signOut, admin, boards, services, list, get, adminList, adminGet, score]) {
    assert.equal(typeof handler, "function");
  }
});
