import { ClerkProvider, useAuth } from "@clerk/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider, useTheme } from "@/hooks/useTheme";
import { setTokenSource } from "@/lib/api";
import { config } from "@/lib/config";
import { queryClient } from "@/lib/query-client";
import { router } from "@/router";

/** Clerk's components read the same design tokens as the rest of the app. */
const clerkAppearance = {
  variables: {
    colorPrimary: "var(--primary)",
    colorPrimaryForeground: "var(--primary-foreground)",
    colorBackground: "var(--card)",
    colorForeground: "var(--foreground)",
    colorMutedForeground: "var(--muted-foreground)",
    colorInput: "var(--background)",
    colorInputForeground: "var(--foreground)",
    colorNeutral: "var(--foreground)",
    colorDanger: "var(--destructive)",
    fontFamily: "var(--font-sans)",
    borderRadius: "var(--radius)",
  },
};

export default function App() {
  return (
    <ThemeProvider>
      <ClerkProvider
        publishableKey={config.clerkKey}
        appearance={clerkAppearance}
        signInUrl="/sign-in"
        signUpUrl="/sign-up"
        afterSignOutUrl="/"
        routerPush={(href) => router.navigate({ href })}
        routerReplace={(href) => router.navigate({ href, replace: true })}
      >
        <QueryClientProvider client={queryClient}>
          <SessionBridge>
            <TooltipProvider>
              <RouterProvider router={router} />
              <ThemedToaster />
            </TooltipProvider>
          </SessionBridge>
        </QueryClientProvider>
      </ClerkProvider>
    </ThemeProvider>
  );
}

/** Gives the API client its tokens, and never lets one account see another's cache. */
function SessionBridge({ children }: { children: ReactNode }) {
  const { getToken, userId } = useAuth();
  const [cacheOwner, setCacheOwner] = useState(userId);
  // Set while rendering, because children already fetch in their first effects.
  setTokenSource(getToken);

  if (userId !== cacheOwner) {
    queryClient.clear();
    setCacheOwner(userId);
  }
  return children;
}

function ThemedToaster() {
  const { theme } = useTheme();
  return <Toaster theme={theme} position="top-center" />;
}
