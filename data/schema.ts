import { sql } from "drizzle-orm";
import {
  boolean, check, date, foreignKey, index, integer, json, pgSchema, text, timestamp, unique, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";

export const bingo = pgSchema("bingo");
const time = (name: string) => timestamp(name, { withTimezone: true });
const common = () => ({
  id: uuid("id").primaryKey().defaultRandom(),
  createdAt: time("created_at").notNull().defaultNow(),
  updatedAt: time("updated_at").notNull().defaultNow(),
});

export const seasonLocks = bingo.table("season_locks", {
  year: integer("year").primaryKey(),
  lockDate: date("lock_date").notNull(),
});

export const loginFields = () => ({
  ...common(),
  name: text("name").notNull(),
  email: text("email").unique("users_email_key"),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
});

export const user = bingo.table("users", {
  ...loginFields(),
  isAdmin: boolean("is_admin").notNull().default(false),
  importEmail: text("import_email").unique("users_import_email_key"),
  legacyBoardId: uuid("legacy_board_id").unique("users_legacy_board_id_key"),
}, t => [
  check("users_email_check", sql`${t.email} = lower(btrim(${t.email})) AND ${t.email} <> ''`),
  check("user_identity", sql`${t.email} IS NOT NULL OR ${t.importEmail} IS NOT NULL OR ${t.legacyBoardId} IS NOT NULL`),
]);

export const session = bingo.table("sessions", {
  ...common(),
  userId: uuid("user_id").notNull(),
  token: text("token").notNull().unique("sessions_token_key"),
  expiresAt: time("expires_at").notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
}, t => [
  foreignKey({ name: "sessions_user_id_fkey", columns: [t.userId], foreignColumns: [user.id] }).onDelete("cascade"),
  index("sessions_user_id_idx").on(t.userId),
]);

export const account = bingo.table("accounts", {
  ...common(),
  userId: uuid("user_id").notNull(),
  providerId: text("provider_id").notNull(),
  accountId: text("account_id").notNull(),
  password: text("password"),
  scope: text("scope"),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: time("access_token_expires_at"),
  refreshTokenExpiresAt: time("refresh_token_expires_at"),
}, t => [
  foreignKey({ name: "accounts_user_id_fkey", columns: [t.userId], foreignColumns: [user.id] }).onDelete("cascade"),
  index("accounts_user_id_idx").on(t.userId),
  unique("accounts_provider_id_account_id_key").on(t.providerId, t.accountId),
]);

export const verification = bingo.table("verifications", {
  ...common(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: time("expires_at").notNull(),
}, t => [index("verifications_identifier_idx").on(t.identifier)]);

export const boards = bingo.table("boards", {
  ...common(),
  name: text("name").notNull(),
  email: text("email"),
  year: integer("year").notNull(),
  userId: uuid("user_id"),
  passwordHash: text("password_hash"),
  sessionHash: text("session_hash"),
  sessionExpires: time("session_expires"),
  attempts: integer("attempts").notNull().default(0),
  attemptsUntil: time("attempts_until"),
}, t => [
  foreignKey({ name: "boards_user_id_fkey", columns: [t.userId], foreignColumns: [user.id] }),
  // Older imports may have multiple boards per owner. Anonymous boards remain unrestricted.
  uniqueIndex("boards_owner_season_key").on(t.userId, t.year).where(sql`${t.year} >= 2027`),
  index("boards_year_created_at_idx").on(t.year, t.createdAt.desc().nullsFirst()),
  check("boards_password_hash_check", sql`${t.passwordHash} ~ '^scrypt:[0-9a-f]{32}:[0-9a-f]{128}$'`),
]);

export const predictions = bingo.table("predictions", {
  ...common(),
  boardId: uuid("board_id").notNull(),
  position: integer("position").notNull(),
  text: text("text").notNull().default(""),
  isCorrect: boolean("is_correct").notNull().default(false),
  notes: text("notes"),
  rationale: text("rationale"),
  sourceUrl: text("source_url"),
  halfCredit: boolean("half_credit").notNull().default(false),
}, t => [
  foreignKey({ name: "predictions_board_id_fkey", columns: [t.boardId], foreignColumns: [boards.id] }).onDelete("cascade"),
  check("predictions_rationale_check", sql`${t.rationale} IS NULL OR length(btrim(${t.rationale})) > 0`),
  check("predictions_source_check", sql`${t.sourceUrl} IS NULL OR (${t.rationale} IS NOT NULL AND ${t.sourceUrl} ~* '^https?://')`),
  check("predictions_credit_check", sql`NOT (${t.isCorrect} AND ${t.halfCredit})`),
  check("predictions_position_check", sql`${t.position} BETWEEN 0 AND 24`),
  uniqueIndex("predictions_board_id_position_key").on(t.boardId, t.position),
]);

// Public reads must never include email, account IDs, passwords or session data.
export const publicBoards = bingo.view("public_boards", {
  id: uuid("id"), name: text("name"), year: integer("year"),
  createdAt: time("created_at"), updatedAt: time("updated_at"),
  editable: boolean("editable"), predictions: json("predictions"),
}).as(sql`
  SELECT b.id, b.name, b.year, b.created_at, b.updated_at,
    b.password_hash IS NOT NULL AS editable,
    (SELECT json_agg(json_build_object(
      'id', p.id, 'board_id', p.board_id, 'position', p.position,
      'text', p.text, 'notes', p.notes, 'is_correct', p.is_correct,
      'rationale', p.rationale, 'sourceUrl', p.source_url,
      'score', CASE WHEN p.is_correct THEN 1 WHEN p.half_credit THEN 0.5 ELSE 0 END
    ) ORDER BY p.position) FROM bingo.predictions p WHERE p.board_id = b.id) AS predictions
  FROM bingo.boards b
`);

export const serviceAccounts = bingo.table("service_accounts", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerId: uuid("owner_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  slot: integer("slot").notNull(),
  name: text("name").notNull(),
  avatar: integer("avatar").notNull(),
  keyHash: text("key_hash").notNull().unique(),
  suffix: text("suffix").notNull(),
  createdAt: time("created_at").notNull().defaultNow(),
}, t => [
  check("service_account_slot", sql`${t.slot} BETWEEN 1 AND 3`),
  uniqueIndex("service_account_owner_slot").on(t.ownerId, t.slot),
]);
