import { useQuery } from "@tanstack/react-query";
import { post, useAccount } from "./use-account";
import type { BoardSummary } from "@/types/bingo";

export function useMyBoards() {
  const { data: account } = useAccount();
  return useQuery<BoardSummary[]>({
    queryKey: ["my-boards", account?.userId],
    enabled: !!account,
    gcTime: 0,
    queryFn: async ({ signal }) => {
      const response = await post("/api/boards", { action: "mine" }, signal);
      if (!response.ok) throw new Error("Could not load your boards.");
      return response.json();
    },
  });
}
