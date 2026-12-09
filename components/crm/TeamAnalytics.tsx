"use client";

import { useMemo, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { useSession } from "./session";
import { Chip, HeroStat, Loading, Panel, Segmented, Stat, initials, metaChip } from "./ui";
import { BarRow, Nothing, mins } from "./dashboards/shared";
import { addDays, money } from "@/lib/crm/format";
import { useClock } from "@/lib/crm/useClock";

type Range = "month" | "last" | "90" | "year" | "all";
type Person = FunctionReturnType<typeof api.crm.analytics.team>["people"][number];

const RANGES: { id: Range; label: string }[] = [
  { id: "month", label: "This month" },
  { id: "last", label: "Last month" },
  { id: "90", label: "90 days" },
  { id: "year", label: "This year" },
  { id: "all", label: "All time" },
];

function rangeFor(r: Range, today: string) {
  const [y, m] = today.split("-").map(Number);
  if (r === "month") return { from: `${today.slice(0, 7)}-01`, to: today };
  if (r === "last") {
    const first = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 10);
    const last = new Date(Date.UTC(y, m - 1, 0)).toISOString().slice(0, 10);
    return { from: first, to: last };
  }
  if (r === "90") return { from: addDays(today, -89), to: today };
  if (r === "year") return { from: `${y}-01-01`, to: today };
  return { from: "2000-01-01", to: today };
}

const ROLE_LABEL: Record<string, string> = { admin: "Admin", sales: "Sales", operations: "Operations" };

function monthLabel(m: string) {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString("en-AU", { month: "short", timeZone: "UTC" });
}

