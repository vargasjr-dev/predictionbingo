import { useState, type FormEvent } from "react";
import { SeasonSettings } from "@/components/SeasonSettings";
import { LoginForm } from "@/components/LoginForm";
import { post, useAccount } from "@/hooks/use-account";
import { Link } from "react-router-dom";
import { ArrowLeft, FileSpreadsheet, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Preview = { id: string; name: string; year: number; filled: number; exists: boolean };
type Result = { imported: number; users: number; cells: number; skipped: number };

export default function Admin() {
  const { data: account, isPending: checking, isError, refetch } = useAccount();
  return <AdminPanel key={account?.userId} account={account} checking={checking}
    isError={isError} checkAccess={() => refetch()} />;
}

function AdminPanel({ account, checking, isError, checkAccess }: {
  account: ReturnType<typeof useAccount>["data"];
  checking: boolean;
  isError: boolean;
  checkAccess: () => Promise<unknown>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [csv, setCsv] = useState("");
  const [boards, setBoards] = useState<Preview[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const pending = boards.filter(b => !b.exists).length;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const action = boards.length ? "import" : "preview";
    const file = new FormData(event.currentTarget).get("file");
    setBusy(true);
    setError("");
    try {
      let contents = csv;
      if (action === "preview") {
        if (!(file instanceof File) || !file.size || file.size > 1024 ** 2) {
          throw new Error("Select a nonempty CSV up to 1 MiB.");
        }
        contents = await file.text();
      }
      const response = await post("/api/admin", { action, csv: contents });
      if (response.status === 401 || response.status === 403) {
        setCsv("");
        setBoards([]);
        setResult(null);
        await checkAccess();
        return;
      }
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to process this request.");
      if (action === "preview") {
        setCsv(contents);
        setBoards(data.boards);
      }
      if (action === "import") {
        setResult(data);
        setCsv("");
        setBoards([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-gradient-hero px-5 pb-12 pt-4 sm:pt-6">
      <div className="mx-auto max-w-2xl space-y-8">
        <div className="h-10 flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-2 text-muted-foreground hover:text-primary">
            <ArrowLeft size={16} /> Prediction Bingo
          </Link>
          {account?.isAdmin && <Button variant="outline" asChild><Link to="/admin/users"><Users />Users</Link></Button>}
        </div>
        <header>
          <p className="text-sm font-mono uppercase tracking-widest text-primary">Administration</p>
          <h1 className="mt-2 text-3xl font-bold">Board management</h1>
        </header>
        {account?.isAdmin && <SeasonSettings />}
        {error && <p role="alert" className="text-red-300">{error}</p>}
        {checking ? (
          <p role="status">Checking access…</p>
        ) : !account ? (
          <section className="rounded-xl border bg-card p-6">
            {isError && <p role="alert" className="mb-4 text-red-300">Unable to check your session.</p>}
            <LoginForm />
          </section>
        ) : !account.isAdmin ? (
          <section className="rounded-xl border bg-card p-6 space-y-5">
            <h2 className="text-xl font-semibold">Administrator access required</h2>
            <p>You're signed in. Ask the site owner to grant access using your account ID.</p>
            <code className="block break-all text-primary">{account.userId}</code>
            <details>
              <summary className="cursor-pointer">For the database owner</summary>
              <p className="my-3 text-sm">For your own account, run this in Neon and then check access again.</p>
              <pre className="whitespace-pre-wrap break-all rounded bg-background p-3 text-sm">{`UPDATE bingo.users SET is_admin = true\nWHERE id = '${account.userId}';`}</pre>
            </details>
            <Button onClick={checkAccess} disabled={busy}>Check access again</Button>
          </section>
        ) : (
          <form onSubmit={submit} className="rounded-xl border bg-card p-6 space-y-5">
            <h2 className="text-lg font-semibold">Recover boards</h2>
            {boards.length ? (
              <>
                <h2 className="text-lg font-semibold">Review {boards.length} boards</h2>
                <ul className="divide-y divide-border">
                  {boards.map(board => (
                    <li key={board.id} className="flex items-center gap-3 py-3">
                      <span className="flex-1 break-all">{board.name}</span>
                      <span className="text-muted-foreground">{board.year}</span>
                      <span className="font-mono text-sm">{board.filled}/25 filled</span>
                      <span className="text-primary">{board.exists ? "Skip" : "New"}</span>
                    </li>
                  ))}
                </ul>
                <p className="text-sm text-muted-foreground">New boards will be public and read-only. Existing IDs are skipped. Missing users are created without admin access.</p>
                <Button variant="outline" type="button" disabled={busy}
                  onClick={() => { setBoards([]); setCsv(""); setError(""); }}>Choose another file</Button>
              </>
            ) : (
              <>
                {result && <p role="status" className="text-success">Restored {result.imported} boards and {result.cells} cells. Created {result.users} users. Skipped {result.skipped} existing boards.</p>}
                <Label htmlFor="file" className="flex gap-2 items-center"><FileSpreadsheet size={20} /> Recovery CSV</Label>
                <Input id="file" name="file" type="file" accept=".csv,text/csv" required disabled={busy}
                  onChange={() => { setResult(null); setError(""); }} />
                <p className="text-sm text-muted-foreground">Include all 25 cells per board. Preview the names and filled cells before publishing. Maximum 100 boards or 1 MiB.</p>
              </>
            )}
            <Button type="submit" className="w-full gap-2" disabled={busy || (!!boards.length && !pending)}>
              {busy ? "Working…" :
                !boards.length ? "Preview CSV" : pending ? `Import ${pending} new board${pending === 1 ? "" : "s"}` : "Already imported"}
            </Button>
          </form>
        )}
      </div>
    </main>
  );
}
