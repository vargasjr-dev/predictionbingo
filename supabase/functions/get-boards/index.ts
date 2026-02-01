import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? ''
    )

    // Get year from query params, default to current year
    const url = new URL(req.url)
    const yearParam = url.searchParams.get('year')
    const year = yearParam ? parseInt(yearParam, 10) : new Date().getFullYear()

    // Fetch boards for the specified year (using public view to hide sensitive data)
    const { data: boards, error: boardsError } = await supabase
      .from('bingo_boards_public')
      .select('*')
      .eq('year', year)
      .order('created_at', { ascending: false })

    if (boardsError) {
      throw boardsError
    }

    // Fetch predictions for each board
    const boardsWithPredictions = await Promise.all(
      (boards || []).map(async (board) => {
        const { data: predictions } = await supabase
          .from('bingo_predictions')
          .select('id, board_id, position, text, is_correct')
          .eq('board_id', board.id)
          .order('position', { ascending: true })

        const filledCount = (predictions || []).filter(p => p.text.trim().length > 0).length
        const correctCount = (predictions || []).filter(p => p.is_correct).length

        return {
          ...board,
          predictions: predictions || [],
          filled_count: filledCount,
          correct_count: correctCount,
          has_bingo: correctCount >= 5,
        }
      })
    )

    // Sort by score (correctCount) descending, then by filled count descending
    const sortedBoards = boardsWithPredictions.sort((a, b) => {
      if (b.correct_count !== a.correct_count) return b.correct_count - a.correct_count
      return b.filled_count - a.filled_count
    })

    return new Response(
      JSON.stringify({
        year,
        count: sortedBoards.length,
        boards: sortedBoards,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    )
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return new Response(
      JSON.stringify({ error: message }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      }
    )
  }
})
