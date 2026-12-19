-- Run once as the schema owner, after schema.sql.
BEGIN;
CREATE TABLE bingo.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text UNIQUE CHECK (email = lower(btrim(email)) AND email <> ''),
  legacy_board_id uuid UNIQUE,
  is_admin boolean NOT NULL DEFAULT false,
  admin_key_hash text UNIQUE CHECK (admin_key_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (email IS NOT NULL OR legacy_board_id IS NOT NULL)
);
ALTER TABLE bingo.boards ADD COLUMN user_id uuid REFERENCES bingo.users(id);
REVOKE ALL ON bingo.users FROM PUBLIC;
-- If Vercel uses a dedicated role, replace bingo_app below with its name.
-- GRANT SELECT, INSERT (name, email, legacy_board_id) ON bingo.users TO bingo_app;
COMMIT;
