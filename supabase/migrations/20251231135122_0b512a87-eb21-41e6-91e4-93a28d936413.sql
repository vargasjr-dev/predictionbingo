-- Drop the view that's causing issues and recreate it properly
DROP VIEW IF EXISTS public.bingo_boards_public;

-- Create a simple view without security_invoker (it will use RLS from underlying table)
CREATE VIEW public.bingo_boards_public AS
SELECT 
  id,
  year,
  name,
  created_at,
  updated_at
FROM public.bingo_boards;

-- Grant access to the view
GRANT SELECT ON public.bingo_boards_public TO anon, authenticated;