"use client";

import { isTradingPath } from "@/lib/trading-mode";
import { useShowTrading } from "@/lib/store/hooks";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Bell, Search, Settings2, ShieldAlert } from "lucide-react";
import {
  SocialSessionContext,
  sb,
  useSocial,
  useSocialAccount,
} from "@/lib/social/account";
import { useSocialBadges } from "@/lib/social/badges";
import {
  SOCIAL_EXTRA,
  SOCIAL_NAV,
  SOCIAL_STAFF,
  socialActive,
} from "@/lib/social/nav";
import { profileHref } from "@/lib/social/format";
import { PageTransition } from "@/components/shell/wallpaper-layer";
import { Skeleton } from "@/components/ui/panel";
import { Avatar } from "./avatar";
import { BackgroundButton } from "./background-button";
import { SocialSetupState } from "./setup-state";
import { SocialOnboarding } from "./onboarding";
import { SocialAside } from "./aside";
import { cn } from "@/lib/utils";

// One cache for the whole visit: navigating between sections keeps loaded data.
let client: QueryClient | null = null;
function queryClient() {
  client ??= new QueryClient({
    defaultOptions: {
      queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: 1 },
    },
  });
  return client;
}

export function SocialShell({ children }: { children: React.ReactNode }) {
  return (
    <QueryClientProvider client={queryClient()}>
      <Gate>{children}</Gate>
    </QueryClientProvider>
  );
}

function Gate({ children }: { children: React.ReactNode }) {
  const { status, account, refetch } = useSocialAccount();
  const session = useMemo(
    () =>
      account?.profile
        ? { userId: account.userId, me: account.me, profile: account.profile }
        : null,
    [account],
  );
  if (status === "loading") return <ShellSkeleton />;
  if (status === "onboarding") return <SocialOnboarding />;
  if (status !== "ready" || !session)
    return (
      <SocialSetupState
        status={status === "ready" ? "error" : status}
        onRetry={() => void refetch()}
      />
    );
  return (
    <SocialSessionContext.Provider value={session}>
      <Layout>{children}</Layout>
      <SocialRealtime />
    </SocialSessionContext.Provider>
  );
}

/** Shown while the moderation team has suspended the account. */
function SuspensionNotice() {
  const { me } = useSocial();
  const [now] = useState(Date.now);
  const until = me.suspended_until ? new Date(me.suspended_until) : null;
  if (!until || until.getTime() <= now) return null;
  return (
    <p
      role="status"
      className="mx-auto mb-4 flex max-w-2xl items-start gap-2.5 rounded-2xl border border-orange/25 bg-orange/10 px-4 py-3 text-[13px] text-fg/90 xl:max-w-none"
      data-testid="suspension-notice"
    >
      <ShieldAlert className="mt-0.5 size-4 shrink-0 text-orange" />
      <span>
        Tu cuenta está suspendida hasta el{" "}
        {until.toLocaleString("es-ES", {
          day: "numeric",
          month: "long",
          hour: "2-digit",
          minute: "2-digit",
        })}{" "}
        por incumplir las normas. Puedes leer, pero no publicar, comentar,
        escribir mensajes ni abrir salas.
      </span>
    </p>
  );
}

function ShellSkeleton() {
  return (
    <div
      className="flex gap-5 lg:pt-2"
      aria-busy="true"
      aria-label="Cargando Social Hub"
    >
      <Skeleton className="hidden h-[70dvh] w-16 rounded-3xl lg:block 2xl:w-52" />
      <div className="mx-auto w-full max-w-2xl space-y-4">
        <Skeleton className="h-10 w-48" />
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-40 rounded-[var(--radius)]" />
        ))}
      </div>
    </div>
  );
}

/** Pages that use the full width (two-pane layouts) hide the right panel. */
const WIDE = /^\/app\/social\/(messages|communities\/[^/]+|live\/[^/]+)/;

