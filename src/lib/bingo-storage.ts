import { BingoBoard, BingoBoardFormData, BingoPrediction } from "@/types/bingo";

const STORAGE_KEY = "prediction-bingo-boards";

// Simple hash function for password (not cryptographically secure, but works for demo)
export const hashPassword = (password: string): string => {
  let hash = 0;
  for (let i = 0; i < password.length; i++) {
    const char = password.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return hash.toString(36);
};

export const getBoards = (): BingoBoard[] => {
  const stored = localStorage.getItem(STORAGE_KEY);
  return stored ? JSON.parse(stored) : [];
};

export const getBoardsByYear = (year: number): BingoBoard[] => {
  return getBoards().filter(board => board.year === year);
};

export const getBoardById = (id: string): BingoBoard | undefined => {
  return getBoards().find(board => board.id === id);
};

export const createBoard = (data: BingoBoardFormData, year: number): BingoBoard => {
  const boards = getBoards();
  
  const predictions: BingoPrediction[] = data.predictions.map((text, index) => ({
    id: `pred-${Date.now()}-${index}`,
    text: text.trim(),
    isCorrect: false,
  }));

  const newBoard: BingoBoard = {
    id: `board-${Date.now()}`,
    name: data.name.trim(),
    passwordHash: hashPassword(data.password),
    year,
    predictions,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  boards.push(newBoard);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(boards));
  
  return newBoard;
};

export const updateBoard = (id: string, predictions: BingoPrediction[]): BingoBoard | null => {
  const boards = getBoards();
  const index = boards.findIndex(board => board.id === id);
  
  if (index === -1) return null;
  
  boards[index].predictions = predictions;
  boards[index].updatedAt = new Date().toISOString();
  
  localStorage.setItem(STORAGE_KEY, JSON.stringify(boards));
  return boards[index];
};

export const verifyPassword = (board: BingoBoard, password: string): boolean => {
  return board.passwordHash === hashPassword(password);
};

export const getCorrectCount = (board: BingoBoard): number => {
  return board.predictions.filter(p => p.isCorrect).length;
};
