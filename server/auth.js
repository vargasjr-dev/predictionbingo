import { databaseUrl } from "./database-url.js";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { toNodeHandler } from "better-auth/node";
import { drizzle } from "drizzle-orm/neon-http";
import { boolean, pgSchema, text, timestamp, uuid } from "drizzle-orm/pg-core";

const bingo = pgSchema("bingo");
const time = name => timestamp(name, { withTimezone: true });
const common = () => ({
  id: uuid("id").primaryKey().defaultRandom(),
  createdAt: time("created_at").notNull(),
  updatedAt: time("updated_at").notNull(),
});

// Deliberately exclude is_admin and all recovery-only fields from Better Auth.
const user = bingo.table("users", {
  ...common(), name: text("name").notNull(), email: text("email").unique(),
  emailVerified: boolean("email_verified").notNull(), image: text("image"),
});
const session = bingo.table("sessions", {
  ...common(), userId: uuid("user_id").notNull(), token: text("token").notNull().unique(),
  expiresAt: time("expires_at").notNull(), ipAddress: text("ip_address"), userAgent: text("user_agent"),
});
const account = bingo.table("accounts", {
  ...common(), userId: uuid("user_id").notNull(), providerId: text("provider_id").notNull(),
  accountId: text("account_id").notNull(), password: text("password"), scope: text("scope"),
  accessToken: text("access_token"), refreshToken: text("refresh_token"), idToken: text("id_token"),
  accessTokenExpiresAt: time("access_token_expires_at"), refreshTokenExpiresAt: time("refresh_token_expires_at"),
});
const verification = bingo.table("verifications", {
  ...common(), identifier: text("identifier").notNull(), value: text("value").notNull(),
  expiresAt: time("expires_at").notNull(),
});

const productionHosts = ["bingo.vargasjr.dev", "predictionbingo.vercel.app"];

export function createAuth(db, baseURL, secret) {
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

let instance;
export function getAuth() {
  if (!instance) {
    const { BETTER_AUTH_SECRET, BETTER_AUTH_URL } = process.env;
    if (!BETTER_AUTH_SECRET || BETTER_AUTH_SECRET.length < 32) throw new Error("Configure BETTER_AUTH_SECRET");
    instance = createAuth(drizzle(databaseUrl()),
      process.env.VERCEL_ENV === "production" ? undefined : BETTER_AUTH_URL, BETTER_AUTH_SECRET);
  }
  return instance;
}

export default async function authHandler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  return toNodeHandler(getAuth())(req, res);
}
