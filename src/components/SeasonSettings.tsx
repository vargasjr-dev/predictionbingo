import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { lockDatesKey, useSeason } from "@/hooks/use-season";
import { post } from "@/hooks/use-account";
import { currentSeason, lockDate, type LockDates } from "@/lib/season";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";

export function SeasonSettings() {
  const [year, setYear] = useState(currentSeason);
  const [draft, setDraft] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const { data, isError, refetch } = useSeason();
  const client = useQueryClient();
  const saved = lockDate(year, data);
  const day = draft ?? saved;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      const response = await post("/api/admin", { action: "setLockDate", year, lockDate: day });
      if (!response.ok) throw new Error();
      await client.cancelQueries({ queryKey: lockDatesKey });
      client.setQueryData<LockDates>(lockDatesKey, old => ({ ...old, [year]: day }));
      setDraft(null);
      setMessage(`Saved the ${year} lock date.`);
    } catch {
      setMessage("Couldn’t save the date. Check your access and try again.");
    } finally {
      setSaving(false);
    }
  }

  if (isError) return <Button variant="outline" onClick={() => refetch()}>Retry loading lock dates</Button>;
  if (!data) return <p>Loading lock dates…</p>;
  return (
    <form className="rounded-xl border bg-card p-6 space-y-4" onSubmit={submit}>
      <h2 className="text-lg font-semibold">Board lock date</h2>
      <p className="text-sm text-muted-foreground">
        Editing starts December 26, {year - 1} and stays open through the selected day in UTC.
        Changing this date can reopen or close submissions immediately.
      </p>
      <div className="flex flex-wrap gap-3 items-end">
        <div className="space-y-2">
          <Label htmlFor="season">Board year</Label>
          <select id="season" disabled={saving} value={year} className="block h-10 rounded-md border bg-background px-3"
            onChange={e => { setYear(Number(e.target.value)); setDraft(null); setMessage(""); }}>
            {Array.from({ length: currentSeason() + 11 - 2026 }, (_, i) =>
              <option key={i} value={2026 + i}>{2026 + i}</option>)}
          </select>
        </div>
        <div className="space-y-2 flex-1 min-w-40">
          <Label htmlFor="lockDate">Last day to edit</Label>
          <Input type="date" id="lockDate" required disabled={saving} value={day}
            min={`${year - 1}-12-26`} max={`${year}-12-25`}
            className="[color-scheme:dark]" onChange={e => { setDraft(e.target.value); setMessage(""); }} />
        </div>
        <Button disabled={saving || saved === day}>{saving ? "Saving…" : "Save lock date"}</Button>
      </div>
      {message && <p role="status" className="text-sm">{message}</p>}
    </form>
  );
}
