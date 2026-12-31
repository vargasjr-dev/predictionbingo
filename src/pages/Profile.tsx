import { useSeason } from "@/hooks/use-season";
import { useMyBoards } from "@/hooks/use-my-boards";
import { currentSeason } from "@/lib/season";
import { StartBoard } from "@/components/StartBoard";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Check, Copy, KeyRound, Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { LoginForm } from "@/components/LoginForm";
import { ServiceAvatar } from "@/components/ServiceAvatar";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { post, useAccount } from "@/hooks/use-account";
import { accountLimit, type ServiceAccount } from "@/lib/service-accounts";

type Panel = { kind: "create" } | { kind: "revoke"; account: ServiceAccount }
  | { kind: "key"; account: ServiceAccount; key: string };

function suggestName() {
  const pick = (words: string[]) => words[Math.floor(Math.random() * words.length)];
  return pick(["Cosmic", "Golden", "Lucky", "Clever", "Swift", "Silver"]) + " " +
    pick(["Owl", "Comet", "Falcon", "Fox", "Otter", "Orion"]);
}

async function request<T>(data: object, signal?: AbortSignal): Promise<T> {
  const response = await post("/api/service-accounts", data, signal);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Unable to manage service accounts.");
  return result;
}

function Services({ userId }: { userId: string }) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["service-accounts", userId],
    queryFn: ({ signal }) => request<{ accounts: ServiceAccount[] }>({ action: "list" }, signal),
    retry: false,
    gcTime: 0,
  });
  const accounts = data?.accounts ?? [];
  const full = accounts.length >= accountLimit;

  function open(next: Panel | null) {
    setError("");
    setCopied(false);
    if (next?.kind === "create") setName(suggestName());
    setPanel(next);
  }

  async function save() {
    if (busy || !panel || panel.kind === "key") return;
    setBusy(true);
    setError("");
    try {
      if (panel.kind === "create") {
        const { account, key } = await request<{ account: ServiceAccount; key: string }>({ action: "create", name });
        open({ kind: "key", account, key });
      } else {
        await request({ action: "revoke", id: panel.account.id });
        open(null);
        toast.success("Service account revoked.");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      await refetch();
      setBusy(false);
    }
  }

  return (
    <section className="mt-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-3 text-xl font-semibold">Service accounts
          {data && <span className="rounded-full bg-secondary px-3 py-1 font-mono text-xs">{accounts.length} / {accountLimit}</span>}
        </h2>
        {data && !full && accounts.length > 0 &&
          <Button disabled={busy} onClick={() => open({ kind: "create" })}><Plus />New account</Button>}
      </div>
      <p className="mt-2 text-sm text-muted-foreground">Give each integration its own identity and API key. You can have up to three.</p>
      <div className="mt-5 divide-y divide-border rounded-2xl border bg-card">
        {isPending ? <p className="p-6" role="status">Loading accounts…</p> : isError ?
          <div className="p-6">Couldn’t load accounts. <Button variant="link" onClick={() => refetch()}>Retry</Button></div>
          : !accounts.length ? (
          <div className="flex flex-col items-center gap-4 px-5 py-10 text-center">
            <div className="flex -space-x-1">{[255, 41, 165].map(seed =>
              <div key={seed} className="rounded-2xl bg-card ring-4 ring-card odd:mt-3"><ServiceAvatar seed={seed} /></div>)}</div>
            <h3 className="mt-1 font-medium">No service accounts yet</h3>
            <Button disabled={busy} onClick={() => open({ kind: "create" })}><Plus />Create service account</Button>
          </div>
        ) : accounts.map(account => (
          <div className="flex items-center gap-3 p-4 sm:gap-4 sm:p-5" key={account.id}>
            <ServiceAvatar seed={account.avatar} />
            <div className="min-w-0 flex-1">
              <h3 className="break-words font-semibold">{account.name}</h3>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <span className="flex items-center gap-1 font-mono"><KeyRound size={13} />••••{account.suffix}</span>
                <span>Created {new Date(account.createdAt).toLocaleDateString()}</span>
              </div>
            </div>
            <Button variant="ghost" size="sm" className="text-red-300" disabled={busy}
              aria-label={`Revoke ${account.name}`} onClick={() => open({ kind: "revoke", account })}>Revoke</Button>
          </div>
        ))}
      </div>
      {full && <p className="mt-3 text-sm text-muted-foreground">Revoke an account to make room for a new one.</p>}

      {panel && <Dialog open onOpenChange={value => { if (!value && !busy) open(null); }}>
        <DialogContent onInteractOutside={event => {
          if (panel.kind === "key") event.preventDefault();
        }} className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl bg-card">
          {panel.kind === "create" && <>
            <DialogTitle>Create service account</DialogTitle>
            <DialogDescription>This key can read your linked boards and change your predictions during the submission window. If you’re an admin, it can also read and score every board.</DialogDescription>
            <form className="space-y-4" onSubmit={event => { event.preventDefault(); void save(); }}>
              <Label htmlFor="service-name">Account name</Label>
              <div className="flex gap-2">
                <Input id="service-name" value={name} required maxLength={60} onChange={event => setName(event.target.value)} />
                <Button variant="outline" type="button" aria-label="Suggest another name" onClick={() => setName(suggestName())}><RefreshCw /></Button>
              </div>
              <Button className="w-full" disabled={busy || !name.trim()}>{busy ? "Creating…" : "Create account"}</Button>
            </form>
          </>}
          {panel.kind === "key" && <>
            <ServiceAvatar seed={panel.account.avatar} />
            <DialogTitle className="break-words">Save the key for {panel.account.name}</DialogTitle>
            <DialogDescription>This is the only time you’ll see the full key. Store it in a secret manager before closing.</DialogDescription>
            <code className="select-all break-all rounded-lg border bg-background p-3 text-sm">{panel.key}</code>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={async () => {
                try { await navigator.clipboard.writeText(panel.key); setCopied(true); }
                catch { setError("Select the key above and copy it manually."); }
              }}>{copied ? <><Check />Copied</> : <><Copy />Copy key</>}</Button>
              <Button disabled={busy} onClick={() => open(null)}>Done</Button>
            </div>
          </>}
          {panel.kind === "revoke" && <>
            <DialogTitle className="break-words pr-5">Revoke {panel.account.name}?</DialogTitle>
            <DialogDescription>This deletes the service account and immediately disables its key. Any integration using it will lose access.</DialogDescription>
            <div className="flex justify-end gap-2">
              <Button disabled={busy} variant="outline" onClick={() => open(null)}>Cancel</Button>
              <Button disabled={busy} variant="destructive" onClick={save}>Revoke account</Button>
            </div>
          </>}
          {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
        </DialogContent>
      </Dialog>}
    </section>
  );
}

function MyBoards() {
  const { isOpen } = useSeason();
  const { data, isPending, isError, refetch } = useMyBoards();
  const season = currentSeason();
  return (
    <section className="mt-8">
      <h2 className="mb-4 text-xl font-semibold">My boards</h2>
      {isPending ? <p role="status">Loading boards…</p> : isError ?
        <Button variant="outline" onClick={() => refetch()}>Retry loading boards</Button> : <>
        {isOpen(season) && !data.some(b => b.year === season) && <StartBoard year={season} />}
        {!data.length && !isOpen(season) && <p>No boards yet. Submissions reopen December 26.</p>}
        {data.length > 0 && <div className="mt-3 divide-y rounded-2xl border bg-card">
          {data.map(board => (
            <div key={board.id} className="flex items-center gap-3 px-4">
              <Link to={`/board/${board.id}`} className="flex flex-1 min-w-0 items-center gap-3 py-4 hover:text-primary">
                <strong>{board.year}</strong>
                <span className="truncate text-sm text-muted-foreground">{board.name}</span>
                <span className="ml-auto shrink-0 font-mono text-sm">{board.score}/25</span>
              </Link>
              {isOpen(board.year) && <Button size="sm" asChild><Link to={`/board/${board.id}/edit`}>Edit</Link></Button>}
            </div>
          ))}
        </div>}
      </>}
    </section>
  );
}

export default function Profile() {
  const { data: account, isPending, isError, refetch } = useAccount();
  return (
    <main className="min-h-screen bg-gradient-hero">
      <div className="mx-auto max-w-3xl px-4 pb-16 pt-4 sm:px-8 sm:pt-6">
        <Button asChild variant="ghost"><Link to="/"><ArrowLeft />Back to boards</Link></Button>
        <h1 className="mb-6 mt-10 text-3xl font-bold">Your profile</h1>
        {isPending ? <p role="status">Checking session…</p> : isError ?
          <Button onClick={() => refetch()}>Retry sign-in check</Button> : !account ?
          <div className="mx-auto max-w-sm rounded-2xl border bg-card p-6"><LoginForm /></div> : <>
            <header className="flex items-center gap-4 rounded-2xl border bg-card p-5">
              <Avatar className="size-16 shrink-0">
                {account.image && <AvatarImage src={account.image} alt="" referrerPolicy="no-referrer" />}
                <AvatarFallback className="bg-primary text-xl font-bold text-primary-foreground">
                  {account.name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 break-words">
                <h2 className="text-xl font-bold">{account.name}</h2>
                <p className="text-sm text-muted-foreground">{account.email}</p>
              </div>
            </header>
            <MyBoards />
            <Services key={account.userId} userId={account.userId} />
          </>}
      </div>
    </main>
  );
}
