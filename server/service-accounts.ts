import { createHash, randomBytes, randomInt } from "node:crypto";
import { z } from "zod";
import { accountLimit, type ServiceAccount } from "../src/lib/service-accounts.js";
import type { Sql } from "./sql.js";

const request = z.discriminatedUnion("action", [
  z.object({ action: z.literal("list") }).strict(),
  z.object({ action: z.literal("create"), name: z.string().trim().min(1).max(60) }).strict(),
  z.object({ action: z.literal("revoke"), id: z.string().uuid() }).strict(),
]);

const digest = (key: string) => createHash("sha256").update(key).digest("hex");

export async function authenticateService(sql: Sql, authorization?: string) {
  const key = /^Bearer (bingo_sk_[A-Za-z0-9_-]{43})$/i.exec(authorization ?? "")?.[1];
  if (!key) return null;
  const [account] = await sql<Pick<ServiceAccount, "id" | "name" | "avatar"> & { ownerId: string; isAdmin: boolean }>`
    SELECT s.id, s.name, s.avatar, s.owner_id AS "ownerId", u.is_admin AS "isAdmin"
    FROM bingo.service_accounts s JOIN bingo.users u ON u.id = s.owner_id
    WHERE s.key_hash = ${digest(key)}`;
  return account ?? null;
}

export async function identifyService(sql: Sql, authorization?: string) {
  const service = await authenticateService(sql, authorization);
  if (!service) return null;
  const { id, name, avatar } = service;
  return { id, name, avatar };
}

export async function manageServices(sql: Sql, owner: string | undefined, input: unknown) {
  if (!owner) return { status: 401, body: { error: "Please sign in." } };
  const parsed = request.safeParse(input);
  if (!parsed.success) return { status: 400, body: { error: "Invalid service account request." } };
  const data = parsed.data;
  if (data.action === "list") {
    const accounts = await sql<ServiceAccount>`
      SELECT id, name, avatar, suffix, created_at AS "createdAt"
      FROM bingo.service_accounts WHERE owner_id = ${owner} ORDER BY created_at`;
    return { status: 200, body: { accounts } };
  }
  if (data.action === "revoke") {
    const [removed] = await sql<{ id: string }>`
      DELETE FROM bingo.service_accounts WHERE owner_id = ${owner} AND id = ${data.id} RETURNING id`;
    return removed ? { status: 200, body: removed } : { status: 404, body: { error: "Account not found." } };
  }

  const key = "bingo_sk_" + randomBytes(32).toString("base64url");
  const hash = digest(key);
  const avatar = randomInt(1 << 24);
  // A unique owner/slot pair makes the limit atomic even across concurrent requests.
  for (let slot = 1; slot <= accountLimit; slot++) {
    const [account] = await sql<ServiceAccount>`
      INSERT INTO bingo.service_accounts (owner_id, slot, name, avatar, key_hash, suffix)
      VALUES (${owner}, ${slot}, ${data.name}, ${avatar}, ${hash}, ${key.slice(-6)})
      ON CONFLICT (owner_id, slot) DO NOTHING
      RETURNING id, name, avatar, suffix, created_at AS "createdAt"`;
    if (account) return { status: 201, body: { account, key } };
  }
  return { status: 409, body: { error: "Revoke a service account before creating another." } };
}
