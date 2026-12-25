import { Link } from "react-router-dom";
import { LogIn, LogOut, UserRound, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { LoginForm } from "@/components/LoginForm";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAccount } from "@/hooks/use-account";

export function AccountMenu() {
  const { data: account, signOut, isPending } = useAccount();
  const initials = (account?.name?.trim() || account?.email || "")
    .split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join("").toUpperCase();

  return (
    <nav aria-label="Account" className="absolute top-4 right-4 z-30 sm:right-8 sm:top-6">
      {isPending ? (
        <div className="h-10 w-10 animate-pulse rounded-full bg-secondary" aria-label="Checking session" role="status" />
      ) : account ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button aria-label="Profile menu" className="rounded-full ring-2 ring-primary/60 transition hover:ring-primary focus-visible:outline-none focus-visible:ring-primary">
              <Avatar>
                {account.image && <AvatarImage src={account.image} alt="" referrerPolicy="no-referrer" />}
                <AvatarFallback className="bg-primary text-sm font-bold text-primary-foreground">{initials}</AvatarFallback>
              </Avatar>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={10} className="w-60">
            <DropdownMenuLabel>
              <p className="truncate">{account.name}</p>
              <p className="truncate text-xs font-normal text-muted-foreground">{account.email}</p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link to="/profile"><UserRound className="mr-2 h-4 w-4" />Profile</Link>
            </DropdownMenuItem>
            {account.isAdmin && (
              <DropdownMenuItem asChild>
                <Link to="/admin"><ShieldCheck className="mr-2 h-4 w-4" />Admin</Link>
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={() => { signOut().catch(() => toast.error("Unable to sign out. Try again.")); }}>
              <LogOut className="mr-2 h-4 w-4" />Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="outline" className="gap-2 rounded-full border-primary/40 text-primary">
              <LogIn className="h-4 w-4" />Log in
            </Button>
          </DialogTrigger>
          <DialogContent aria-describedby={undefined} className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-xl bg-card">
            <DialogTitle className="sr-only">Prediction Bingo account</DialogTitle>
            <LoginForm />
          </DialogContent>
        </Dialog>
      )}
    </nav>
  );
}
