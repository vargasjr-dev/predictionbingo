-- Run with psql from the private directory containing both CSV exports.
\set ON_ERROR_STOP on
BEGIN;
\copy bingo.boards(id,name,email,year,created_at,updated_at) FROM 'boards.csv' CSV HEADER
\copy bingo.predictions(id,board_id,position,text,is_correct,created_at,updated_at) FROM 'predictions.csv' CSV HEADER
DO $$
BEGIN
  IF EXISTS (
    SELECT b.id FROM bingo.boards b LEFT JOIN bingo.predictions p ON b.id = p.board_id
    GROUP BY b.id HAVING count(p.id) <> 25
  ) THEN
    RAISE EXCEPTION 'Incomplete board found. Check the export before retrying.';
  END IF;
END $$;
COMMIT;
