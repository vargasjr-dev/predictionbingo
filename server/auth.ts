import type { IncomingMessage, ServerResponse } from "node:http";
import { databaseUrl } from "./database-url.js";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { toNodeHandler } from "better-auth/node";
import { drizzle } from "drizzle-orm/neon-http";
import { account, bingo, loginFields, session, verification } from "../data/schema.js";

// Keep admin and recovery columns outside Better Auth's writable model.
const user = bingo.table("users", loginFields());

const productionHosts = ["bingo.vargasjr.dev", "predictionbingo.vercel.app"];

export function createAuth(db: Parameters<typeof drizzleAdapter>[0], baseURL: string | undefined, secret: string) {
  // Resolve the origin per request, even when a warm function serves both domains.
  const production = !baseURL || productionHosts.includes(new URL(baseURL).hostname);
  return betterAuth({
    appName: "Prediction Bingo",
    baseURL: production ? { allowedHosts: productionHosts, protocol: "https" } : baseURL,
    secret,
    database: drizzleAdapter(db, { provider: "pg", schema: { user, session, account, verification } }),
    advanced: { database: { generateId: "uuid" }, cookiePrefix: "bingo" },
    emailAndPassword: { enabled: true, minPasswordLength: 12 },
  });
}

let instance: ReturnType<typeof createAuth> | undefined;
export function getAuth() {
  if (!instance) {
    const { BETTER_AUTH_SECRET, BETTER_AUTH_URL } = process.env;
    if (!BETTER_AUTH_SECRET || BETTER_AUTH_SECRET.length < 32) throw new Error("Configure BETTER_AUTH_SECRET");
    instance = createAuth(drizzle(databaseUrl()),
      process.env.VERCEL_ENV === "production" ? undefined : BETTER_AUTH_URL, BETTER_AUTH_SECRET);
  }
  return instance;
}

export default async function authHandler(req: IncomingMessage, res: ServerResponse) {
  res.setHeader("Cache-Control", "private, no-store");
  return toNodeHandler(getAuth())(req, res);
}
