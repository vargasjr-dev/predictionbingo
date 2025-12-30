import { supabase } from "@/integrations/supabase/client";
import { BingoBoard, BingoBoardFormData, BingoPrediction } from "@/types/bingo";

// Simple hash function for password
export const hashPassword = (password: string): string => {
  let hash = 0;
  for (let i = 0; i < password.length; i++) {
    const char = password.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return hash.toString(36);
};

export const getBoardsByYear = async (year: number): Promise<BingoBoard[]> => {
  const { data: boards, error } = await supabase
    .from('bingo_boards')
    .select('*')
    .eq('year', year)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching boards:', error);
    return [];
  }

  // Fetch predictions for each board
  const boardsWithPredictions = await Promise.all(
    (boards || []).map(async (board) => {
      const { data: predictions } = await supabase
        .from('bingo_predictions')
        .select('*')
        .eq('board_id', board.id)
        .order('position', { ascending: true });

      return {
        ...board,
        predictions: predictions || [],
      };
    })
  );

  return boardsWithPredictions;
};

export const getBoardById = async (id: string): Promise<BingoBoard | null> => {
  const { data: board, error } = await supabase
    .from('bingo_boards')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error || !board) {
    console.error('Error fetching board:', error);
    return null;
  }

  const { data: predictions } = await supabase
    .from('bingo_predictions')
    .select('*')
    .eq('board_id', id)
    .order('position', { ascending: true });

  return {
    ...board,
    predictions: predictions || [],
  };
};

export const createBoard = async (data: BingoBoardFormData, year: number): Promise<BingoBoard | null> => {
  const { data: board, error } = await supabase
    .from('bingo_boards')
    .insert({
      name: data.name.trim(),
      email: data.email?.trim() || null,
      password_hash: hashPassword(data.password),
      year,
    })
    .select()
    .single();

  if (error || !board) {
    console.error('Error creating board:', error);
    return null;
  }

  // Create empty predictions for all 25 positions
  const predictionsToInsert = Array.from({ length: 25 }, (_, i) => ({
    board_id: board.id,
    position: i,
    text: '',
    is_correct: false,
  }));

  const { data: createdPredictions, error: predError } = await supabase
    .from('bingo_predictions')
    .insert(predictionsToInsert)
    .select();

  if (predError) {
    console.error('Error creating predictions:', predError);
  }

  return { ...board, predictions: createdPredictions || [] };
};

export const updatePrediction = async (
  predictionId: string,
  text: string,
  passwordHash: string
): Promise<boolean> => {
  const { data, error } = await supabase.rpc('update_prediction_with_password', {
    p_prediction_id: predictionId,
    p_text: text,
    p_password_hash: passwordHash,
  });

  if (error) {
    console.error('Error updating prediction:', error);
    return false;
  }

  return data === true;
};

export const updatePredictions = async (
  predictions: { id: string; text: string }[],
  passwordHash: string
): Promise<boolean> => {
  for (const pred of predictions) {
    const success = await updatePrediction(pred.id, pred.text, passwordHash);
    if (!success) {
      return false;
    }
  }
  return true;
};

export const togglePredictionCorrect = async (
  predictionId: string,
  isCorrect: boolean,
  passwordHash: string
): Promise<boolean> => {
  const { data, error } = await supabase.rpc('toggle_prediction_correct_with_password', {
    p_prediction_id: predictionId,
    p_is_correct: isCorrect,
    p_password_hash: passwordHash,
  });

  if (error) {
    console.error('Error toggling prediction:', error);
    return false;
  }

  return data === true;
};

export const verifyPassword = (board: BingoBoard, password: string): boolean => {
  return board.password_hash === hashPassword(password);
};

export const getCorrectCount = (predictions: BingoPrediction[]): number => {
  return predictions.filter(p => p.is_correct).length;
};

export const updateBoardDetails = async (
  boardId: string,
  passwordHash: string,
  updates: {
    name?: string;
    email?: string;
    newPassword?: string;
  }
): Promise<boolean> => {
  const { data, error } = await supabase.rpc('update_board_with_password', {
    p_board_id: boardId,
    p_password_hash: passwordHash,
    p_new_name: updates.name || null,
    p_new_email: updates.email || null,
    p_new_password_hash: updates.newPassword ? hashPassword(updates.newPassword) : null,
  });

  if (error) {
    console.error('Error updating board details:', error);
    return false;
  }

  return data === true;
};
