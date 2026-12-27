import { SignIn, SignUp, useAuth } from "@clerk/react";
import { Link, Navigate, useSearch } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { PageLoader } from "@/components/Feedback";
import { Logo } from "@/components/Logo";
import { safeRedirect } from "@/lib/meeting-link";

function AuthShell({ redirect, children }: { redirect: string; children: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  if (isLoaded && isSignedIn) return <Navigate to={redirect} replace />;
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-8 px-4 py-10">
      <Link to="/" className="rounded-md">
        <Logo className="text-lg" />
      </Link>
      {isLoaded ? children : <PageLoader label="Loading sign-in" />}
    </main>
  );
}

const withRedirect = (path: string, redirect: string) =>
  `${path}?redirect=${encodeURIComponent(redirect)}`;

export function SignInPage() {
  const redirect = safeRedirect(useSearch({ from: "/sign-in/$" }).redirect);
  return (
    <AuthShell redirect={redirect}>
      <SignIn
        routing="path"
        path="/sign-in"
        signUpUrl={withRedirect("/sign-up", redirect)}
        forceRedirectUrl={redirect}
        signUpForceRedirectUrl={redirect}
      />
    </AuthShell>
  );
}

export function SignUpPage() {
  const redirect = safeRedirect(useSearch({ from: "/sign-up/$" }).redirect);
  return (
    <AuthShell redirect={redirect}>
      <SignUp
        routing="path"
        path="/sign-up"
        signInUrl={withRedirect("/sign-in", redirect)}
        forceRedirectUrl={redirect}
        signInForceRedirectUrl={redirect}
      />
    </AuthShell>
  );
}
