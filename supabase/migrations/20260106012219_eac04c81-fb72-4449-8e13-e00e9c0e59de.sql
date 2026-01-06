-- Update toggle_prediction_correct_with_password to use January 15th
CREATE OR REPLACE FUNCTION public.toggle_prediction_correct_with_password(p_prediction_id uuid, p_is_correct boolean, p_password_hash text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_board_id uuid;
  v_stored_hash text;
  v_board_year integer;
  v_lock_date date;
BEGIN
  -- Get the board_id for this prediction
  SELECT board_id INTO v_board_id
  FROM bingo_predictions
  WHERE id = p_prediction_id;
  
  IF v_board_id IS NULL THEN
    RETURN false;
  END IF;
  
  -- Get the stored password hash and year from the board
  SELECT password_hash, year INTO v_stored_hash, v_board_year
  FROM bingo_boards
  WHERE id = v_board_id;
  
  -- Verify password
  IF v_stored_hash != p_password_hash THEN
    RETURN false;
  END IF;
  
  -- Check if board is locked (after January 15th of the board's year)
  v_lock_date := make_date(v_board_year, 1, 15);
  IF CURRENT_DATE > v_lock_date THEN
    RAISE EXCEPTION 'Board is locked. Editing was disabled after January 15th, %', v_board_year;
  END IF;
  
  -- Update the prediction
  UPDATE bingo_predictions
  SET is_correct = p_is_correct, updated_at = now()
  WHERE id = p_prediction_id;
  
  RETURN true;
END;
$function$;

-- Update update_prediction_with_password to use January 15th
CREATE OR REPLACE FUNCTION public.update_prediction_with_password(p_prediction_id uuid, p_text text, p_password_hash text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_board_id uuid;
  v_stored_hash text;
  v_board_year integer;
  v_lock_date date;
BEGIN
  -- Get the board_id for this prediction
  SELECT board_id INTO v_board_id
  FROM bingo_predictions
  WHERE id = p_prediction_id;
  
  IF v_board_id IS NULL THEN
    RETURN false;
  END IF;
  
  -- Get the stored password hash and year from the board
  SELECT password_hash, year INTO v_stored_hash, v_board_year
  FROM bingo_boards
  WHERE id = v_board_id;
  
  -- Verify password
  IF v_stored_hash != p_password_hash THEN
    RETURN false;
  END IF;
  
  -- Check if board is locked (after January 15th of the board's year)
  v_lock_date := make_date(v_board_year, 1, 15);
  IF CURRENT_DATE > v_lock_date THEN
    RAISE EXCEPTION 'Board is locked. Editing was disabled after January 15th, %', v_board_year;
  END IF;
  
  -- Update the prediction
  UPDATE bingo_predictions
  SET text = p_text, updated_at = now()
  WHERE id = p_prediction_id;
  
  RETURN true;
END;
$function$;

-- Update update_board_with_password to use January 15th
CREATE OR REPLACE FUNCTION public.update_board_with_password(p_board_id uuid, p_password_hash text, p_new_name text DEFAULT NULL::text, p_new_email text DEFAULT NULL::text, p_new_password_hash text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_stored_hash text;
  v_board_year integer;
  v_lock_date date;
BEGIN
  -- Get the stored password hash and year from the board
  SELECT password_hash, year INTO v_stored_hash, v_board_year
  FROM bingo_boards
  WHERE id = p_board_id;
  
  IF v_stored_hash IS NULL THEN
    RETURN false;
  END IF;
  
  -- Verify password
  IF v_stored_hash != p_password_hash THEN
    RETURN false;
  END IF;
  
  -- Check if board is locked (after January 15th of the board's year)
  v_lock_date := make_date(v_board_year, 1, 15);
  IF CURRENT_DATE > v_lock_date THEN
    RAISE EXCEPTION 'Board is locked. Editing was disabled after January 15th, %', v_board_year;
  END IF;
  
  -- Update the board with non-null values
  UPDATE bingo_boards
  SET 
    name = COALESCE(p_new_name, name),
    email = COALESCE(p_new_email, email),
    password_hash = COALESCE(p_new_password_hash, password_hash),
    updated_at = now()
  WHERE id = p_board_id;
  
  RETURN true;
END;
$function$;