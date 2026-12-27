import { useAuth } from "@clerk/react";
import { Link, Navigate } from "@tanstack/react-router";
import { Moon, Sun } from "lucide-react";
import { useState } from "react";
import { Logo } from "@/components/Logo";
import { ConnectionDemo } from "@/components/landing/ConnectionDemo";
import { DemoRoom, type Mode } from "@/components/landing/DemoRoom";
import { Finale } from "@/components/landing/Finale";
import { Hero } from "@/components/landing/Hero";
import { SessionStory } from "@/components/landing/SessionStory";
import { TwoScreens } from "@/components/landing/TwoScreens";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/hooks/useTheme";

/** Two halves that become one space, from the brackets at the top to the split at the end. */
export default function LandingPage() {
  const { isLoaded, isSignedIn } = useAuth();
  const [mode, setMode] = useState<Mode>("pair");
  if (isLoaded && isSignedIn) return <Navigate to="/dashboard" replace />;
  return (
    <div className="overflow-x-clip">
      <Header />
      <main>
        <Hero mode={mode} onModeChange={setMode} />
        <div className="mx-auto max-w-[76rem] px-4 [perspective:1600px] sm:px-8">
          <div className="scroll-stand">
            <DemoRoom mode={mode} onModeChange={setMode} />
          </div>
        </div>
        <SessionStory />
        <TwoScreens />
        <ConnectionDemo />
        <Finale />
      </main>
    </div>
  );
}

function Header() {
  const { setTheme } = useTheme();
  const toggleTheme = () =>
    setTheme(document.documentElement.classList.contains("dark") ? "light" : "dark");
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between bg-background px-4 sm:px-8">
      <Logo className="text-lg" />
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="Switch theme">
          <Sun className="hidden dark:block" />
          <Moon className="dark:hidden" />
        </Button>
        <Button asChild variant="ghost">
          <Link to="/sign-in/$" params={{ _splat: "" }}>
            Sign in
          </Link>
        </Button>
      </div>
    </header>
  );
}
