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
  ADD COLUMN IF NOT EXISTS import_email text UNIQUE,
  ADD COLUMN IF NOT EXISTS email_verified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS image text,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- Only the legacy key-based schema needs contact conversion. Never reset
-- login emails or admin grants when adopting an existing Better Auth database.
DO $upgrade$
BEGIN
  IF EXISTS (
    SELECT FROM information_schema.columns
    WHERE table_schema = 'bingo' AND table_name = 'users' AND column_name = 'admin_key_hash'
  ) THEN
    ALTER TABLE bingo.users DROP CONSTRAINT IF EXISTS users_check, DROP COLUMN admin_key_hash;
    UPDATE bingo.users SET import_email = email, email = NULL, is_admin = false;
  END IF;
  IF NOT EXISTS (
    SELECT FROM pg_constraint WHERE conrelid = 'bingo.users'::regclass AND conname = 'user_identity'
  ) THEN
    ALTER TABLE bingo.users ADD CONSTRAINT user_identity CHECK
      (email IS NOT NULL OR import_email IS NOT NULL OR legacy_board_id IS NOT NULL);
  END IF;
END $upgrade$;

CREATE TABLE IF NOT EXISTS bingo.sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES bingo.users(id) ON DELETE CASCADE,
  token text UNIQUE NOT NULL,
  expires_at timestamptz NOT NULL,
  ip_address text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON bingo.sessions(user_id);
CREATE TABLE IF NOT EXISTS bingo.accounts (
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
CREATE INDEX IF NOT EXISTS accounts_user_id_idx ON bingo.accounts(user_id);
CREATE TABLE IF NOT EXISTS bingo.verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  identifier text NOT NULL,
  value text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS verifications_identifier_idx ON bingo.verifications(identifier);
REVOKE ALL ON bingo.users, bingo.sessions, bingo.accounts, bingo.verifications FROM PUBLIC;
