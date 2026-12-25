import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./data/schema.ts",
  schemaFilter: ["bingo"],
  dbCredentials: { url: process.env.DATABASE_URL! },
});
