-- Run once as schema owner after schema.sql, with or without the previous admin-key setup.
BEGIN;
CREATE TABLE IF NOT EXISTS bingo.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text UNIQUE CHECK (email = lower(btrim(email)) AND email <> ''),
  legacy_board_id uuid UNIQUE,
  is_admin boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE bingo.boards ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES bingo.users(id);
ALTER TABLE bingo.users
  ADD COLUMN import_email text UNIQUE,
  ADD COLUMN email_verified boolean NOT NULL DEFAULT false,
  ADD COLUMN image text,
  ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now(),
  DROP CONSTRAINT IF EXISTS users_check,
  DROP COLUMN IF EXISTS admin_key_hash;
-- Old contact addresses are not login identities. Keep their board references intact.
UPDATE bingo.users SET import_email = email, email = NULL, is_admin = false;
ALTER TABLE bingo.users ADD CONSTRAINT user_identity CHECK
  (email IS NOT NULL OR import_email IS NOT NULL OR legacy_board_id IS NOT NULL);

CREATE TABLE bingo.sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES bingo.users(id) ON DELETE CASCADE,
  token text UNIQUE NOT NULL,
  expires_at timestamptz NOT NULL,
  ip_address text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON bingo.sessions(user_id);
CREATE TABLE bingo.accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES bingo.users(id) ON DELETE CASCADE,
  account_id text NOT NULL,
  provider_id text NOT NULL,
  access_token text,
  refresh_token text,
  id_token text,
  access_token_expires_at timestamptz,
  refresh_token_expires_at timestamptz,
  scope text,
  password text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(provider_id, account_id)
);
CREATE INDEX ON bingo.accounts(user_id);
CREATE TABLE bingo.verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  identifier text NOT NULL,
  value text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON bingo.verifications(identifier);
REVOKE ALL ON bingo.users, bingo.sessions, bingo.accounts, bingo.verifications FROM PUBLIC;

-- For a dedicated Vercel role, uncomment these grants and substitute its actual name.
-- GRANT SELECT, INSERT (id, name, email, import_email, legacy_board_id, email_verified, image, created_at, updated_at),
--   UPDATE (name, email, email_verified, image, updated_at) ON bingo.users TO bingo_app;
-- GRANT SELECT, INSERT, UPDATE, DELETE ON bingo.sessions, bingo.accounts, bingo.verifications TO bingo_app;
COMMIT;
