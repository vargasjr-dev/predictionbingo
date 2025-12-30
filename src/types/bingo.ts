export interface BingoPrediction {
  id: string;
  text: string;
  isCorrect: boolean;
}

export interface BingoBoard {
  id: string;
  name: string;
  passwordHash: string;
  year: number;
  predictions: BingoPrediction[];
  createdAt: string;
  updatedAt: string;
}

export interface BingoBoardFormData {
  name: string;
  password: string;
  predictions: string[];
}
