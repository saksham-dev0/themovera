"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery } from "convex/react";
import { ConvexClientProvider } from "@/app/ConvexClientProvider";
import { api } from "@/convex/_generated/api";
import { ROLE_LABEL, href, navFor, NAV_ITEMS, type NavGroup, type Role } from "@/lib/crm/roles";
import { SessionContext, setStoredToken, useStoredToken, type Me } from "./session";
import { Icon, type IconName } from "./icons";
import { usePref } from "./theme";
import { Face, Spinner, cx, focusRing, popup, press } from "./ui";

/* ═══════════════════════════ session gate ═══════════════════════════ */

export function CrmShell({ children }: { children: ReactNode }) {
  return (
    <ConvexClientProvider>
      <Gate>{children}</Gate>
    </ConvexClientProvider>
  );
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
      <div className="grid min-h-svh flex-1 place-items-center text-[13px] text-crm-ink-400">
        <span className="flex items-center gap-2">
          <Spinner /> Loading CRM…
        </span>
      </div>
    );
  return (
    <SessionContext.Provider value={session}>
      <Frame me={session.me} logout={logout}>
        {children}
      </Frame>
    </SessionContext.Provider>
  );
}

/* ═══════════════════════════ frame ═══════════════════════════ */

/** The "+ New" menu, per role. Admin gets all of them. */
const CREATE: { label: string; icon: IconName; to: string; roles: Role[] }[] = [
  { label: "New lead", icon: "inbox", to: "/crm/leads?new=1", roles: ["sales"] },
  { label: "New job", icon: "truck", to: "/crm/jobs?new=1", roles: ["operations"] },
  { label: "New invoice", icon: "receipt", to: "/crm/invoices?new=1", roles: ["accounts"] },
];

function useActive() {
  const pathname = usePathname();
  return useCallback((slug: string) => (slug === "" ? pathname === "/crm" : pathname === href(slug) || pathname.startsWith(`${href(slug)}/`)), [pathname]);
}

function Frame({ me, logout, children }: { me: Me; logout: () => void; children: ReactNode }) {
  const groups = useMemo(() => navFor(me.role), [me.role]);
  const pathname = usePathname();
  // The drawer remembers the page it opened on, so navigating closes it.
  const [drawerAt, setDrawerAt] = useState<string | null>(null);
  const mobileOpen = drawerAt === pathname;
  const setMobileOpen = (open: boolean) => setDrawerAt(open ? pathname : null);
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="flex h-svh w-full overflow-hidden text-crm-ink">
      {/* Desktop: expanded panel or icon rail, chosen pre-paint by data-sidebar on #crm-root. */}
      <aside
        aria-label="CRM navigation"
        className="m-2.5 me-0 hidden w-[248px] shrink-0 overflow-hidden rounded-2xl bg-crm-surface shadow-crm-xs ring-1 ring-crm-border select-none lg:flex lg:[[data-sidebar=collapsed]_&]:hidden"
      >
        <Panel me={me} groups={groups} logout={logout} onSearch={() => setPaletteOpen(true)} />
      </aside>
      <aside
        aria-label="CRM navigation"
        className="m-2.5 me-0 hidden w-[60px] shrink-0 overflow-hidden rounded-2xl bg-crm-surface shadow-crm-xs ring-1 ring-crm-border select-none lg:[[data-sidebar=collapsed]_&]:flex"
      >
        <Rail me={me} groups={groups} onSearch={() => setPaletteOpen(true)} />
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button type="button" aria-label="Close navigation" className="animate-crm-fade absolute inset-0 cursor-default bg-black/30" onClick={() => setMobileOpen(false)} />
          <div className="animate-crm-fade absolute inset-y-0 left-0 flex w-[272px] max-w-[85%] bg-crm-surface shadow-crm-dialog">
            <Panel me={me} groups={groups} logout={logout} onSearch={() => setPaletteOpen(true)} onClose={() => setMobileOpen(false)} />
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar me={me} onMenu={() => setMobileOpen(true)} onSearch={() => setPaletteOpen(true)} />
        <main className="relative min-h-0 flex-1 overflow-hidden bg-crm-surface lg:m-2.5 lg:mt-0 lg:rounded-xl lg:border lg:border-crm-border">
          <div id="page-scroll" className="h-full overflow-y-auto">
            {children}
          </div>
        </main>
      </div>

      {paletteOpen && <CommandPalette groups={groups} me={me} logout={logout} onClose={() => setPaletteOpen(false)} />}
    </div>
  );
}

