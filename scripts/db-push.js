import { createRequire } from "node:module";
import { Client } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { sql } from "drizzle-orm";
import * as schema from "../data/schema.js";
import config from "../drizzle.config.ts";
import { databaseUrl } from "../server/database-url.js";

const { pushSchema } = createRequire(import.meta.url)("drizzle-kit/api");

export async function pushDatabase(db) {
  return db.transaction(async tx => {
    const legacy = await tx.execute(sql`
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'bingo' AND table_name = 'users' AND column_name = 'admin_key_hash'
    `);
    if (legacy.rows.length) throw new Error("Retire legacy admin keys before enabling Better Auth.");
    const plan = await pushSchema(schema, tx, config.schemaFilter);
    if (plan.hasDataLoss || plan.statementsToExecute.some(s => /\b(DROP\s+(TABLE|COLUMN|SCHEMA)|TRUNCATE)\b/i.test(s))) {
      throw new Error("Refusing destructive schema push. Review the schema diff.");
    }
    await plan.apply();
    return plan.statementsToExecute.length;
  });
}

if (import.meta.main) {
  const client = new Client({ connectionString: databaseUrl() });
  await client.connect();
  try {
    const count = await pushDatabase(drizzle(client));
    console.log(`Applied ${count} Drizzle statements to bingo.`);
  } finally {
    await client.end();
  }
}
