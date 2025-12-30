-- Drop existing permissive UPDATE policies
DROP POLICY IF EXISTS "Anyone can update boards " ON public.bingo_boards;
DROP POLICY IF EXISTS "Anyone can update predictions " ON public.bingo_predictions;

-- Create restrictive UPDATE policies that block direct updates
-- Updates can only happen through RPC functions
CREATE POLICY "No direct updates to boards" 
ON public.bingo_boards 
FOR UPDATE 
USING (false);

CREATE POLICY "No direct updates to predictions" 
ON public.bingo_predictions 
FOR UPDATE 
USING (false);

-- Create a security definer function to update predictions with password verification
CREATE OR REPLACE FUNCTION public.update_prediction_with_password(
  p_prediction_id uuid,
  p_text text,
  p_password_hash text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_board_password_hash text;
BEGIN
  -- Get the board's password hash for this prediction
  SELECT bb.password_hash INTO v_board_password_hash
  FROM bingo_predictions bp
  JOIN bingo_boards bb ON bp.board_id = bb.id
  WHERE bp.id = p_prediction_id;
  
  -- Verify password matches
  IF v_board_password_hash IS NULL OR v_board_password_hash != p_password_hash THEN
    RETURN false;
  END IF;
  
  -- Update the prediction
  UPDATE bingo_predictions
  SET text = p_text, updated_at = now()
  WHERE id = p_prediction_id;
  
  RETURN true;
END;
$$;

-- Create a security definer function to toggle prediction correctness with password verification
CREATE OR REPLACE FUNCTION public.toggle_prediction_correct_with_password(
  p_prediction_id uuid,
  p_is_correct boolean,
  p_password_hash text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_board_password_hash text;
BEGIN
  -- Get the board's password hash for this prediction
  SELECT bb.password_hash INTO v_board_password_hash
  FROM bingo_predictions bp
  JOIN bingo_boards bb ON bp.board_id = bb.id
  WHERE bp.id = p_prediction_id;
  
  -- Verify password matches
  IF v_board_password_hash IS NULL OR v_board_password_hash != p_password_hash THEN
    RETURN false;
  END IF;
  
  -- Update the prediction
  UPDATE bingo_predictions
  SET is_correct = p_is_correct, updated_at = now()
  WHERE id = p_prediction_id;
  
  RETURN true;
END;
$$;

-- Grant execute permissions to anon and authenticated users
GRANT EXECUTE ON FUNCTION public.update_prediction_with_password(uuid, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_prediction_correct_with_password(uuid, boolean, text) TO anon, authenticated;