/* ═══════════════════════════ sidebar ═══════════════════════════ */

const row =
  "flex h-[30px] w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-[8px] px-2 text-[13.5px] text-crm-ink-600 transition-colors duration-150 hover:bg-crm-fill hover:text-crm-ink";
const rowActive = "bg-crm-fill font-medium text-crm-ink";

function Brand({ role }: { role: Role }) {
  return (
    <Link href="/crm" className={cx("flex min-w-0 items-center gap-2 rounded-lg", focusRing)}>
      <Image src="/Logo.png" alt="" width={28} height={28} className="size-7 rounded-[8px] bg-white p-0.5 ring-1 ring-crm-border" priority />
      <span className="truncate text-[14px] font-semibold tracking-[-0.02em] text-crm-ink">Movera</span>
      <span className="rounded-md bg-crm-fill px-1.5 py-px text-[11px] font-medium text-crm-ink-600">{ROLE_LABEL[role]}</span>
    </Link>
  );
}

function Panel({ me, groups, logout, onSearch, onClose }: { me: Me; groups: NavGroup[]; logout: () => void; onSearch: () => void; onClose?: () => void }) {
  const isActive = useActive();
  const [, setSidebar] = usePref("sidebar");
  return (
    <div className="flex min-h-0 w-full flex-col">
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 px-3">
        <Brand role={me.role} />
        {onClose ? (
          <button type="button" aria-label="Close navigation" onClick={onClose} className={cx("grid size-7 cursor-pointer place-items-center rounded-md text-crm-ink-400 hover:bg-crm-fill hover:text-crm-ink", focusRing)}>
            <Icon name="x" size={16} />
          </button>
        ) : (
          <button
            type="button"
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
            onClick={() => setSidebar("collapsed")}
            className={cx("grid size-7 cursor-pointer place-items-center rounded-md text-crm-ink-400 hover:bg-crm-fill hover:text-crm-ink", focusRing)}
          >
            <Icon name="panel" size={16} />
          </button>
        )}
      </div>

      <div className="px-3 pb-2">
        <button
          type="button"
          onClick={onSearch}
          className={cx("flex h-8 w-full cursor-pointer items-center gap-2 rounded-lg bg-crm-fill px-2.5 text-[13px] text-crm-ink-400 hover:text-crm-ink-600", press, focusRing)}
        >
          <Icon name="search" size={14} />
          <span className="flex-1 text-left">Search</span>
          <kbd className="rounded-[5px] bg-crm-surface px-1.5 font-sans text-[10.5px] text-crm-ink-400 ring-1 ring-crm-border">⌘K</kbd>
        </button>
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {groups.map((g) => (
          <div key={g.label || "home"} className="mt-3 first:mt-1">
            {g.label && <div className="px-2 pb-1 text-[11.5px] font-medium tracking-wide text-crm-ink-400">{g.label}</div>}
            <ul className="m-0 flex list-none flex-col gap-px p-0">
              {g.items.map((item) => {
                const on = isActive(item.slug);
                return (
                  <li key={item.slug}>
                    <Link href={href(item.slug)} aria-current={on ? "page" : undefined} className={cx(row, on && rowActive, focusRing)}>
                      <Icon name={item.icon} size={16} className="shrink-0 opacity-80" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <UserMenu me={me} logout={logout} />
    </div>
  );
}

function Rail({ me, groups, onSearch }: { me: Me; groups: NavGroup[]; onSearch: () => void }) {
  const isActive = useActive();
  const [, setSidebar] = usePref("sidebar");
  const railBtn = "grid size-9 shrink-0 cursor-pointer place-items-center rounded-[9px] text-crm-ink-600 hover:bg-crm-fill hover:text-crm-ink";
  return (
    <div className="flex w-full flex-col items-center gap-1 py-2.5">
      <Link href="/crm" aria-label="Dashboard" className={cx("mb-1.5 rounded-lg", focusRing)}>
        <Image src="/Logo.png" alt="" width={32} height={32} className="size-8 rounded-[9px] bg-white p-0.5 ring-1 ring-crm-border" />
      </Link>
      <button type="button" aria-label="Expand sidebar" title="Expand sidebar" onClick={() => setSidebar("expanded")} className={cx(railBtn, press, focusRing)}>
        <Icon name="panel-open" size={17} />
      </button>
      <button type="button" aria-label="Search" title="Search (⌘K)" onClick={onSearch} className={cx(railBtn, press, focusRing)}>
        <Icon name="search" size={17} />
      </button>
      <span className="my-1.5 h-px w-6 bg-crm-border" />
      {groups.flatMap((g) => g.items).map((item) => {
        const on = isActive(item.slug);
        return (
          <Link
            key={item.slug}
            href={href(item.slug)}
            aria-label={item.label}
            title={item.label}
            aria-current={on ? "page" : undefined}
            className={cx(railBtn, press, focusRing, on && "bg-crm-fill text-crm-ink")}
          >
            <Icon name={item.icon} size={17} />
          </Link>
        );
      })}
      <span className="mt-auto" />
      <Face name={me.name} size="size-8" className="rounded-[9px]" />
    </div>
  );
}

function useDismiss(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}

const MODE_NEXT = { light: "dark", dark: "system", system: "light" } as const;
const MODE_ICON: Record<keyof typeof MODE_NEXT, IconName> = { light: "sun", dark: "moon", system: "monitor" };
const MODE_LABEL = { light: "Light", dark: "Dark", system: "System" } as const;

const menuItem = "flex h-8 w-full cursor-pointer items-center gap-2.5 rounded-md px-2 text-[13px] text-crm-ink hover:bg-crm-fill";

function UserMenu({ me, logout }: { me: Me; logout: () => void }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const ref = useDismiss(open, close);
  const [mode, setMode] = usePref("mode");
  return (
    <div ref={ref} className="relative shrink-0 border-t border-crm-border p-2">
      {open && (
        <div className={cx("animate-crm-pop absolute inset-x-2 bottom-full mb-1.5 rounded-xl bg-crm-surface p-1 ring-1 ring-crm-border", popup)}>
          <div className="px-2 py-1.5">
            <div className="truncate text-[13px] font-medium text-crm-ink">{me.name}</div>
            <div className="truncate text-[12px] text-crm-ink-400">{me.email}</div>
          </div>
          <div className="my-1 h-px bg-crm-border" />
          <Link href="/crm/settings" onClick={close} className={menuItem}>
            <Icon name="settings" size={15} className="text-crm-ink-400" /> Settings
          </Link>
          <button type="button" onClick={() => setMode(MODE_NEXT[mode])} className={menuItem}>
            <Icon name={MODE_ICON[mode]} size={15} className="text-crm-ink-400" /> Theme
            <span className="ms-auto text-[12px] text-crm-ink-400">{MODE_LABEL[mode]}</span>
          </button>
          <div className="my-1 h-px bg-crm-border" />
          <button type="button" onClick={logout} className={menuItem}>
            <Icon name="logout" size={15} className="text-crm-ink-400" /> Sign out
          </button>
        </div>
      )}
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cx("flex w-full cursor-pointer items-center gap-2.5 rounded-lg p-1.5 text-left hover:bg-crm-fill aria-expanded:bg-crm-fill", focusRing)}
      >
        <Face name={me.name} size="size-8" className="rounded-[9px]" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium text-crm-ink">{me.name}</span>
          <span className="block truncate text-[12px] text-crm-ink-400">{ROLE_LABEL[me.role]}</span>
        </span>
        <Icon name="chevron-down" size={14} className="text-crm-ink-400" />
      </button>
    </div>
  );
}

/* ═══════════════════════════ top bar ═══════════════════════════ */

const headerButton = cx(
  "relative grid size-9 cursor-pointer place-items-center rounded-lg border border-crm-border bg-crm-surface text-crm-ink-600 hover:bg-crm-fill hover:text-crm-ink aria-expanded:bg-crm-fill",
  press,
  focusRing,
);

function TopBar({ me, onMenu, onSearch }: { me: Me; onMenu: () => void; onSearch: () => void }) {
  const pathname = usePathname();
  const slug = pathname.replace(/^\/crm\/?/, "").split("/")[0] ?? "";
  const page = NAV_ITEMS.find((i) => i.slug === slug);
  const create = CREATE.filter((c) => me.role === "admin" || c.roles.includes(me.role));

  return (
    <header className="flex h-16 shrink-0 items-center gap-3 px-4 lg:h-[68px]">
      <button type="button" aria-label="Open navigation" onClick={onMenu} className={cx(headerButton, "lg:hidden")}>
        <Icon name="menu" size={16} />
      </button>

      <nav aria-label="Breadcrumb" className="min-w-0">
        <ol className="m-0 flex list-none items-center gap-1.5 p-0 text-[13px]">
          <li className="hidden sm:block">
            <Link href="/crm" className={cx("rounded-sm text-crm-ink-400 hover:text-crm-ink", focusRing)}>
              Movera
            </Link>
          </li>
          <li aria-hidden className="hidden text-crm-ink-400 sm:block">
            /
          </li>
          <li aria-current="page" className="truncate font-medium text-crm-ink">
            {page?.label ?? "Dashboard"}
          </li>
        </ol>
      </nav>

      <div className="ms-auto flex items-center gap-2">
        <button type="button" aria-label="Search" onClick={onSearch} className={cx(headerButton, "sm:hidden")}>
          <Icon name="search" size={16} />
        </button>
        <Notifications />
        {create.length > 0 && <NewMenu items={create} />}
      </div>
    </header>
  );
}

function Notifications() {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const ref = useDismiss(open, close);
  return (
    <div ref={ref} className="relative">
      <button type="button" aria-label="Notifications" aria-expanded={open} onClick={() => setOpen((o) => !o)} className={headerButton}>
        <Icon name="bell" size={16} />
      </button>
      {open && (
        <div className={cx("animate-crm-pop absolute right-0 top-full z-40 mt-2 w-80 rounded-xl bg-crm-surface p-1 ring-1 ring-crm-border", popup)}>
          <div className="flex items-center justify-between px-3 py-2">
            <span className="text-[13.5px] font-medium text-crm-ink">Notifications</span>
          </div>
          <div className="px-3 pt-6 pb-8 text-center text-[13px] text-crm-ink-400">You&apos;re all caught up.</div>
        </div>
      )}
    </div>
  );
}

function NewMenu({ items }: { items: typeof CREATE }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const ref = useDismiss(open, close);
  return (
    <div ref={ref} className="relative ms-1">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cx("inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-crm-ink px-3.5 text-[13px] font-medium text-crm-surface hover:opacity-90", press, focusRing)}
      >
        <Icon name="plus" size={16} /> New
      </button>
      {open && (
        <div className={cx("animate-crm-pop absolute right-0 top-full z-40 mt-2 w-44 rounded-xl bg-crm-surface p-1 ring-1 ring-crm-border", popup)}>
          {items.map((c) => (
            <Link key={c.to} href={c.to} onClick={close} className={menuItem}>
              <Icon name={c.icon} size={15} className="text-crm-ink-400" /> {c.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════ ⌘K ═══════════════════════════ */

type Command = { id: string; label: string; icon: IconName; group: string; run: () => void };

function CommandPalette({ groups, me, logout, onClose }: { groups: NavGroup[]; me: Me; logout: () => void; onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [cursor, setCursor] = useState(0);
  const [mode, setMode] = usePref("mode");

  const commands = useMemo<Command[]>(() => {
    const go = (to: string) => () => {
      router.push(to);
      onClose();
    };
    return [
      ...groups.flatMap((g) => g.items.map((i) => ({ id: `go:${i.slug}`, label: i.label, icon: i.icon, group: "Go to", run: go(href(i.slug)) }))),
      ...CREATE.filter((c) => me.role === "admin" || c.roles.includes(me.role)).map((c) => ({ id: c.to, label: c.label, icon: c.icon, group: "Create", run: go(c.to) })),
      { id: "theme", label: `Theme: switch to ${MODE_LABEL[MODE_NEXT[mode]]}`, icon: MODE_ICON[MODE_NEXT[mode]], group: "Preferences", run: () => setMode(MODE_NEXT[mode]) },
      { id: "logout", label: "Sign out", icon: "logout", group: "Account", run: logout },
    ];
  }, [groups, me.role, mode, setMode, logout, router, onClose]);

  const list = commands.filter((c) => c.label.toLowerCase().includes(q.trim().toLowerCase()));
  const safe = Math.min(cursor, Math.max(0, list.length - 1));

  function onKey(e: React.KeyboardEvent) {
    if (e.key === "Escape") onClose();
    else if (e.key === "ArrowDown") {
      e.preventDefault();
      setCursor((c) => Math.min(c + 1, list.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setCursor((c) => Math.max(c - 1, 0));
    } else if (e.key === "Enter") list[safe]?.run();
  }

  let lastGroup = "";
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center px-4 pt-[14vh]" onKeyDown={onKey}>
      <button type="button" aria-label="Close" className="animate-crm-fade absolute inset-0 cursor-default bg-black/25" onClick={onClose} />
      <div role="dialog" aria-modal aria-label="Command menu" className={cx("animate-crm-pop relative w-full max-w-[560px] overflow-hidden rounded-2xl bg-crm-surface ring-1 ring-crm-border", popup)}>
        <div className="flex items-center gap-2.5 border-b border-crm-border px-4">
          <Icon name="search" size={16} className="text-crm-ink-400" />
          <input
            autoFocus
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setCursor(0);
            }}
            placeholder="Type a command or search…"
            className="h-12 flex-1 bg-transparent text-[14px] text-crm-ink placeholder:text-crm-ink-400 focus:outline-none"
          />
          <kbd className="rounded-[5px] px-1.5 font-sans text-[10.5px] text-crm-ink-400 ring-1 ring-crm-border">Esc</kbd>
        </div>
        <ul role="listbox" className="m-0 max-h-[360px] list-none overflow-y-auto p-1.5">
          {list.length === 0 && <li className="px-3 py-8 text-center text-[13px] text-crm-ink-400">No results.</li>}
          {list.map((c, i) => {
            const head = c.group !== lastGroup ? c.group : null;
            lastGroup = c.group;
            return (
              <li key={c.id}>
                {head && <div className="px-2.5 pt-2.5 pb-1 text-[11.5px] font-medium text-crm-ink-400">{head}</div>}
                <button
                  type="button"
                  role="option"
                  aria-selected={i === safe}
                  onMouseMove={() => setCursor(i)}
                  onClick={c.run}
                  className={cx("flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] text-crm-ink", i === safe && "bg-crm-fill")}
                >
                  <Icon name={c.icon} size={16} className="text-crm-ink-400" />
                  {c.label}
                  {i === safe && <Icon name="enter" size={14} className="ms-auto text-crm-ink-400" />}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
