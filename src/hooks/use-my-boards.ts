import { useQuery } from "@tanstack/react-query";
import { post, useAccount } from "./use-account";

type Summary = { id: string; name: string; year: number; score: number };

export function useMyBoards() {
  const { data: account } = useAccount();
  return useQuery<Summary[]>({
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
