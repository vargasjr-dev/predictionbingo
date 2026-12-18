-- Run with psql as the Supabase database owner in a private, empty directory.
\set ON_ERROR_STOP on
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
\copy (SELECT id,name,email,year,created_at,updated_at FROM public.bingo_boards) TO 'boards.csv' CSV HEADER
\copy (SELECT id,board_id,position,text,is_correct,created_at,updated_at FROM public.bingo_predictions) TO 'predictions.csv' CSV HEADER
COMMIT;
