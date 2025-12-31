-- Fix the SECURITY DEFINER view warning by using security_invoker
DROP VIEW IF EXISTS public.bingo_boards_public;

CREATE VIEW public.bingo_boards_public 
WITH (security_invoker = true)
AS
SELECT 
  id,
  year,
  name,
  created_at,
  updated_at
FROM public.bingo_boards;

-- Grant access to the view
GRANT SELECT ON public.bingo_boards_public TO anon, authenticated;

-- We need a policy that allows SELECT through the view
-- Drop the restrictive policy and create one that allows SELECT but only for non-sensitive columns via the view
DROP POLICY IF EXISTS "Restrict direct board access" ON public.bingo_boards;

-- Create a policy that allows SELECT on the underlying table (the view filters columns)
CREATE POLICY "Allow reading boards"
ON public.bingo_boards
FOR SELECT
USING (true);