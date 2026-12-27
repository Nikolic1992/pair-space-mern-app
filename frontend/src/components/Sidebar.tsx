import { useAuth } from "@clerk/react";
import { Link } from "@tanstack/react-router";
import {
  ClipboardCheck,
  Code2,
  History,
  LayoutDashboard,
  LogOut,
  Moon,
  Settings,
  Sun,
  User,
  Video,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/hooks/queries";
import { useTheme } from "@/hooks/useTheme";
import { Logo } from "./Logo";
import { UserAvatar } from "./UserAvatar";

const NAV = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/meetings", label: "Meetings", icon: Video },
  { to: "/pair", label: "Pair programming", icon: Code2 },
  { to: "/interviews", label: "Interviews", icon: ClipboardCheck },
  { to: "/history", label: "Meeting history", icon: History },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex h-full flex-col gap-6 p-3">
      <Link to="/dashboard" onClick={onNavigate} className="rounded-md px-2 pt-2">
        <Logo />
      </Link>
      <nav aria-label="Main" className="flex-1">
        <ul className="grid gap-0.5">
          {NAV.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <Link
                to={to}
                onClick={onNavigate}
                className="flex items-center gap-2.5 rounded-md px-2 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                activeProps={{ className: "bg-accent font-medium !text-foreground" }}
              >
                <Icon className="size-4" aria-hidden="true" />
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <UserMenu onNavigate={onNavigate} />
    </div>
  );
}

function UserMenu({ onNavigate }: { onNavigate?: () => void }) {
  const { signOut } = useAuth();
  const { data: me } = useMe();
  const { setTheme } = useTheme();
  const toggleTheme = () =>
    setTheme(document.documentElement.classList.contains("dark") ? "light" : "dark");

  return (
    <div className="flex items-center gap-1">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="h-11 min-w-0 flex-1 justify-start gap-2.5 px-2">
            {me ? (
              <>
                <UserAvatar user={me} self className="size-7 text-xs" />
                <span className="truncate">{me.name}</span>
              </>
            ) : (
              <Skeleton className="h-7 w-full" />
            )}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" side="top" className="w-52">
          <DropdownMenuItem asChild>
            <Link to="/profile" onClick={onNavigate}>
              <User /> Profile
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => void signOut()}>
            <LogOut /> Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="Switch theme">
        <Sun className="hidden dark:block" />
        <Moon className="dark:hidden" />
      </Button>
    </div>
  );
}
