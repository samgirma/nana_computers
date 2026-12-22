import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useLocation,
  useNavigate,
} from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { Loader2, Send, ShieldAlert } from "lucide-react";

import { ThemeProvider } from "../providers/theme";
import { LocaleProvider } from "../providers/locale";
import { useTelegramWebApp } from "../hooks/use-telegram-webapp";
import { useSession } from "../hooks/use-session";
import { getTelegramInitData } from "../lib/telegram";
import { env } from "../lib/env";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-fluid-4xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ reset }: { error: Error; reset: () => void }) {
  const router = useRouter();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function TelegramOnlyGate({ children }: { children: React.ReactNode }) {
  const { isReady } = useTelegramWebApp();
  const { data: session, isLoading: sessionLoading, isFetching } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const redirectedAdminRef = useRef(false);

  const initData = getTelegramInitData();

  useEffect(() => {
    try {
      const s = document.createElement("style");
      s.textContent = ":root{--svh:100svh;--dvh:100dvh}";
      if (window.CSS && CSS.supports && CSS.supports("height:100svh")) {
        document.head.appendChild(s);
      }
    } catch {
      // ignore
    }
  }, []);

  // When an admin opens the Mini App at "/", land directly on the Admin Dashboard
  useEffect(() => {
    if (
      !redirectedAdminRef.current &&
      session?.authenticated &&
      session?.isAdmin &&
      location.pathname === "/"
    ) {
      redirectedAdminRef.current = true;
      navigate({ to: "/admin", replace: true });
    }
  }, [session?.authenticated, session?.isAdmin, location.pathname, navigate]);

  if (!isReady || (Boolean(initData) && (sessionLoading || (isFetching && !session?.authenticated)))) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-foreground">
        <Loader2 className="h-7 w-7 animate-spin text-brand" />
        <p className="mt-3 text-xs text-muted-foreground">Verifying Telegram session...</p>
      </div>
    );
  }

  if (!initData || !session?.authenticated) {
    const botUsername = env.TELEGRAM_BOT_USERNAME.replace(/^@/, "");
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-6 text-foreground">
        <div className="max-w-sm rounded-3xl border border-border bg-card p-8 text-center shadow-elegant">
          <div className="mx-auto mb-4 grid h-14 w-14 place-content-center rounded-full bg-brand/15 text-brand">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <p className="text-xs uppercase tracking-[0.2em] text-brand">Nano Computech</p>
          <h1 className="mt-2 font-display text-2xl font-semibold">Open in Telegram</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            This storefront is only available inside the Telegram Mini App with verified session data.
          </p>
          <a
            href={`https://t.me/${botUsername}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-brand px-5 py-3 text-sm font-semibold text-primary-foreground shadow-sm"
          >
            <Send className="h-4 w-4" />
            Launch @{botUsername}
          </a>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <LocaleProvider>
          <TelegramOnlyGate>
            <Outlet />
          </TelegramOnlyGate>
        </LocaleProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
