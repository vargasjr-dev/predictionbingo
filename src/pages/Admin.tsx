import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Preview = { id: string; name: string; year: number; filled: number; exists: boolean };
type Result = { imported: number; users: number; cells: number; skipped: number };

function post(url: string, data: object) {
  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}

export default function Admin() {
  const [account, setAccount] = useState<{ userId: string; isAdmin: boolean } | null>(null);
  const [checking, setChecking] = useState(true);
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [csv, setCsv] = useState("");
  const [boards, setBoards] = useState<Preview[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const pending = boards.filter(b => !b.exists).length;

  async function checkAccess() {
    setChecking(true);
    setError("");
    try {
      const response = await post("/api/admin", { action: "status" });
      if (response.status === 401) return setAccount(null);
      if (!response.ok) throw new Error();
      setAccount(await response.json());
    } catch {
      setAccount(null);
      setError("Unable to check access. Please reload the page.");
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => { void checkAccess(); }, []);

  async function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError("");
    try {
      const response = await post(register ? "/api/auth/sign-up/email" : "/api/auth/sign-in/email", fields);
      if (!response.ok) {
        setError(register ? "Could not create account. Try signing in." : "Sign-in failed. Check your email and password.");
        return;
      }
      await checkAccess();
    } catch {
      setError("Unable to connect. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    try {
      const response = await post("/api/auth/sign-out", {});
      if (!response.ok) throw new Error();
      setAccount(null);
      setCsv("");
      setBoards([]);
      setResult(null);
      setRegister(false);
      setError("");
    } catch {
      setError("Unable to sign out. Try again.");
    } finally {
      setBusy(false);
    }
  }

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
    <main className="min-h-screen bg-gradient-hero px-5 py-12">
      <div className="mx-auto max-w-2xl space-y-8">
        <div className="flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-2 text-muted-foreground hover:text-primary">
            <ArrowLeft size={16} /> Prediction Bingo
          </Link>
          {account && <Button variant="outline" disabled={busy} onClick={signOut}>Sign out</Button>}
        </div>
        <header>
          <p className="text-sm font-mono uppercase tracking-widest text-primary">Administration</p>
          <h1 className="mt-2 text-3xl font-bold">Recover boards</h1>
        </header>
        {error && <p role="alert" className="text-red-300">{error}</p>}
        {checking ? (
          <p role="status">Checking access…</p>
        ) : !account ? (
          <form className="rounded-xl border bg-card p-6 space-y-5" onSubmit={authenticate}>
            <h2 className="text-xl font-semibold">{register ? "Create an account" : "Sign in"}</h2>
            {register && <div className="space-y-2">
              <Label htmlFor="name">Name</Label>
              <Input id="name" name="name" autoComplete="name" required maxLength={150} />
            </div>}
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" name="email" autoComplete="email" type="email" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input id="password" name="password" type="password" required minLength={12}
                autoComplete={register ? "new-password" : "current-password"} />
              {register && <p className="text-sm text-muted-foreground">Use at least 12 characters.</p>}
            </div>
            <Button type="submit" className="w-full" disabled={busy}>{register ? "Create account" : "Sign in"}</Button>
            <Button type="button" variant="link" className="w-full" disabled={busy}
              onClick={() => { setRegister(!register); setError(""); }}>
              {register ? "Already registered? Sign in" : "Create an account"}
            </Button>
          </form>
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
