import type { Sql } from "./sql.js";
import type { BoardSummary } from "../src/types/bingo.js";

export function userBoards(sql: Sql, userId: string) {
  return sql<BoardSummary>`
    SELECT b.id, b.name, b.year,
      sum(CASE WHEN p.is_correct THEN 1 WHEN p.half_credit THEN 0.5 ELSE 0 END)::float8 AS score
    FROM bingo.boards b LEFT JOIN bingo.predictions p ON p.board_id = b.id
    WHERE b.user_id = ${userId}
    GROUP BY b.id ORDER BY b.year DESC, b.created_at DESC`;
}
