"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Component, ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { ConvexClientProvider } from "@/app/ConvexClientProvider";
import { api } from "@/convex/_generated/api";
import { SessionContext, setStoredToken, useStoredToken, type Me } from "./session";
import { Icon, type IconName } from "./icons";
import { usePref } from "./theme";
import { CommandPalette, type Command } from "./CommandPalette";
import { Spinner, initials } from "./ui";
import type { Role } from "@/lib/crm/constants";

/** Sidebar pages, grouped like Panelo's nav, and who may open them. Admins can open everything. */
type NavItem = { href: string; label: string; icon: IconName; roles?: Role[] };
const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  { label: "Overview", items: [{ href: "/crm", label: "Dashboard", icon: "dashboard" }] },
  {
    label: "Pipeline",
    items: [
      { href: "/crm/sales", label: "Sales", icon: "users", roles: ["sales"] },
      { href: "/crm/actions", label: "Quotes", icon: "file", roles: ["sales"] },
    ],
  },
  { label: "Delivery", items: [{ href: "/crm/operations", label: "Operations", icon: "truck", roles: ["operations"] }] },
  { label: "Finance", items: [{ href: "/crm/accounts", label: "Accounts", icon: "dollar", roles: ["operations"] }] },
  {
    label: "Workspace",
    items: [
      { href: "/crm/team", label: "Team", icon: "shield", roles: ["admin"] },
      { href: "/crm/settings", label: "Settings", icon: "settings" },
    ],
  },
];
const NAV = NAV_GROUPS.flatMap((g) => g.items);

const ROLE_LABEL: Record<Role, string> = { admin: "Admin", sales: "Sales", operations: "Operations" };

const allowed = (roles: Role[] | undefined, role: Role) => !roles || role === "admin" || roles.includes(role);

/** The nav entry a path belongs to (longest matching prefix). */
function routeFor(pathname: string) {
  return [...NAV].sort((a, b) => b.href.length - a.href.length).find((n) => (n.href === "/crm" ? pathname === "/crm" : pathname.startsWith(n.href)));
}

