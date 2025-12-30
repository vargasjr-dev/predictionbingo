-- Create function to update board details with password verification
CREATE OR REPLACE FUNCTION public.update_board_with_password(
  p_board_id uuid,
  p_password_hash text,
  p_new_name text DEFAULT NULL,
  p_new_email text DEFAULT NULL,
  p_new_password_hash text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_board_password_hash text;
BEGIN
  -- Get the board's current password hash
  SELECT password_hash INTO v_board_password_hash
  FROM bingo_boards
  WHERE id = p_board_id;
  
  -- Verify password matches
  IF v_board_password_hash IS NULL OR v_board_password_hash != p_password_hash THEN
    RETURN false;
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
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION public.update_board_with_password TO anon, authenticated;