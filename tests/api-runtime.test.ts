import assert from "node:assert/strict";
import { test } from "node:test";
import signIn from "../api/auth/sign-in/email.js";
import signUp from "../api/auth/sign-up/email.js";
import signOut from "../api/auth/sign-out.js";
import admin from "../api/admin.js";

test("compiled auth and admin routes export callable handlers", () => {
  for (const handler of [signIn, signUp, signOut, admin]) {
    assert.equal(typeof handler, "function");
  }
});