/** Clears a stale session if any CRM query throws UNAUTHENTICATED. */
class AuthBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    if (String(error.message).includes("UNAUTHENTICATED")) setStoredToken(null);
  }
  render() {
    if (this.state.error) {
      const auth = String(this.state.error.message).includes("UNAUTHENTICATED");
      return (
        <div className="flex gap-3 rounded-xl border border-crm-border bg-crm-surface shadow-crm-xs p-5 text-sm shadow-crm-xs">
          <span className="mt-0.5 text-crm-red" aria-hidden>
            <Icon name="alert" size={18} />
          </span>
          <div>
          <div className="mb-1 font-semibold text-crm-ink">{auth ? "Your session has ended." : "Something went wrong."}</div>
          <p className="m-0 mb-4 text-crm-ink-600">{auth ? "Please sign in again." : this.state.error.message.split("\n")[0]}</p>
          <button
            type="button"
            className="h-9 rounded-lg bg-crm-accent px-3.5 text-sm font-medium text-crm-on-accent shadow-crm-xs hover:bg-crm-accent-hover cursor-pointer"
            onClick={() => (auth ? (window.location.href = "/crm/login") : window.location.reload())}
          >
            {auth ? "Sign in" : "Reload"}
          </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function Gate({ children }: { children: ReactNode }) {
  const token = useStoredToken();
  const pathname = usePathname();
  const router = useRouter();
  const isLogin = pathname === "/crm/login";
  const me = useQuery(api.crm.auth.me, token ? { token } : "skip");
  const logoutMutation = useMutation(api.crm.auth.logout);

  const signedOut = token === null || me === null;
  useEffect(() => {
    if (signedOut && !isLogin) {
      if (me === null) setStoredToken(null);
      router.replace("/crm/login");
    }
    if (me && isLogin) router.replace("/crm");
  }, [signedOut, isLogin, me, router]);

  const logout = useCallback(() => {
    if (token) void logoutMutation({ token });
    setStoredToken(null);
    router.replace("/crm/login");
  }, [token, logoutMutation, router]);

  const session = useMemo(() => (token && me ? { token, me: me as Me, logout } : null), [token, me, logout]);

  if (isLogin) return <>{children}</>;
  if (!session)
    return (
      <div className="grid min-h-screen place-items-center bg-crm-ground text-sm text-crm-ink-400">
        <span className="flex items-center gap-2">
          <Spinner /> Loading CRM…
        </span>
      </div>
    );
  return (
    <SessionContext.Provider value={session}>
      <Frame me={session.me} logout={logout}>
        <AuthBoundary>{children}</AuthBoundary>
      </Frame>
    </SessionContext.Provider>
  );
}

const MODE_NEXT = { light: "dark", dark: "system", system: "light" } as const;
const MODE_ICON: Record<keyof typeof MODE_NEXT, IconName> = { light: "sun", dark: "moon", system: "monitor" };
const MODE_LABEL = { light: "Light", dark: "Dark", system: "System" } as const;

const iconBtn =
  "grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-lg text-crm-ink-400 transition-colors hover:bg-crm-sidebar-accent hover:text-crm-ink";

function Frame({ me, logout, children }: { me: Me; logout: () => void; children: ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [closedGroups, setClosedGroups] = useState<string[]>([]);
  const [mode, setMode] = usePref("mode");
  const [sidebar, setSidebar] = usePref("sidebar");
  const groups = NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((n) => allowed(n.roles, me.role)) })).filter((g) => g.items.length);
  const route = routeFor(pathname);
  const blocked = route ? !allowed(route.roles, me.role) : false;
  const active = (href: string) => (href === "/crm" ? pathname === "/crm" : pathname.startsWith(href));

  const commands = useMemo<Command[]>(
    () => [
      ...groups.flatMap((g) => g.items.map((n) => ({ id: n.href, label: n.label, group: "Pages", icon: n.icon, hint: g.label, href: n.href }))),
      ...(["light", "dark", "system"] as const).map((m) => ({
        id: `mode-${m}`,
        label: `Theme: ${MODE_LABEL[m]}`,
        group: "Preferences",
        icon: MODE_ICON[m],
        run: () => setMode(m),
      })),
      {
        id: "sidebar",
        label: sidebar === "collapsed" ? "Show sidebar" : "Hide sidebar",
        group: "Preferences",
        icon: "panel",
        run: () => setSidebar(sidebar === "collapsed" ? "expanded" : "collapsed"),
      },
      { id: "logout", label: "Sign out", group: "Account", icon: "logout", run: logout },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [me.role, sidebar, logout],
  );

  const brand = (
    <Link href="/crm" className="flex min-w-0 flex-1 items-center gap-2 no-underline">
      <Image src="/Logo.png" alt="" width={28} height={28} className="h-7 w-7 shrink-0 rounded-md bg-white p-0.5 ring-1 ring-crm-border" priority />
      <span className="truncate text-base font-semibold tracking-[-0.02em] text-crm-ink">Movera</span>
      <span className="rounded-md border border-crm-border bg-crm-surface px-1.5 py-px text-[11px] font-medium text-crm-ink-600">CRM</span>
    </Link>
  );

  const searchBtn = (
    <button
      type="button"
      onClick={() => {
        setMobileOpen(false);
        setSearchOpen(true);
      }}
      className="flex h-8 w-full shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-crm-border bg-crm-surface px-2 text-[13px] text-crm-ink-400 shadow-crm-xs transition-colors hover:text-crm-ink-600"
    >
      <Icon name="search" size={15} />
      <span className="flex-1 text-left">Search</span>
      <kbd className="text-[11px] font-medium tracking-wide">⌘K</kbd>
    </button>
  );

  const nav = (
    <nav aria-label="Main" className="flex flex-col gap-3">
      {groups.map((g) => {
        const open = !closedGroups.includes(g.label);
        return (
          <div key={g.label} className="flex flex-col gap-px">
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setClosedGroups((c) => (open ? [...c, g.label] : c.filter((x) => x !== g.label)))}
              className="flex h-8 w-full cursor-pointer items-center gap-1.5 rounded-lg px-2 text-left hover:bg-crm-sidebar-accent"
            >
              <Icon name="chevron-down" size={14} className={`shrink-0 text-crm-ink-400 transition-transform ${open ? "" : "-rotate-90"}`} />
              <span className="flex-1 text-[13px] font-medium text-crm-ink-400">{g.label}</span>
            </button>
            {open && (
              <ul className="m-0 flex list-none flex-col gap-px p-0">
                {g.items.map((n) => {
                  const on = active(n.href);
                  return (
                    <li key={n.href}>
                      <Link
                        href={n.href}
                        onClick={() => setMobileOpen(false)}
                        aria-current={on ? "page" : undefined}
                        className={`flex h-8 items-center gap-2 rounded-lg px-2 text-[15px] font-medium tracking-[-0.02em] no-underline transition-colors ${
                          on ? "bg-crm-sidebar-accent text-crm-ink" : "text-crm-ink-600 hover:bg-crm-sidebar-accent/60 hover:text-crm-ink"
                        }`}
                      >
                        <Icon name={n.icon} size={17} strokeWidth={1.8} className={on ? "text-crm-accent" : ""} />
                        <span className="truncate">{n.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </nav>
  );

  const user = (
    <div className="flex items-center gap-2 border-t border-crm-border px-1 pt-2">
      <Link
        href="/crm/settings"
        onClick={() => setMobileOpen(false)}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-lg p-1 no-underline transition-colors hover:bg-crm-sidebar-accent"
      >
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-crm-accent-tint text-[11px] font-semibold text-crm-accent-deep">
          {initials(me.name)}
        </span>
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="truncate text-[13px] font-medium text-crm-ink">{me.name}</span>
          <span className="truncate text-[11px] text-crm-ink-400">{ROLE_LABEL[me.role]}</span>
        </span>
      </Link>
      <button
        type="button"
        onClick={() => setMode(MODE_NEXT[mode])}
        aria-label={`Theme: ${MODE_LABEL[mode]}. Switch to ${MODE_LABEL[MODE_NEXT[mode]]}`}
        title={`Theme: ${MODE_LABEL[mode]}`}
        className={iconBtn}
      >
        <Icon name={MODE_ICON[mode]} size={16} />
      </button>
      <button type="button" onClick={logout} aria-label="Sign out" title="Sign out" className={iconBtn}>
        <Icon name="logout" size={16} />
      </button>
    </div>
  );

  const sidebarBody = (closeLabel: string, onClose: () => void, closeIcon: IconName) => (
    <>
      <div className="flex h-12 items-center gap-2 px-1">
        {brand}
        <button type="button" onClick={onClose} aria-label={closeLabel} title={closeLabel} className={iconBtn}>
          <Icon name={closeIcon} size={16} />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-1 pb-4">
        {searchBtn}
        {nav}
      </div>
      {user}
    </>
  );

  return (
    <div className="flex h-svh overflow-hidden bg-crm-sidebar text-crm-ink">
      <CommandPalette commands={commands} open={searchOpen} onOpenChange={setSearchOpen} />

      {/* Desktop sidebar (hidden via data-sidebar="collapsed", see globals.css) */}
      <aside className="crm-sidebar hidden w-64 shrink-0 flex-col p-2 lg:flex">
        {sidebarBody("Collapse sidebar", () => setSidebar("collapsed"), "panel")}
      </aside>

      {/* Mobile sheet */}
      {mobileOpen && (
        <div className="animate-crm-fade fixed inset-0 z-40 bg-black/40 lg:hidden" onMouseDown={() => setMobileOpen(false)}>
          <aside
            className="flex h-full w-72 max-w-[85vw] flex-col border-r border-crm-border bg-crm-sidebar p-2 shadow-crm-dialog"
            onMouseDown={(e) => e.stopPropagation()}
          >
            {sidebarBody("Close menu", () => setMobileOpen(false), "x")}
          </aside>
        </div>
      )}

      {/* Inset content card */}
      <div className="crm-inset flex min-w-0 flex-1 flex-col overflow-hidden border-crm-border bg-crm-ground lg:my-3 lg:mr-3 lg:rounded-2xl lg:border lg:shadow-crm-xs">
        <div className="flex h-12 shrink-0 items-center gap-2 border-b border-crm-border px-3 lg:hidden">
          <button type="button" onClick={() => setMobileOpen(true)} aria-label="Open menu" className={iconBtn}>
            <Icon name="menu" size={18} />
          </button>
          {brand}
          <button type="button" onClick={() => setSearchOpen(true)} aria-label="Search" className={iconBtn}>
            <Icon name="search" size={16} />
          </button>
        </div>
        <main className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
          <button
            type="button"
            onClick={() => setSidebar("expanded")}
            aria-label="Show sidebar"
            title="Show sidebar"
            className={`crm-sidebar-open fixed left-5 top-5 z-30 hidden border border-crm-border bg-crm-surface shadow-crm-xs lg:grid ${iconBtn}`}
          >
            <Icon name="panel-open" size={16} />
          </button>
          <div className="crm-content mx-auto flex w-full max-w-[1400px] flex-col gap-5 px-4 pb-10 pt-5 sm:px-6 lg:pt-6">
            {blocked ? <NoAccess role={me.role} /> : children}
          </div>
        </main>
      </div>
    </div>
  );
}

function NoAccess({ role }: { role: Role }) {
  return (
    <div className="mx-auto mt-16 flex max-w-sm flex-col items-center gap-3 rounded-xl border border-crm-border bg-crm-surface shadow-crm-xs p-8 text-center shadow-crm-xs">
      <span className="grid h-10 w-10 place-items-center rounded-full bg-crm-fill text-crm-ink-600">
        <Icon name="shield" size={18} />
      </span>
      <h1 className="m-0 text-lg font-semibold tracking-tight text-crm-ink">Not part of your role</h1>
      <p className="m-0 text-[13px] text-crm-ink-600">
        Your {ROLE_LABEL[role].toLowerCase()} account can&apos;t open this page. Ask an admin to change your role in Team if you need it.
      </p>
      <Link href="/crm" className="mt-1 text-[13px] font-semibold text-crm-accent-deep no-underline hover:underline">
        Back to your dashboard →
      </Link>
    </div>
  );
}

export function CrmShell({ children }: { children: ReactNode }) {
  return (
    <ConvexClientProvider>
      <Gate>{children}</Gate>
    </ConvexClientProvider>
  );
}

export function PageHeader({ title, sub, actions }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-start gap-3">
      <div className="mr-auto flex min-w-0 flex-col gap-0.5">
        <h1 className="m-0 text-2xl font-semibold leading-tight tracking-tight text-crm-ink">{title}</h1>
        {sub && <p className="m-0 text-sm text-crm-ink-400">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
