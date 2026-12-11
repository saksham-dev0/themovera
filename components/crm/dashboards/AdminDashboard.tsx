"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { startOfToday, startOfWeek } from "@/lib/crm/format";
import type { Desk } from "@/lib/crm/roles";
import { Icon, type IconName } from "../icons";
import { useSession } from "../session";
import { Chip, Columns, Face, Page, SectionHead, StatCards, cx, focusRing, press, rowClass, type Tone } from "../ui";
import { EmptyLine, Greeting, Split } from "./parts";
import { monthShort, useAccountsDashboard } from "./useAccountsDashboard";
import { audCents } from "@/lib/quote";
import { agoText } from "@/lib/crm/format";
import { useNow } from "@/lib/crm/useNow";
import { melbourneMidnight, melbourneToday } from "@/lib/melbourne";
import type { FunctionReturnType } from "convex/server";

/** Admin: the whole business on one page, with a door into each desk. */
export function AdminDashboard({ switcher }: { switcher?: ReactNode }) {
  const { token } = useSession();
  const counts = useQuery(api.crm.leads.counts, { token, todayStart: startOfToday(), weekStart: startOfWeek() });
  const money = useAccountsDashboard();
  const now = useNow();
  const today = melbourneToday(now);
  const o = useQuery(api.crm.overview.admin, { token, today, monthStart: melbourneMidnight(`${today.slice(0, 7)}-01`) });
  const num = (n: number | undefined) => (n === undefined ? "–" : String(n));
  const aud = (n: number | undefined) => (n === undefined ? "–" : audCents(n));
  const fmt = (n: number | undefined) => (n === undefined ? "–" : counts && n >= counts.cap ? `${counts.cap}+` : String(n));

  const desks: { desk: Desk; title: string; icon: IconName; tone: Tone; lines: [string, string][] }[] = [
    {
      desk: "sales",
      title: "Sales",
      icon: "inbox",
      tone: "blue",
      lines: [
        ["Leads today", fmt(counts?.today)],
        ["Leads this week", fmt(counts?.week)],
        ["Win rate (90 days)", o ? (o.winRate.quoted ? `${Math.round((o.winRate.won / o.winRate.quoted) * 100)}% · ${o.winRate.won}/${o.winRate.quoted}` : "–") : "–"],
      ],
    },
    {
      desk: "operations",
      title: "Operations",
      icon: "truck",
      tone: "violet",
      lines: [
        ["Jobs today", o ? `${o.jobsToday}${o.crewToday ? ` · ${o.crewToday} crew` : ""}` : "–"],
        ["Needs scheduling", num(o?.needsCrew)],
        ["Trucks out today", num(o?.trucksOut)],
      ],
    },
    {
      desk: "accounts",
      title: "Accounts",
      icon: "receipt",
      tone: "green",
      lines: [
        ["Outstanding", aud(money?.outstanding.amount)],
        ["Overdue", aud(money?.overdue.amount)],
        ["Payouts due", aud(money?.payoutsDue.amount)],
      ],
    },
  ];

  return (
    <Page>
      <Greeting description="Here's the whole business today." actions={switcher} />

      <div className="mt-7">
        <StatCards
          stats={[
            { label: "Revenue this month", value: aud(money?.revenue[money.revenue.length - 1]?.amount), icon: "dollar", href: "/crm/reports", since: "Completed jobs, ex platform fee" },
            { label: "Jobs booked this month", value: num(o?.bookedThisMonth.count), icon: "truck", href: "/crm/jobs", since: o ? `${audCents(o.bookedThisMonth.value)} in quotes` : undefined },
            { label: "Leads this week", value: fmt(counts?.week), icon: "inbox", href: "/crm/leads" },
            { label: "Owed to us", value: aud(money?.outstanding.amount), icon: "receipt", href: "/crm/invoices?view=outstanding", since: money ? `${money.outstanding.count} unpaid ${money.outstanding.count === 1 ? "invoice" : "invoices"}` : undefined },
          ]}
        />
      </div>

      <section aria-label="Desks" className="mt-8 grid gap-3 md:grid-cols-3">
        {desks.map((d) => (
          <Link
            key={d.desk}
            href={`/crm?view=${d.desk}`}
            scroll={false}
            className={cx("group flex flex-col gap-3 rounded-xl bg-crm-surface p-4 ring-1 ring-crm-border hover:ring-crm-line", press, focusRing)}
          >
            <span className="flex items-center gap-2.5">
              <Chip tone={d.tone}>
                <Icon name={d.icon} size={13} />
                {d.title}
              </Chip>
              <span className="ms-auto flex items-center gap-1 text-[12.5px] text-crm-ink-400 group-hover:text-crm-ink">
                Open desk <Icon name="arrowRight" size={13} className="transition-transform group-hover:translate-x-0.5" />
              </span>
            </span>
            <ul className="m-0 list-none p-0">
              {d.lines.map(([k, v]) => (
                <li key={k} className="flex h-8 items-center justify-between text-[13px]">
                  <span className="text-crm-ink-400">{k}</span>
                  <span className="font-medium tabular-nums text-crm-ink">{v}</span>
                </li>
              ))}
            </ul>
          </Link>
        ))}
      </section>

      <Split
        main={
          <>
            <section aria-label="Revenue">
              <SectionHead title="Revenue by month" href="/crm/reports" linkLabel="Reports" />
              <Columns data={(money?.revenue ?? []).map((r) => ({ label: monthShort(r.key), value: r.amount }))} format={(n) => (n >= 1000 ? `$${Math.round(n / 100) / 10}k` : `$${Math.round(n)}`)} height={180} />
            </section>

            <section aria-label="Team">
              <SectionHead title="Team this month" count={o?.team.length} href="/crm/team" linkLabel="Manage team" />
              {!o ? <EmptyLine>Loading…</EmptyLine> : <Team rows={o.team} />}
            </section>
          </>
        }
        side={
          <section aria-label="Activity">
            <SectionHead title="Activity" />
            {!o ? <EmptyLine>Loading…</EmptyLine> : o.activity.length === 0 ? <EmptyLine>Nothing has happened yet.</EmptyLine> : <Activity events={o.activity} now={now} />}
          </section>
        }
      />
    </Page>
  );
}

