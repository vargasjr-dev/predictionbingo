import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { post, useAccount } from "@/hooks/use-account";

export function LoginForm({ initialRegister = false, onSuccess }: { initialRegister?: boolean; onSuccess?: () => void }) {
  const id = useId();
  const { refetch } = useAccount();
  const [register, setRegister] = useState(initialRegister);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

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
      const { data } = await refetch();
      if (!data) setError("Could not confirm your session. Please try again.");
      else onSuccess?.();
    } catch {
      setError("Unable to connect. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="space-y-5" onSubmit={authenticate}>
      <h2 className="text-xl font-semibold">{register ? "Create an account" : "Sign in"}</h2>
      {register && <div className="space-y-2">
        <Label htmlFor={id + "-name"}>Name</Label>
        <Input id={id + "-name"} name="name" autoComplete="name" required maxLength={150} />
      </div>}
      <div className="space-y-2">
        <Label htmlFor={id + "-email"}>Email</Label>
        <Input id={id + "-email"} name="email" autoComplete="email" type="email" required />
      </div>
      <div className="space-y-2">
        <Label htmlFor={id + "-password"}>Password</Label>
        <Input id={id + "-password"} name="password" type="password" required minLength={12}
          autoComplete={register ? "new-password" : "current-password"} />
        {register && <p className="text-sm text-muted-foreground">Use at least 12 characters.</p>}
      </div>
      {error && <p role="alert" className="text-red-300">{error}</p>}
      <Button type="submit" className="w-full" disabled={busy}>{register ? "Create account" : "Sign in"}</Button>
      <Button type="button" variant="link" className="w-full" disabled={busy}
        onClick={() => { setRegister(!register); setError(""); }}>
        {register ? "Already registered? Sign in" : "Create an account"}
      </Button>
    </form>
  );
}
