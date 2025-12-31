-- Drop the conflicting permissive UPDATE policy that allows anyone to update
DROP POLICY IF EXISTS "Anyone can update boards" ON public.bingo_boards;

-- The "No direct updates to boards" policy with USING (false) will remain, 
-- ensuring all updates must go through the password-protected RPC functions