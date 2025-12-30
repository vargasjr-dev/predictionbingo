-- Update the board creation to check date constraints
CREATE OR REPLACE FUNCTION public.check_board_creation_date()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_year_start date;
BEGIN
  -- Boards can only be created starting December 26th of the previous year
  v_year_start := make_date(NEW.year - 1, 12, 26);
  
  IF CURRENT_DATE < v_year_start THEN
    RAISE EXCEPTION 'Cannot create boards for year % until December 26th, %', NEW.year, NEW.year - 1;
  END IF;
  
  RETURN NEW;
END;
$function$;

-- Create trigger for board creation date check
DROP TRIGGER IF EXISTS check_board_creation_date_trigger ON bingo_boards;
CREATE TRIGGER check_board_creation_date_trigger
  BEFORE INSERT ON bingo_boards
  FOR EACH ROW
  EXECUTE FUNCTION check_board_creation_date();

-- Update the prediction update function to check lock date
CREATE OR REPLACE FUNCTION public.update_prediction_with_password(p_prediction_id uuid, p_text text, p_password_hash text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_board_password_hash text;
  v_board_year integer;
  v_lock_date date;
BEGIN
  -- Get the board's password hash and year for this prediction
  SELECT bb.password_hash, bb.year INTO v_board_password_hash, v_board_year
  FROM bingo_predictions bp
  JOIN bingo_boards bb ON bp.board_id = bb.id
  WHERE bp.id = p_prediction_id;
  
  -- Verify password matches
  IF v_board_password_hash IS NULL OR v_board_password_hash != p_password_hash THEN
    RETURN false;
  END IF;
  
  -- Check if board is locked (after January 2nd of the board's year)
  v_lock_date := make_date(v_board_year, 1, 2);
  IF CURRENT_DATE > v_lock_date THEN
    RAISE EXCEPTION 'Board is locked. Editing was disabled after January 2nd, %', v_board_year;
  END IF;
  
  -- Update the prediction
  UPDATE bingo_predictions
  SET text = p_text, updated_at = now()
  WHERE id = p_prediction_id;
  
  RETURN true;
END;
$function$;

-- Update the toggle prediction function to check lock date
CREATE OR REPLACE FUNCTION public.toggle_prediction_correct_with_password(p_prediction_id uuid, p_is_correct boolean, p_password_hash text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_board_password_hash text;
  v_board_year integer;
  v_lock_date date;
BEGIN
  -- Get the board's password hash and year for this prediction
  SELECT bb.password_hash, bb.year INTO v_board_password_hash, v_board_year
  FROM bingo_predictions bp
  JOIN bingo_boards bb ON bp.board_id = bb.id
  WHERE bp.id = p_prediction_id;
  
  -- Verify password matches
  IF v_board_password_hash IS NULL OR v_board_password_hash != p_password_hash THEN
    RETURN false;
  END IF;
  
  -- Check if board is locked (after January 2nd of the board's year)
  v_lock_date := make_date(v_board_year, 1, 2);
  IF CURRENT_DATE > v_lock_date THEN
    RAISE EXCEPTION 'Board is locked. Editing was disabled after January 2nd, %', v_board_year;
  END IF;
  
  -- Update the prediction
  UPDATE bingo_predictions
  SET is_correct = p_is_correct, updated_at = now()
  WHERE id = p_prediction_id;
  
  RETURN true;
END;
$function$;

-- Update board details function to check lock date
CREATE OR REPLACE FUNCTION public.update_board_with_password(p_board_id uuid, p_password_hash text, p_new_name text DEFAULT NULL, p_new_email text DEFAULT NULL, p_new_password_hash text DEFAULT NULL)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_board_password_hash text;
  v_board_year integer;
  v_lock_date date;
BEGIN
  -- Get the board's current password hash and year
  SELECT password_hash, year INTO v_board_password_hash, v_board_year
  FROM bingo_boards
  WHERE id = p_board_id;
  
  -- Verify password matches
  IF v_board_password_hash IS NULL OR v_board_password_hash != p_password_hash THEN
    RETURN false;
  END IF;
  
  -- Check if board is locked (after January 2nd of the board's year)
  v_lock_date := make_date(v_board_year, 1, 2);
  IF CURRENT_DATE > v_lock_date THEN
    RAISE EXCEPTION 'Board is locked. Editing was disabled after January 2nd, %', v_board_year;
  END IF;
  
  -- Update only the fields that were provided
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