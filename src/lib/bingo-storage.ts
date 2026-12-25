import { BingoBoard, BingoBoardFormData, BingoPrediction } from "@/types/bingo";

type Session = { token: string; email: string | null };
// Keep the current edit session out of browser history and persistent storage.
let session: (Session & { id: string }) | null = null;

export function getSession(id: string) {
  return session?.id === id ? session : null;
}

async function request<T>(payload: object): Promise<T | null> {
  try {
    const response = await fetch("/api/boards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

export const getBoardsByYear = (year: number) =>
  request<BingoBoard[]>({ action: "list", year });

export const getBoardById = (id: string) =>
  request<BingoBoard>({ action: "get", id });

export async function createBoard(data: BingoBoardFormData, year: number) {
  const created = await request<{ id: string; token: string }>({ action: "create", year, ...data });
  if (created) session = { ...created, email: data.email ?? null };
  return created;
}

export async function verifyPassword(board: BingoBoard, password: string) {
  const result = await request<Session>({ action: "unlock", id: board.id, password });
  if (result) session = { id: board.id, ...result };
  return result;
}

export function updatePrediction(id: string, predictionId: string, text: string) {
  return request<boolean>({ action: "prediction", id, token: getSession(id)?.token, predictionId, text });
}

export async function updateBoardDetails(
  id: string,
  updates: { name?: string; email?: string; newPassword?: string }
) {
  const result = await request<Session>({ action: "settings", id, token: getSession(id)?.token, ...updates });
  if (result) session = { id, ...result };
  return !!result;
}

export const getCorrectCount = (predictions: BingoPrediction[]) =>
  predictions.reduce((sum, p) => sum + (p.score ?? Number(p.is_correct)), 0);
