import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, FileSpreadsheet, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Preview = { id: string; name: string; year: number; filled: number; exists: boolean };
type Result = { imported: number; users: number; cells: number; skipped: number };

export default function Admin() {
  const [key, setKey] = useState("");
  const [signedIn, setSignedIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [csv, setCsv] = useState("");
  const [boards, setBoards] = useState<Preview[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const pending = boards.filter(b => !b.exists).length;

  function signOut() {
    setKey("");
    setSignedIn(false);
    setCsv("");
    setBoards([]);
    setResult(null);
    setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const action = !signedIn ? "login" : boards.length ? "import" : "preview";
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
      const response = await fetch("/api/admin", {
        method: "POST",
        headers: { Authorization: `Bearer ${key.trim()}`, "Content-Type": "application/json" },
        body: JSON.stringify({ action, csv: contents }),
      });
      if (response.status === 403) signOut();
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to process this request.");
      if (action === "login") setSignedIn(true);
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
          {signedIn && <Button variant="outline" disabled={busy} onClick={signOut}>Sign out</Button>}
        </div>
        <header>
          <p className="text-sm font-mono uppercase tracking-widest text-primary">Administration</p>
          <h1 className="mt-2 text-3xl font-bold">Recover boards</h1>
        </header>
        <form onSubmit={submit} className="rounded-xl border bg-card p-6 space-y-5">
          {!signedIn ? (
            <>
              <Label htmlFor="key">Administrator key</Label>
              <Input id="key" type="password" autoComplete="off" required value={key}
                onChange={e => setKey(e.target.value)} disabled={busy} />
              <p className="text-sm text-muted-foreground">Your key stays in memory until you leave this page or sign out.</p>
            </>
          ) : boards.length ? (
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
          {error && <p role="alert" className="text-red-300">{error}</p>}
          <Button type="submit" className="w-full gap-2" disabled={busy || (!!boards.length && !pending)}>
            {busy ? "Working…" : !signedIn ? <><LockKeyhole size={16} /> Sign in</> :
              !boards.length ? "Preview CSV" : pending ? `Import ${pending} new board${pending === 1 ? "" : "s"}` : "Already imported"}
          </Button>
        </form>
      </div>
    </main>
  );
}
