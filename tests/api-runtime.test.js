import { execFileSync } from "node:child_process";
import { test } from "node:test";

test("auth and admin entrypoints load without TypeScript source files", () => {
  // Vercel emits .js for .ts dependencies but leaves imports in .js callers unchanged.
  execFileSync(process.execPath, ["--no-experimental-strip-types", "--input-type=module", "-e", `
    import "./api/auth/sign-in/email.js";
    import "./api/auth/sign-up/email.js";
    import "./api/auth/sign-out.js";
    import "./api/admin.js";
  `], { cwd: new URL("../", import.meta.url) });
});
