import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { Client } from "@neondatabase/serverless";

const directory = new URL("../db/migrations/", import.meta.url);

export async function migrate(db, folder = directory) {
  const files = (await readdir(folder)).filter(name => name.endsWith(".sql")).sort();
  if (!files.length || files.some(name => !/^\d{3}_[a-z0-9_]+\.sql$/.test(name))) {
    throw new Error("Expected numbered SQL files in db/migrations");
  }
  const applied = [];
  await db.query("BEGIN");
  try {
    await db.query("SET LOCAL lock_timeout = '30s'");
    await db.query("SELECT pg_advisory_xact_lock(hashtext('predictionbingo.migrations'))");
    await db.query("CREATE SCHEMA IF NOT EXISTS bingo");
    await db.query(`CREATE TABLE IF NOT EXISTS bingo.schema_migrations (
      name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now()
    )`);
    const { rows } = await db.query("SELECT name, checksum FROM bingo.schema_migrations ORDER BY name");
    if (rows.some((row, i) => row.name !== files[i])) {
      throw new Error("Migration history diverged. Append new files without renaming or reordering applied migrations.");
    }
    for (const [i, name] of files.entries()) {
      const sql = await readFile(new URL(name, folder), "utf8");
      const checksum = createHash("sha256").update(sql).digest("hex");
      if (rows[i]) {
        if (rows[i].checksum !== checksum) throw new Error(`Applied migration changed: ${name}`);
        continue;
      }
      await db.exec(sql);
      await db.query("INSERT INTO bingo.schema_migrations (name, checksum) VALUES ($1, $2)", [name, checksum]);
      applied.push(name);
    }
    await db.query("COMMIT");
    return applied;
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  }
}

async function main() {
  const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!connectionString) throw new Error("Set DATABASE_URL or POSTGRES_URL for the production Neon database.");
  const client = new Client({ connectionString });
  await client.connect();
  try {
    // Simple queries support SQL files containing multiple statements.
    const applied = await migrate({
      query: (text, values) => client.query(text, values),
      exec: text => client.query(text),
    });
    console.log(applied.length ? `Applied ${applied.join(", ")}` : "Bingo schema is current.");
  } finally {
    await client.end();
  }
}

if (import.meta.main) await main();