/** Admin › Team › Performance: who closed what, and what it was worth. */
export function TeamAnalytics() {
  const { token } = useSession();
  const { today } = useClock(30);
  const [range, setRange] = useState<Range>("month");
  const { from, to } = useMemo(() => rangeFor(range, today), [range, today]);
  const data = useQuery(api.crm.analytics.team, { token, from, to });
  const [selected, setSelected] = useState<string | null>(null);

  if (!data) return <Loading />;
  const t = data.totals;
  const sellers = data.people.filter((p) => p.role !== "operations" || p.assigned + p.won + p.lost > 0);
  const ops = data.people.filter((p) => p.jobsScheduled + p.invoicesIssued > 0);
  const person = data.people.find((p) => p.staffId === selected) ?? sellers[0] ?? null;
  const maxWon = Math.max(1, ...sellers.map((p) => p.wonValue));

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <Segmented value={range} onChange={setRange} items={RANGES} />
        <span className="text-xs text-crm-ink-400">
          {range === "all" ? "Everything on record" : `${from} → ${to}`} · closed = moved to Booked / Lost in this period
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="col-span-2 lg:col-span-1">
          <HeroStat label="Booked value" value={money(t.wonValue)} sub={`${t.won} jobs won`} />
        </div>
        <Stat label="Win rate" value={t.winRate === null ? "—" : `${t.winRate}%`} sub={`${t.won} won · ${t.lost} lost`} icon="trend" />
        <Stat label="Quotes sent" value={t.quotesSent} sub={`${t.assigned} new leads`} icon="file" />
        <Stat label="Invoiced (ex GST)" value={money(t.invoiced)} sub={`${money(t.collected)} collected`} icon="dollar" />
        <Stat label="Commission earned" value={money(t.commission)} sub="On booked value" icon="star" />
      </div>

      <Panel title="Sales leaderboard" sub="Click a person for their breakdown" pad={false}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1080px] border-collapse text-[13px]">
            <thead className="text-left text-xs text-crm-ink-600">
              <tr className="border-b border-crm-border">
                {["Person", "New leads", "Contacted", "Avg response", "Quotes sent", "Won", "Lost", "Win rate", "Booked value", "Avg job", "Invoiced", "Collected", "Commission"].map((h) => (
                  <th key={h} className="px-3 py-2.5 font-medium first:pl-5">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sellers.map((p) => (
                <tr
                  key={p.staffId}
                  onClick={() => setSelected(p.staffId)}
                  className={`cursor-pointer border-t border-crm-fill first:border-t-0 hover:bg-crm-hover ${person?.staffId === p.staffId ? "bg-crm-accent-tint/50" : ""}`}
                >
                  <td className="px-3 py-2.5 pl-5">
                    <div className="flex items-center gap-2.5">
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-crm-fill text-[11px] font-semibold text-crm-ink-600">{initials(p.name)}</span>
                      <div className="min-w-0">
                        <div className="truncate font-medium text-crm-ink">{p.name}</div>
                        <div className="text-xs text-crm-ink-400">
                          {ROLE_LABEL[p.role] ?? p.role}
                          {!p.active && p.staffId !== "none" ? " · inactive" : ""}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 tabular-nums">{p.assigned}</td>
                  <td className="px-3 py-2.5 tabular-nums">{p.contacted}</td>
                  <td className="px-3 py-2.5 tabular-nums">{mins(p.avgResponseMins)}</td>
                  <td className="px-3 py-2.5 tabular-nums">{p.quotesSent}</td>
                  <td className="px-3 py-2.5 font-semibold tabular-nums text-crm-green-fg">{p.won}</td>
                  <td className="px-3 py-2.5 tabular-nums text-crm-red-fg">{p.lost}</td>
                  <td className="px-3 py-2.5 tabular-nums">{p.winRate === null ? "—" : `${p.winRate}%`}</td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <span className="w-20 font-semibold tabular-nums text-crm-ink">{money(p.wonValue)}</span>
                      <span className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-crm-fill xl:block">
                        <span className="block h-full rounded-full bg-crm-accent" style={{ width: `${(p.wonValue / maxWon) * 100}%` }} />
                      </span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 tabular-nums">{money(p.avgDeal)}</td>
                  <td className="px-3 py-2.5 tabular-nums">{money(p.invoiced)}</td>
                  <td className="px-3 py-2.5 tabular-nums">{money(p.collected)}</td>
                  <td className="px-3 py-2.5 tabular-nums">
                    {p.commissionRate ? (
                      <>
                        {money(p.commission)} <span className="text-xs text-crm-ink-400">({p.commissionRate}%)</span>
                      </>
                    ) : (
                      <span className="text-crm-ink-400">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {sellers.length === 0 && <Nothing>No sales activity in this period.</Nothing>}
        </div>
      </Panel>

      {person && <PersonDetail p={person} />}

      {ops.length > 0 && (
        <Panel title="Operations output" sub="Jobs scheduled (by job date) and invoices issued in this period">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ops.map((p) => (
              <div key={p.staffId} className="flex items-center gap-3 rounded-lg border border-crm-border p-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-crm-fill text-xs font-semibold text-crm-ink-600">{initials(p.name)}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-crm-ink">{p.name}</div>
                  <div className="text-xs text-crm-ink-600">
                    {p.jobsScheduled} jobs scheduled · {p.invoicesIssued} invoices ({money(p.invoicesIssuedValue)})
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}
    </>
  );
}

function PersonDetail({ p }: { p: Person }) {
  const maxTrend = Math.max(1, ...p.trend.map((m) => m.value));
  const maxLost = Math.max(1, ...p.lostReasons.map(([, n]) => n));
  const activity = p.calls + p.emails + p.sms + p.notes;
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Panel title={p.name} sub="Booked value, last 6 months">
        <div className="flex h-36 items-end gap-2">
          {p.trend.map((m) => (
            <div key={m.month} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
              <span className="text-[11px] tabular-nums text-crm-ink-600">{m.value ? money(m.value) : ""}</span>
              <span className="w-full rounded-t-md bg-crm-accent" style={{ height: `${Math.max(2, (m.value / maxTrend) * 96)}px`, opacity: m.value ? 1 : 0.2 }} />
              <span className="text-[11px] text-crm-ink-400">{monthLabel(m.month)}</span>
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-1.5">
          <Chip className={metaChip}>{p.openLeads} open leads</Chip>
          <Chip className={metaChip}>{money(p.openValue)} in pipeline</Chip>
          <Chip className={metaChip}>{money(p.quotedValue)} quoted</Chip>
        </div>
      </Panel>

      <Panel title="Activity" sub={`${activity} logged in period`}>
        <div className="grid grid-cols-2 gap-2">
          {[
            ["Calls", p.calls],
            ["Emails", p.emails],
            ["SMS", p.sms],
            ["Notes", p.notes],
            ["Quotes accepted", p.quotesAccepted],
            ["Quotes declined", p.quotesDeclined],
          ].map(([k, n]) => (
            <div key={k} className="rounded-lg bg-crm-fill px-3 py-2">
              <div className="text-xs text-crm-ink-600">{k}</div>
              <div className="text-lg font-semibold tabular-nums text-crm-ink">{n}</div>
            </div>
          ))}
        </div>
      </Panel>

      <Panel title="Why their leads were lost" sub={`${p.lost} lost`}>
        {p.lostReasons.length === 0 ? (
          <Nothing>No lost leads in this period.</Nothing>
        ) : (
          p.lostReasons.map(([reason, n]) => <BarRow key={reason} label={reason} value={n} max={maxLost} bar="bg-crm-red" labelWidth={150} />)
        )}
      </Panel>
    </div>
  );
}
