import {
  Link,
  Outlet,
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
} from "@tanstack/react-router";
import { PageLoader } from "@/components/Feedback";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";

function FullPageMessage({ title, text }: { title: string; text: string }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-start justify-center gap-4 p-6">
      <Logo />
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="text-muted-foreground">{text}</p>
      <Button asChild>
        <Link to="/" reloadDocument>
          Go to the start page
        </Link>
      </Button>
    </main>
  );
}

const root = createRootRoute({
  component: Outlet,
  notFoundComponent: () => (
    <FullPageMessage title="Page not found" text="The link may be old or mistyped." />
  ),
  errorComponent: ({ error }) => {
    console.error(error);
    return <FullPageMessage title="Something broke" text="Reload to continue. Your data is safe." />;
  },
});

const authSearch = (search: Record<string, unknown>): { redirect?: string } =>
  typeof search.redirect === "string" ? { redirect: search.redirect } : {};

const landing = createRoute({
  getParentRoute: () => root,
  path: "/",
  component: lazyRouteComponent(() => import("@/pages/LandingPage")),
});
const signIn = createRoute({
  getParentRoute: () => root,
  path: "/sign-in/$",
  validateSearch: authSearch,
  component: lazyRouteComponent(() => import("@/pages/AuthPages"), "SignInPage"),
});
const signUp = createRoute({
  getParentRoute: () => root,
  path: "/sign-up/$",
  validateSearch: authSearch,
  component: lazyRouteComponent(() => import("@/pages/AuthPages"), "SignUpPage"),
});

const authed = createRoute({
  getParentRoute: () => root,
  id: "protected",
  // Visitors on the start page don't download the signed-in app.
  component: lazyRouteComponent(() => import("@/components/RequireAuth"), "RequireAuth"),
});
const room = createRoute({
  getParentRoute: () => authed,
  path: "/m/$code",
  component: lazyRouteComponent(() => import("@/pages/MeetingRoomPage")),
});
const app = createRoute({
  getParentRoute: () => authed,
  id: "app",
  component: lazyRouteComponent(() => import("@/components/Layout"), "Layout"),
});

const listPages = () => import("@/pages/MeetingListPages");
const dashboard = createRoute({
  getParentRoute: () => app,
  path: "/dashboard",
  component: lazyRouteComponent(() => import("@/pages/DashboardPage")),
});
const meetings = createRoute({
  getParentRoute: () => app,
  path: "/meetings",
  component: lazyRouteComponent(listPages, "MeetingsPage"),
});
const pair = createRoute({
  getParentRoute: () => app,
  path: "/pair",
  component: lazyRouteComponent(listPages, "PairPage"),
});
const interviews = createRoute({
  getParentRoute: () => app,
  path: "/interviews",
  component: lazyRouteComponent(listPages, "InterviewsPage"),
});
const history = createRoute({
  getParentRoute: () => app,
  path: "/history",
  component: lazyRouteComponent(listPages, "HistoryPage"),
});
const historyDetail = createRoute({
  getParentRoute: () => app,
  path: "/history/$code",
  component: lazyRouteComponent(() => import("@/pages/HistoryDetailPage")),
});
const settings = createRoute({
  getParentRoute: () => app,
  path: "/settings",
  component: lazyRouteComponent(() => import("@/pages/SettingsPage")),
});
const profile = createRoute({
  getParentRoute: () => app,
  path: "/profile",
  component: lazyRouteComponent(() => import("@/pages/ProfilePage")),
});

export const router = createRouter({
  routeTree: root.addChildren([
    landing,
    signIn,
    signUp,
    authed.addChildren([
      room,
      app.addChildren([
        dashboard,
        meetings,
        pair,
        interviews,
        history,
        historyDetail,
        settings,
        profile,
      ]),
    ]),
  ]),
  defaultPreload: "intent",
  defaultPendingComponent: PageLoader,
  scrollRestoration: true,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
