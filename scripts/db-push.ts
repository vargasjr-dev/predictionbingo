import { getViewConfig } from "drizzle-orm/pg-core";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { Client } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { sql } from "drizzle-orm";
import * as schema from "../data/schema.ts";
import config from "../drizzle.config.ts";
import { databaseUrl } from "../server/database-url.ts";

const { pushSchema }: typeof import("drizzle-kit/api") = createRequire(import.meta.url)("drizzle-kit/api");

export async function pushDatabase(db: Parameters<typeof pushSchema>[1]) {
  return db.transaction(async tx => {
    const legacy = await tx.execute(sql`
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'bingo' AND table_name = 'users' AND column_name = 'admin_key_hash'
    `);
    if (legacy.rows.length) throw new Error("Retire legacy admin keys before enabling Better Auth.");
    if (!Array.isArray(config.schemaFilter) || !config.schemaFilter.length) throw new Error("Missing schema filter.");
    const plan = await pushSchema(schema, tx, config.schemaFilter);
    if (plan.hasDataLoss || plan.statementsToExecute.some(s => /\b(DROP\s+(TABLE|COLUMN|SCHEMA)|TRUNCATE)\b/i.test(s))) {
      throw new Error("Refusing destructive schema push. Review the schema diff.");
    }
    await plan.apply();
    // Follow the existing runtime role's board write privileges on split-role deployments.
    await tx.execute(sql`DO $$ BEGIN
      IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'bingo_app') THEN
        IF has_table_privilege('bingo_app', 'bingo.boards', 'UPDATE') THEN
          GRANT SELECT, INSERT, UPDATE ON bingo.season_locks TO bingo_app;
        END IF;
      END IF;
    END $$`);
    // Drizzle push skips changed view definitions. Replace in place to retain grants.
    const { query } = getViewConfig(schema.publicBoards);
    if (!query) throw new Error("Missing public board view definition.");
    await tx.execute(sql`CREATE OR REPLACE VIEW bingo.public_boards AS ${query}`);
    return plan.statementsToExecute.length;
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const client = new Client({ connectionString: databaseUrl() });
  await client.connect();
  try {
    const count = await pushDatabase(drizzle(client));
    console.log(`Applied ${count} Drizzle statements to bingo.`);
  } finally {
    await client.end();
  }
}
