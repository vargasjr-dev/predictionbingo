import { useQuery, useQueryClient } from "@tanstack/react-query";

type Account = {
  userId: string;
  isAdmin: boolean;
  name: string;
  email: string;
  image: string | null;
};

export function post(url: string, data: object, signal?: AbortSignal) {
  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    signal,
  });
}

const queryKey = ["account"];

export function useAccount() {
  const client = useQueryClient();
  const query = useQuery<Account | null>({
    queryKey,
    queryFn: async ({ signal }) => {
      const response = await post("/api/admin", { action: "status" }, signal);
      if (response.status === 401) return null;
      if (!response.ok) throw new Error("Unable to check sign-in status.");
      return response.json();
    },
    retry: false,
  });

  async function signOut() {
    const response = await post("/api/auth/sign-out", {});
    if (!response.ok) throw new Error("Unable to sign out.");
    await client.cancelQueries({ queryKey });
    client.setQueryData(queryKey, null);
  }

  return { ...query, signOut };
}
