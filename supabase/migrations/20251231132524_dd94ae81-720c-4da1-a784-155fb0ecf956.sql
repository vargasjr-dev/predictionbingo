-- Fix 1: Drop the conflicting permissive UPDATE policy on predictions
DROP POLICY IF EXISTS "Anyone can update predictions" ON public.bingo_predictions;

-- Fix 2: Create a server-side password verification function
CREATE OR REPLACE FUNCTION public.verify_board_password(p_board_id uuid, p_password_hash text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_stored_hash text;
BEGIN
  SELECT password_hash INTO v_stored_hash
  FROM bingo_boards
  WHERE id = p_board_id;
  
  RETURN v_stored_hash IS NOT NULL AND v_stored_hash = p_password_hash;
END;
$$;

-- Fix 3: Create a secure view that excludes sensitive columns
CREATE OR REPLACE VIEW public.bingo_boards_public AS
SELECT 
  id,
  year,
  name,
  created_at,
  updated_at
FROM public.bingo_boards;

-- Grant access to the view
GRANT SELECT ON public.bingo_boards_public TO anon, authenticated;

-- Fix 4: Restrict direct SELECT on bingo_boards table (only allow through RPC/SECURITY DEFINER)
DROP POLICY IF EXISTS "Anyone can view boards" ON public.bingo_boards;

CREATE POLICY "Restrict direct board access"
ON public.bingo_boards
FOR SELECT
USING (false);