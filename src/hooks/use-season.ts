import { useQuery } from "@tanstack/react-query";
import { isOpen, lockDate, type LockDates } from "@/lib/season";
import { post } from "./use-account";

export const lockDatesKey = ["lockDates"];

export function useSeason() {
  const query = useQuery<LockDates>({
    queryKey: lockDatesKey,
    queryFn: async ({ signal }) => {
      const response = await post("/api/boards", { action: "lockDates" }, signal);
      if (!response.ok) throw new Error("Unable to load board lock dates.");
      return response.json();
    },
    refetchInterval: 60_000,
    staleTime: 15_000,
  });
  const label = (year: number) => {
    const date = new Date(lockDate(year, query.data));
    const day = date.toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });
    return `Last day to edit: ${day} (UTC)`;
  };
  return {
    ...query,
    label,
    isOpen: (year: number) => !!query.data && isOpen(year, Date.now(), query.data),
  };
}