function Layout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const wide = WIDE.test(pathname);
  return (
    <div className="flex gap-5 lg:pt-2" data-testid="social-shell">
      <Rail pathname={pathname} />
      <div className="min-w-0 flex-1">
        <TopBar pathname={pathname} />
        <SuspensionNotice />
        <div className={cn("mx-auto", !wide && "max-w-2xl xl:max-w-none")}>
          <PageTransition exact>{children}</PageTransition>
        </div>
      </div>
      {!wide && <SocialAside className="hidden w-[300px] shrink-0 xl:block" />}
    </div>
  );
}

function useHrefs() {
  const { profile } = useSocial();
  return (href: string) =>
    href === "/app/social/profile" ? profileHref(profile.username) : href;
}

function Rail({ pathname }: { pathname: string }) {
  const trading = useShowTrading();
  const { me } = useSocial();
  const badges = useSocialBadges();
  const hrefOf = useHrefs();
  const items = [
    ...SOCIAL_NAV.filter((n) => trading || !isTradingPath(n.href)),
    ...SOCIAL_EXTRA,
    ...(me.staff ? [SOCIAL_STAFF] : []),
  ];
  const count: Record<string, number> = {
    "/app/social/messages": badges.messages,
    "/app/social/notifications": badges.notifications,
  };
  return (
    <nav
      aria-label="Social Hub"
      className="glass glass-subtle sticky top-4 hidden h-fit max-h-[calc(100dvh-2rem)] w-16 shrink-0 flex-col gap-0.5 overflow-y-auto !rounded-3xl p-2 lg:flex 2xl:w-52"
    >
      <p className="hidden px-3 pt-2 pb-2 text-[10px] font-semibold tracking-[0.16em] text-accent uppercase 2xl:block">
        Social Hub
      </p>
      {items.map((n, i) => {
        const Icon = n.icon;
        const active = socialActive(pathname, n.href);
        const c = count[n.href] ?? 0;
        return (
          <div key={n.href}>
            {i === SOCIAL_NAV.length && <div className="hairline my-1.5" />}
            <Link
              href={hrefOf(n.href)}
              aria-current={active ? "page" : undefined}
              title={n.label}
              className={cn(
                "group relative flex h-10 items-center justify-center gap-3 rounded-xl text-[13px] font-medium transition-colors 2xl:justify-start 2xl:px-3",
                active ? "text-fg" : "text-muted hover:text-fg",
              )}
            >
              {active && (
                <motion.span
                  layoutId="social-rail-active"
                  className="absolute inset-0 rounded-xl border border-accent/25 bg-gradient-to-r from-accent/[0.16] to-accent/[0.04]"
                  transition={{ type: "spring", stiffness: 420, damping: 36 }}
                />
              )}
              <Icon
                className={cn(
                  "relative size-[18px] shrink-0",
                  active && "text-accent",
                )}
              />
              <span className="relative hidden truncate 2xl:inline">
                {n.label}
              </span>
              {c > 0 && (
                <span className="absolute top-1 right-1 grid min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-black 2xl:static 2xl:ml-auto">
                  {c > 99 ? "99+" : c}
                </span>
              )}
            </Link>
          </div>
        );
      })}
    </nav>
  );
}

function sectionTitle(pathname: string) {
  const all = [...SOCIAL_NAV, ...SOCIAL_EXTRA, SOCIAL_STAFF];
  return (
    all.find(
      (n) => n.href !== "/app/social" && socialActive(pathname, n.href),
    ) ?? all[0]
  );
}

