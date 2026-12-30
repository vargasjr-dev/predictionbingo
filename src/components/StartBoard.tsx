import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { post } from "@/hooks/use-account";
import { Button } from "@/components/ui/button";

export function StartBoard({ year }: { year: number }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  async function start() {
    setBusy(true);
    try {
      const response = await post("/api/boards", { action: "start" });
      if (!response.ok) throw new Error();
      const { id } = await response.json();
      navigate(`/board/${id}/edit`);
    } catch {
      toast.error("Couldn’t open your board. Please try again.");
      setBusy(false);
    }
  }

  return <Button onClick={start} disabled={busy}>{busy ? "Opening…" : `Start my ${year} board`}</Button>;
}
