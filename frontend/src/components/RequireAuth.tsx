import { useAuth } from "@clerk/react";
import { Outlet, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { SocketProvider } from "@/hooks/useSocket";
import { PageLoader } from "./Feedback";
import { IncomingCalls } from "./IncomingCalls";
import { NameGate } from "./NameGate";

/** Everything below this needs a session. The API enforces the same on its side. */
export function RequireAuth() {
  const { isLoaded, isSignedIn, userId } = useAuth();
  if (!isLoaded) return <PageLoader label="Checking your session" />;
  if (!isSignedIn) return <RedirectToSignIn />;
  return (
    <NameGate key={userId}>
      <SocketProvider>
        <IncomingCalls />
        <Outlet />
      </SocketProvider>
    </NameGate>
  );
}

function RedirectToSignIn() {
  const router = useRouter();
  // Read once. Following the live location would redirect the redirect, forever.
  const [redirect] = useState(() => router.state.location.href);
  useEffect(() => {
    void router.navigate({
      to: "/sign-in/$",
      params: { _splat: "" },
      search: { redirect },
      replace: true,
    });
  }, [router, redirect]);
  return <PageLoader label="Redirecting to sign in" />;
}
