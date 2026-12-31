export interface BingoPrediction {
  id: string;
  board_id: string;
  position: number;
  text: string;
  notes?: string | null;
  is_correct: boolean;
  score: 0 | 0.5 | 1;
  rationale: string | null;
  sourceUrl: string | null;
}

export interface BingoBoard {
  id: string;
  name: string;
  editable: boolean;
  year: number;
  created_at: string;
  updated_at: string;
  predictions?: BingoPrediction[];
}

export interface BingoBoardFormData {
  name: string;
  email?: string;
  password: string;
}

export type BoardSummary = { id: string; name: string; year: number; score: number };
export type DirectoryUser = { id: string; name: string; email: string | null };
