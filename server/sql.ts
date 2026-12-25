import { neon } from "@neondatabase/serverless";
import { databaseUrl } from "./database-url.js";

// The API uses Neon and the integration tests use PGlite.
export type Sql = <Row>(parts: TemplateStringsArray, ...values: unknown[]) => Promise<Row[]>;

export function connectSql(): Sql {
  // Neon's tagged template returns untyped records. Each query specifies its projection.
  return neon(databaseUrl()) as Sql;
}