function TopBar({ pathname }: { pathname: string }) {
  const { profile } = useSocial();
  const badges = useSocialBadges();
  const section = sectionTitle(pathname);
  const Icon = section.icon;
  return (
    <header className="mb-4 flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="grid size-9 place-items-center rounded-xl border border-white/10 bg-accent/10 text-accent">
          <Icon className="size-[18px]" />
        </span>
        <div className="min-w-0">
          <p className="text-[10px] font-semibold tracking-[0.16em] text-accent uppercase">
            Social Hub
          </p>
          <h1 className="truncate font-display text-lg leading-tight font-semibold tracking-tight">
            {section.label}
          </h1>
        </div>
      </div>
      <div className="flex items-center gap-1.5">
        <BackgroundButton />
        <Link
          href="/app/social/explore"
          aria-label="Buscar"
          className="grid size-9 place-items-center rounded-xl text-muted transition hover:bg-white/[0.06] hover:text-fg"
        >
          <Search className="size-[18px]" />
        </Link>
        <Link
          href="/app/social/notifications"
          aria-label={`Notificaciones${badges.notifications ? ` (${badges.notifications} sin leer)` : ""}`}
          data-testid="social-bell"
          className="relative grid size-9 place-items-center rounded-xl text-muted transition hover:bg-white/[0.06] hover:text-fg"
        >
          <Bell className="size-[18px]" />
          {badges.notifications > 0 && (
            <span
              className="absolute top-0.5 right-0.5 grid min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-black"
              data-testid="social-bell-count"
            >
              {badges.notifications > 99 ? "99+" : badges.notifications}
            </span>
          )}
        </Link>
        <Link
          href="/app/social/settings"
          aria-label="Privacidad y ajustes"
          className="grid size-9 place-items-center rounded-xl text-muted transition hover:bg-white/[0.06] hover:text-fg lg:hidden"
        >
          <Settings2 className="size-[18px]" />
        </Link>
        <Avatar profile={profile} size={34} link />
      </div>
    </header>
  );
}

/**
 * One private realtime channel per user ("user:<id>") keeps the unread counters
 * fresh. Opened while Social Hub is on screen; closed when leaving it.
 */
function SocialRealtime() {
  const { userId } = useSocial();
  const qc = useQueryClient();
  const setBadges = useSocialBadges((s) => s.set);

  const unread = useQuery({
    queryKey: ["social", "unread"],
    queryFn: async () => {
      const c = sb();
      const [n, m] = await Promise.all([
        c
          .from("social_notifications")
          .select("id", { count: "exact", head: true })
          .is("read_at", null),
        c.rpc("social_unread_conversations").then(
          (r) => r,
          () => ({ data: 0, error: null }),
        ),
      ]);
      return {
        notifications: n.count ?? 0,
        messages: typeof m.data === "number" ? m.data : 0,
      };
    },
    refetchInterval: 120_000,
  });

  useEffect(() => {
    if (unread.data) setBadges(unread.data);
  }, [unread.data, setBadges]);

  useEffect(() => {
    const c = sb();
    let ch: ReturnType<typeof c.channel> | null = null;
    let cancelled = false;
    void (async () => {
      await c.realtime.setAuth();
      if (cancelled) return;
      ch = c
        .channel(`user:${userId}`, { config: { private: true } })
        .on("broadcast", { event: "notification" }, () => {
          void qc.invalidateQueries({ queryKey: ["social", "unread"] });
          void qc.invalidateQueries({ queryKey: ["social", "notifications"] });
        })
        .on("broadcast", { event: "message" }, (p) => {
          void qc.invalidateQueries({ queryKey: ["social", "unread"] });
          void qc.invalidateQueries({ queryKey: ["social", "conversations"] });
          const id = (p.payload as { conversation_id?: string })
            ?.conversation_id;
          if (id)
            void qc.invalidateQueries({
              queryKey: ["social", "conversation", id],
            });
        })
        .subscribe((status) => {
          // after a reconnection, catch up on anything missed while offline
          if (status === "SUBSCRIBED")
            void qc.invalidateQueries({ queryKey: ["social", "unread"] });
        });
    })();
    return () => {
      cancelled = true;
      if (ch) void c.removeChannel(ch);
    };
  }, [userId, qc]);

  useEffect(
    () => () => setBadges({ notifications: 0, messages: 0 }),
    [setBadges],
  );
  return null;
}
