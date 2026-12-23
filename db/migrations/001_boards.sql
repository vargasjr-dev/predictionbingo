REVOKE ALL ON SCHEMA bingo FROM PUBLIC;

CREATE TABLE IF NOT EXISTS bingo.boards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text,
  year integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- Imported boards have no usable password or session.
  password_hash text CHECK (password_hash ~ '^scrypt:[0-9a-f]{32}:[0-9a-f]{128}$'),
  session_hash text,
  session_expires timestamptz,
  attempts integer NOT NULL DEFAULT 0,
  attempts_until timestamptz
);
CREATE INDEX IF NOT EXISTS boards_year_created_at_idx ON bingo.boards (year, created_at DESC);

CREATE TABLE IF NOT EXISTS bingo.predictions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  board_id uuid NOT NULL REFERENCES bingo.boards(id) ON DELETE CASCADE,
  position integer NOT NULL CHECK (position BETWEEN 0 AND 24),
  text text NOT NULL DEFAULT '',
  is_correct boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (board_id, position)
);

CREATE OR REPLACE VIEW bingo.public_boards AS
SELECT b.id, b.name, b.year, b.created_at, b.updated_at,
  b.password_hash IS NOT NULL AS editable,
  (SELECT json_agg(json_build_object(
    'id', p.id, 'board_id', p.board_id, 'position', p.position,
    'text', p.text, 'is_correct', p.is_correct
  ) ORDER BY p.position) FROM bingo.predictions p WHERE p.board_id = b.id) AS predictions
FROM bingo.boards b;
