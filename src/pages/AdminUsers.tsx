import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { LoginForm } from "@/components/LoginForm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { post, useAccount } from "@/hooks/use-account";
import type { BoardSummary, DirectoryUser } from "@/types/bingo";

type UserRow = DirectoryUser & { boardCount: number };
type Result = { users: UserRow[] } | { user: DirectoryUser; boards: BoardSummary[] };

function Directory({ users }: { users: UserRow[] }) {
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const matches = users.filter(user => [user.name, user.email, user.id].some(value => value?.toLowerCase().includes(query)));
  return <>
    <h1 className="text-3xl font-bold">Users <span className="font-mono text-xl text-muted-foreground">{users.length}</span></h1>
    <Input type="search" aria-label="Search users" placeholder="Search by name, email or ID"
      value={search} onChange={event => setSearch(event.target.value)} />
    {!matches.length ? <p>{users.length ? "No matching users." : "No users yet."}</p> :
      <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
        {matches.map(user => <li key={user.id}>
          <Link to={`/admin/users/${user.id}`} className="flex items-center gap-3 p-4 hover:bg-secondary">
            <div className="min-w-0 flex-1">
              <div className="break-words font-semibold">{user.name}</div>
              <div className="break-all text-sm text-muted-foreground">{user.email || user.id}</div>
            </div>
            <span className="text-sm">{user.boardCount} {user.boardCount === 1 ? "board" : "boards"}</span>
            <ChevronRight className="size-4 shrink-0 text-primary" />
          </Link>
        </li>)}
      </ul>}
  </>;
}

export default function AdminUsers() {
  const { id } = useParams();
  const account = useAccount();
  const result = useQuery<Result | null>({
    queryKey: ["admin-users", account.data?.userId, id],
    enabled: !!account.data?.isAdmin,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) => {
      const response = await post("/api/admin", id ? { action: "userBoards", id } : { action: "users" }, signal);
      if (id && [400, 404].includes(response.status)) return null;
      if (!response.ok) throw new Error("Could not load user data.");
      return response.json();
    },
  });
  const { data } = result;

  return <main className="min-h-screen bg-gradient-hero px-4 pb-16 pt-6">
    <div className="mx-auto max-w-2xl space-y-6">
      <Link to={id ? "/admin/users" : "/admin"} className="inline-flex items-center gap-2 text-muted-foreground hover:text-primary">
        <ArrowLeft size={16} />{id ? "All users" : "Administration"}
      </Link>
      {account.isPending ? <p role="status">Checking access…</p> :
        account.isError ? <Button onClick={() => account.refetch()}>Retry sign-in check</Button> :
        !account.data ? <LoginForm /> :
        !account.data.isAdmin ? <p role="alert">Administrator access required</p> :
        result.isPending ? <p role="status">Loading…</p> :
        result.isError ? <Button onClick={() => result.refetch()}>Retry loading user data</Button> :
        !data ? <p role="alert">User not found.</p> :
        "users" in data ? <Directory users={data.users} /> : <>
          <header>
            <h1 className="break-words text-3xl font-bold">{data.user.name}</h1>
            <p className="mt-1 break-all text-muted-foreground">{data.user.email || data.user.id}</p>
          </header>
          <h2 className="text-xl font-semibold">Boards</h2>
          {!data.boards.length ? <p>No boards yet.</p> :
            <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
              {data.boards.map(board => <li key={board.id}>
                <Link to={`/board/${board.id}`} className="flex items-center gap-3 p-4 hover:bg-secondary">
                  <strong>{board.year}</strong>
                  <span className="ml-auto font-mono text-sm">{board.score}/25</span>
                  <ChevronRight className="size-4 text-primary" />
                </Link>
              </li>)}
            </ul>}
        </>}
    </div>
  </main>;
}
