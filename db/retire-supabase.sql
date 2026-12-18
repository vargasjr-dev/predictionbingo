-- Source database only. This disables the old client. Back up first.
BEGIN;
REVOKE ALL ON public.bingo_boards, public.bingo_predictions, public.bingo_boards_public
FROM PUBLIC, anon, authenticated;
DO $$
DECLARE fn regprocedure;
BEGIN
  FOR fn IN SELECT oid::regprocedure FROM pg_proc
    WHERE pronamespace = 'public'::regnamespace AND proname IN (
      'verify_board_password', 'update_prediction_with_password',
      'toggle_prediction_correct_with_password', 'update_board_with_password'
    )
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', fn);
  END LOOP;
END $$;
COMMIT;