type Overview = FunctionReturnType<typeof api.crm.overview.admin>;
type TeamRow = Overview["team"][number];

const ROLE_TONE: Record<string, Tone> = { admin: "grey", sales: "blue", operations: "violet", accounts: "green" };
const ROLE_LABEL: Record<string, string> = { admin: "Admin", sales: "Sales", operations: "Operations", accounts: "Accounts" };
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** What each person did this month, in their desk's terms. */
function summary(r: TeamRow) {
  const parts = [
    r.leadsAdded && plural(r.leadsAdded, "lead added", "leads added"),
    r.quotesSent && plural(r.quotesSent, "quote sent", "quotes sent"),
    r.won && `${r.won} won (${audCents(r.wonValue)})`,
    r.jobsScheduled && plural(r.jobsScheduled, "job scheduled", "jobs scheduled"),
    r.invoicesMade && plural(r.invoicesMade, "invoice", "invoices"),
    r.paymentsRecorded && plural(r.paymentsRecorded, "payment recorded", "payments recorded"),
    r.payoutsMade && plural(r.payoutsMade, "payout", "payouts"),
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "No activity yet this month";
}
const activity = (r: TeamRow) => r.leadsAdded + r.quotesSent + r.won * 3 + r.jobsScheduled + r.invoicesMade + r.paymentsRecorded + r.payoutsMade;

function Team({ rows }: { rows: TeamRow[] }) {
  if (rows.length === 0) return <EmptyLine>No active staff.</EmptyLine>;
  const sorted = [...rows].sort((a, b) => b.wonValue - a.wonValue || activity(b) - activity(a) || a.name.localeCompare(b.name));
  return (
    <ul className="m-0 list-none p-0">
      {sorted.map((r) => (
        <li key={r.id} className={rowClass}>
          <Face name={r.name} />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="truncate text-[14px] text-crm-ink">{r.name}</span>
              <Chip tone={ROLE_TONE[r.role] ?? "grey"}>{ROLE_LABEL[r.role] ?? r.role}</Chip>
            </span>
            <span className={cx("block truncate text-[12.5px]", activity(r) ? "text-crm-ink-600" : "text-crm-ink-400")}>{summary(r)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

const EVENT_ICON: Record<Overview["activity"][number]["kind"], IconName> = {
  lead: "inbox",
  quote: "send",
  deposit: "card",
  schedule: "calendar",
  paid: "check",
  payout: "wallet",
};

function Activity({ events, now }: { events: Overview["activity"]; now: number }) {
  return (
    <ul className="m-0 list-none p-0">
      {events.map((e) => (
        <li key={e.key} className="border-b border-crm-border last:border-b-0">
          <Link href={e.href} className={cx("flex items-start gap-3 rounded-md py-2.5 hover:bg-crm-hover", focusRing)}>
            <span className={cx("mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg", e.kind === "paid" ? "bg-crm-green-bg text-crm-green-fg" : "bg-crm-fill text-crm-ink-600")}>
              <Icon name={EVENT_ICON[e.kind]} size={14} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13.5px] text-crm-ink">{e.title}</span>
              <span className="block truncate text-[12px] text-crm-ink-400">
                {e.detail}
                {e.detail && " · "}
                {agoText(e.at, now)}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
