export interface BingoPrediction {
  id: string;
  board_id: string;
  position: number;
  text: string;
  is_correct: boolean;
}

export interface BingoBoard {
  id: string;
  name: string;
  email?: string;
  password_hash: string;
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
