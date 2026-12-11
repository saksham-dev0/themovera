"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import { Icon } from "@/components/crm/icons";
import { useSession } from "@/components/crm/session";
import { Btn, Card, EmptyState, Page, PageHeader, Segmented, Select, Spinner, StatCards, cx, focusRing } from "@/components/crm/ui";
import { moveDateLabel } from "@/lib/crm/format";
import { canSee, itemFor } from "@/lib/crm/roles";
import { useNow } from "@/lib/crm/useNow";
import { melbourneMidnight, melbourneToday } from "@/lib/melbourne";
import { audCents } from "@/lib/quote";

type Data = FunctionReturnType<typeof api.crm.accounts.report>;
type Job = Data["jobs"][number];
type Period = "month" | "lastMonth" | "3m" | "12m" | "fy" | "lastFy" | "all";

const PERIODS: { id: Period; label: string }[] = [
  { id: "month", label: "This month" },
  { id: "lastMonth", label: "Last month" },
  { id: "3m", label: "Last 3 months" },
  { id: "12m", label: "Last 12 months" },
  { id: "fy", label: "This financial year" },
  { id: "lastFy", label: "Last financial year" },
  { id: "all", label: "All time" },
];

const pad = (n: number) => String(n).padStart(2, "0");
const ym = (y: number, m: number) => `${y}-${pad(m)}`;
/** Shift a YYYY-MM by n months. */
function addMonths(month: string, n: number) {
  const [y, m] = month.split("-").map(Number);
  const i = y * 12 + (m - 1) + n;
  return ym(Math.floor(i / 12), (i % 12) + 1);
}
const startOf = (month: string) => melbourneMidnight(`${month}-01`);

/** First month and last month (inclusive) of a period, plus [since, until) timestamps. */
function range(p: Period, today: string) {
  const cur = today.slice(0, 7);
  const [y, m] = cur.split("-").map(Number);
  const fyStart = ym(m >= 7 ? y : y - 1, 7);
  const span = (from: string | null, to: string) => ({ from, to, since: from ? startOf(from) : null, until: to === cur ? null : startOf(addMonths(to, 1)) });
  switch (p) {
    case "month":
      return span(cur, cur);
    case "lastMonth":
      return span(addMonths(cur, -1), addMonths(cur, -1));
    case "3m":
      return span(addMonths(cur, -2), cur);
    case "12m":
      return span(addMonths(cur, -11), cur);
    case "fy":
      return span(fyStart, cur);
    case "lastFy":
      return span(addMonths(fyStart, -12), addMonths(fyStart, -1));
    case "all":
      return span(null, cur);
  }
}

const monthOf = (ts: number) => melbourneToday(ts).slice(0, 7);
const monthLabel = (month: string, long = false) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-AU", long ? { month: "long", year: "numeric" } : { month: "short" });
};
const signed = (n: number) => `${n < 0 ? "−" : ""}${audCents(Math.abs(n))}`;
const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "–");
const sum = (xs: number[]) => Math.round(xs.reduce((a, x) => a + x, 0) * 100) / 100;

/** Accounts: revenue, margin and cash flow for a period, plus who owes what right now. */
export default function ReportsPage() {
  const { me } = useSession();
  const item = itemFor("reports");
  if (item && !canSee(item, me.role)) {
    return (
      <Page>
        <EmptyState icon="shield" title="You don't have access to this page" description="Reports aren't part of your workspace. Ask an admin if you need them." />
      </Page>
    );
  }
  return <Reports />;
}

function Reports() {
  const { token } = useSession();
  const now = useNow();
  const [period, setPeriod] = useState<Period>("fy");
  const today = melbourneToday(now);
  const r = range(period, today);
  const data = useQuery(api.crm.accounts.report, { token, since: r.since, until: r.until });

  return (
    <div className="crm-content mx-auto w-full max-w-[1240px] px-4 pt-7 pb-10 sm:px-6">
      <PageHeader
        title="Reports"
        description="Revenue and margin from completed jobs, cash in and out, and what's owed right now."
        actions={
          <Select aria-label="Period" value={period} onChange={(e) => setPeriod(e.target.value as Period)} className="h-8 w-52 text-[13px]">
            {PERIODS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </Select>
        }
      />
      {data === undefined ? (
        <div className="grid place-items-center py-24">
          <Spinner />
        </div>
      ) : (
        <Body data={data} from={r.from} to={r.to} today={today} periodLabel={PERIODS.find((p) => p.id === period)!.label} />
      )}
    </div>
  );
}

function Body({ data, from, to, today, periodLabel }: { data: Data; from: string | null; to: string; today: string; periodLabel: string }) {
  // Months on the axis: the period's months; "All time" starts at the first record.
  const firstSeen = [...data.jobs.map((j) => j.paidAt), ...data.cashIn.map((c) => c.at), ...data.cashOut.map((c) => c.at)].reduce((a, t) => Math.min(a, t), Infinity);
  const start = from ?? (Number.isFinite(firstSeen) ? monthOf(firstSeen) : to);
  const months: string[] = [];
  for (let mo = start; mo <= to && months.length < 120; mo = addMonths(mo, 1)) months.push(mo);

  const rows = months.map((mo) => {
    const jobs = data.jobs.filter((j) => monthOf(j.paidAt) === mo);
    const cashIn = sum(data.cashIn.filter((c) => monthOf(c.at) === mo).map((c) => c.amount));
    const cashOut = sum(data.cashOut.filter((c) => monthOf(c.at) === mo).map((c) => c.amount));
    const revenue = sum(jobs.map((j) => j.revenue));
    const crew = sum(jobs.map((j) => j.crewCost));
    return { month: mo, cashIn, cashOut, net: Math.round((cashIn - cashOut) * 100) / 100, revenue, crew, margin: Math.round((revenue - crew) * 100) / 100, jobs: jobs.length };
  });

  const revenue = sum(data.jobs.map((j) => j.revenue));
  const crew = sum(data.jobs.map((j) => j.crewCost));
  const fees = sum(data.jobs.map((j) => j.platformFee));
  const margin = Math.round((revenue - crew) * 100) / 100;
  const cashIn = sum(data.cashIn.map((c) => c.amount));
  const cashOut = sum(data.cashOut.map((c) => c.amount));
  const deposits = sum(data.cashIn.filter((c) => c.kind === "deposit").map((c) => c.amount));

  return (
    <>
      <div className="mt-6">
        <StatCards
          stats={[
            { label: "Revenue", value: audCents(revenue), icon: "trend", since: `${data.jobs.length} completed ${data.jobs.length === 1 ? "job" : "jobs"} · +${audCents(fees)} platform fees` },
            { label: "Crew cost", value: audCents(crew), icon: "hardHat", since: `${pct(crew, revenue)} of revenue` },
            { label: "Gross margin", value: signed(margin), icon: "chart", since: `${pct(margin, revenue)} margin` },
            { label: "Net cash", value: signed(cashIn - cashOut), icon: "wallet", since: `${audCents(cashIn)} in · ${audCents(cashOut)} out` },
          ]}
        />
      </div>

      <Card className="mt-6 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="m-0 text-[15px] font-semibold text-crm-ink">Cash in and out by month</h2>
            <p className="m-0 mt-0.5 text-[12.5px] text-crm-ink-400">
              {periodLabel} · in = deposits ({audCents(deposits)}) and invoice payments · out = crew payouts
            </p>
          </div>
          <Legend />
        </div>
        <CashChart rows={rows} />
        <MonthTable rows={rows} />
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Ageing
          title="Customers owe"
          hint="Final invoices not paid yet, by how long ago the job was."
          today={today}
          items={data.receivables.map((x) => ({ key: x.quoteId, label: x.customerName || "Customer", sub: `INV#${x.number}`, jobDate: x.jobDate, amount: x.amount, href: `/crm/invoices?invoice=${x.quoteId}` }))}
          empty="Nobody owes anything."
        />
        <Ageing
          title="Crew owed"
          hint="Crew and sub-contractors not paid yet on final invoices."
          today={today}
          items={data.payables.map((x) => ({ key: `${x.quoteId}:${x.payee}`, label: x.payee, sub: `INV#${x.number}`, jobDate: x.jobDate, amount: x.amount, href: `/crm/payouts?person=${encodeURIComponent(x.payee)}` }))}
          empty="The crew is all paid."
        />
      </div>

      <BySales jobs={data.jobs} />
      <JobsTable jobs={data.jobs} periodLabel={periodLabel} />

      {data.capped && <p className="m-0 mt-4 text-[12.5px] text-crm-ink-400">Very busy period: only the first 2,000 records of each kind are counted. Pick a shorter period for exact figures.</p>}
    </>
  );
}

/* ───────────── Chart ───────────── */

const IN_BAR = "bg-crm-blue";
// Dark mode uses a slightly deeper amber so it sits in the validated lightness band.
const OUT_BAR = "bg-crm-amber dark:bg-[oklch(0.7_0.15_72)]";

function Legend() {
  return (
    <ul className="m-0 flex list-none gap-4 p-0 text-[12.5px] text-crm-ink-600">
      <li className="flex items-center gap-1.5">
        <span className={cx("size-2.5 rounded-[3px]", IN_BAR)} /> Cash in
      </li>
      <li className="flex items-center gap-1.5">
        <span className={cx("size-2.5 rounded-[3px]", OUT_BAR)} /> Cash out
      </li>
    </ul>
  );
}

/** A round axis maximum and its tick step (4 gridlines). */
function niceScale(max: number) {
  if (max <= 0) return { top: 100, step: 25 };
  const raw = max / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((f) => f * mag).find((s) => s >= raw)!;
  return { top: step * 4, step };
}
const compact = (n: number) => (n >= 1000 ? `$${Math.round(n / 100) / 10}k` : `$${Math.round(n)}`);

function CashChart({ rows }: { rows: { month: string; cashIn: number; cashOut: number; net: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(0, ...rows.flatMap((r) => [r.cashIn, r.cashOut]));
  const { top, step } = niceScale(max);
  const H = 200;
  const ticks = [0, 1, 2, 3, 4].map((i) => i * step);
  const labelEvery = rows.length > 18 ? 3 : rows.length > 12 ? 2 : 1;

  if (max === 0) return <p className="m-0 mt-8 mb-4 text-center text-[13px] text-crm-ink-400">No money moved in this period.</p>;

  return (
    <div className="mt-5 flex gap-2" role="img" aria-label="Cash in and cash out by month. The table below has the figures.">
      <div className="relative w-12 shrink-0 text-right text-[11px] tabular-nums text-crm-ink-400" style={{ height: H }}>
        {ticks.map((t) => (
          <span key={t} className="absolute right-0" style={{ bottom: `${(t / top) * 100}%`, transform: "translateY(50%)" }}>
            {compact(t)}
          </span>
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <div className="relative" style={{ height: H }}>
          {ticks.map((t) => (
            <div key={t} className={cx("absolute inset-x-0 border-t", t === 0 ? "border-crm-ink-400/40" : "border-crm-border")} style={{ bottom: `${(t / top) * 100}%` }} />
          ))}
          <div className="absolute inset-0 flex">
            {rows.map((r, i) => (
              <button
                key={r.month}
                type="button"
                aria-label={`${monthLabel(r.month, true)}: in ${audCents(r.cashIn)}, out ${audCents(r.cashOut)}, net ${signed(r.net)}`}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                className={cx("relative flex h-full min-w-0 flex-1 cursor-default items-end justify-center gap-[2px] px-[12%]", hover === i && "bg-crm-hover", focusRing)}
              >
                <span className={cx("w-full max-w-5 rounded-t-[4px]", IN_BAR)} style={{ height: `${(r.cashIn / top) * 100}%` }} />
                <span className={cx("w-full max-w-5 rounded-t-[4px]", OUT_BAR)} style={{ height: `${(r.cashOut / top) * 100}%` }} />
                {hover === i && (
                  <span
                    className={cx(
                      "pointer-events-none absolute bottom-full z-10 mb-2 w-44 rounded-lg bg-crm-surface p-2.5 text-left text-[12px] shadow-crm-dialog ring-1 ring-crm-border",
                      i < rows.length / 2 ? "left-0" : "right-0",
                    )}
                  >
                    <span className="mb-1 block font-medium text-crm-ink">{monthLabel(r.month, true)}</span>
                    <TipRow swatch={IN_BAR} label="In" value={audCents(r.cashIn)} />
                    <TipRow swatch={OUT_BAR} label="Out" value={audCents(r.cashOut)} />
                    <span className="mt-1 flex justify-between border-t border-crm-border pt-1 text-crm-ink">
                      Net <span className="tabular-nums">{signed(r.net)}</span>
                    </span>
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-1.5 flex text-[11px] text-crm-ink-400">
          {rows.map((r, i) => (
            <span key={r.month} className="min-w-0 flex-1 truncate text-center">
              {i % labelEvery === 0 ? monthLabel(r.month) : ""}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function TipRow({ swatch, label, value }: { swatch: string; label: string; value: string }) {
  return (
    <span className="flex items-center justify-between text-crm-ink-600">
      <span className="flex items-center gap-1.5">
        <span className={cx("size-2 rounded-[2px]", swatch)} />
        {label}
      </span>
      <span className="tabular-nums text-crm-ink">{value}</span>
    </span>
  );
}

function MonthTable({ rows }: { rows: { month: string; cashIn: number; cashOut: number; net: number; revenue: number; crew: number; margin: number; jobs: number }[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-5 border-t border-crm-border pt-3">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className={cx("flex cursor-pointer items-center gap-1 rounded text-[13px] font-medium text-crm-ink-600 hover:text-crm-ink", focusRing)}>
        <Icon name={open ? "chevronUp" : "chevronDown"} size={14} /> {open ? "Hide" : "Show"} figures by month
      </button>
      {open && (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-[13px]">
            <thead>
              <tr className="text-left text-[12px] text-crm-ink-400">
                {["Month", "Cash in", "Cash out", "Net", "Jobs", "Revenue", "Crew cost", "Margin"].map((h, i) => (
                  <th key={h} className={cx("border-b border-crm-border py-2 font-medium", i > 0 && "text-right")}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.month} className="border-b border-crm-border last:border-b-0">
                  <td className="py-2 text-crm-ink">{monthLabel(r.month, true)}</td>
                  <td className="py-2 text-right tabular-nums text-crm-ink">{audCents(r.cashIn)}</td>
                  <td className="py-2 text-right tabular-nums text-crm-ink">{audCents(r.cashOut)}</td>
                  <td className={cx("py-2 text-right tabular-nums", r.net < 0 ? "text-crm-red-fg" : "text-crm-ink")}>{signed(r.net)}</td>
                  <td className="py-2 text-right tabular-nums text-crm-ink-600">{r.jobs}</td>
                  <td className="py-2 text-right tabular-nums text-crm-ink">{audCents(r.revenue)}</td>
                  <td className="py-2 text-right tabular-nums text-crm-ink">{audCents(r.crew)}</td>
                  <td className={cx("py-2 text-right tabular-nums", r.margin < 0 ? "text-crm-red-fg" : "text-crm-ink")}>{signed(r.margin)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ───────────── Owed (ageing) ───────────── */

const BUCKETS = [
  { label: "0–30 days", max: 30 },
  { label: "31–60 days", max: 60 },
  { label: "61–90 days", max: 90 },
  { label: "Over 90 days", max: Infinity },
];

function daysSince(ymd: string, today: string) {
  const utc = (x: string) => {
    const [y, m, d] = x.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.max(0, Math.round((utc(today) - utc(ymd)) / 86_400_000));
}

function Ageing({
  title,
  hint,
  today,
  items,
  empty,
}: {
  title: string;
  hint: string;
  today: string;
  items: { key: string; label: string; sub: string; jobDate: string; amount: number; href: string }[];
  empty: string;
}) {
  const total = sum(items.map((i) => i.amount));
  const age = (i: { jobDate: string }) => (/^\d{4}-\d{2}-\d{2}$/.test(i.jobDate) ? daysSince(i.jobDate, today) : 0);
  const buckets = BUCKETS.map((b, bi) => {
    const lo = bi === 0 ? -1 : BUCKETS[bi - 1].max;
    const inB = items.filter((i) => age(i) > lo && age(i) <= b.max);
    return { ...b, amount: sum(inB.map((i) => i.amount)), count: inB.length };
  });
  const top = [...items].sort((a, b) => b.amount - a.amount).slice(0, 5);
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="m-0 text-[15px] font-semibold text-crm-ink">{title}</h2>
          <p className="m-0 mt-0.5 text-[12.5px] text-crm-ink-400">{hint} As of today.</p>
        </div>
        <span className="text-[18px] font-semibold tabular-nums text-crm-ink">{audCents(total)}</span>
      </div>
      {items.length === 0 ? (
        <p className="m-0 mt-5 text-[13px] text-crm-ink-400">{empty}</p>
      ) : (
        <>
          <dl className="m-0 mt-4 grid grid-cols-4 gap-2">
            {buckets.map((b, i) => (
              <div key={b.label} className={cx("rounded-lg px-2.5 py-2", i === 3 && b.amount > 0 ? "bg-crm-red-bg" : "bg-crm-fill")}>
                <dt className={cx("text-[11.5px]", i === 3 && b.amount > 0 ? "text-crm-red-fg" : "text-crm-ink-400")}>{b.label}</dt>
                <dd className="m-0 mt-0.5 text-[13.5px] font-medium tabular-nums text-crm-ink">{audCents(b.amount)}</dd>
                <dd className="m-0 text-[11.5px] text-crm-ink-400">{b.count}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 text-[12px] font-medium text-crm-ink-400">Largest</div>
          <ul className="m-0 mt-1 list-none p-0">
            {top.map((i) => (
              <li key={i.key} className="border-b border-crm-border last:border-b-0">
                <Link href={i.href} className={cx("flex items-center justify-between gap-3 rounded py-2 text-[13px] hover:bg-crm-hover", focusRing)}>
                  <span className="min-w-0">
                    <span className="block truncate text-crm-ink">{i.label}</span>
                    <span className="block text-[12px] text-crm-ink-400">
                      {i.sub} · job {moveDateLabel(i.jobDate, false)} · {age(i)} days ago
                    </span>
                  </span>
                  <span className="shrink-0 tabular-nums text-crm-ink">{audCents(i.amount)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

/* ───────────── By salesperson ───────────── */

function BySales({ jobs }: { jobs: Job[] }) {
  const map = new Map<string, { jobs: number; revenue: number; crew: number }>();
  for (const j of jobs) {
    const k = j.quotedBy || "Unknown";
    const cur = map.get(k) ?? { jobs: 0, revenue: 0, crew: 0 };
    map.set(k, { jobs: cur.jobs + 1, revenue: cur.revenue + j.revenue, crew: cur.crew + j.crewCost });
  }
  const rows = [...map.entries()].sort((a, b) => b[1].revenue - a[1].revenue);
  if (rows.length === 0) return null;
  return (
    <Card className="mt-6 p-5">
      <h2 className="m-0 text-[15px] font-semibold text-crm-ink">By salesperson</h2>
      <p className="m-0 mt-0.5 text-[12.5px] text-crm-ink-400">Completed jobs in the period, by who quoted them.</p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[520px] border-collapse text-[13px]">
          <thead>
            <tr className="text-left text-[12px] text-crm-ink-400">
              {["Salesperson", "Jobs", "Revenue", "Crew cost", "Margin", "Margin %"].map((h, i) => (
                <th key={h} className={cx("border-b border-crm-border py-2 font-medium", i > 0 && "text-right")}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([name, v]) => {
              const m = v.revenue - v.crew;
              return (
                <tr key={name} className="border-b border-crm-border last:border-b-0">
                  <td className="py-2 text-crm-ink">{name}</td>
                  <td className="py-2 text-right tabular-nums text-crm-ink-600">{v.jobs}</td>
                  <td className="py-2 text-right tabular-nums text-crm-ink">{audCents(v.revenue)}</td>
                  <td className="py-2 text-right tabular-nums text-crm-ink">{audCents(v.crew)}</td>
                  <td className={cx("py-2 text-right tabular-nums", m < 0 ? "text-crm-red-fg" : "text-crm-ink")}>{signed(m)}</td>
                  <td className="py-2 text-right tabular-nums text-crm-ink-600">{pct(m, v.revenue)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/* ───────────── Margin by job ───────────── */

type Sort = "recent" | "lowest" | "highest";

function JobsTable({ jobs, periodLabel }: { jobs: Job[]; periodLabel: string }) {
  const [sort, setSort] = useState<Sort>("recent");
  const [all, setAll] = useState(false);
  const m = (j: Job) => j.revenue - j.crewCost;
  const sorted = [...jobs].sort((a, b) => (sort === "recent" ? b.paidAt - a.paidAt : sort === "lowest" ? m(a) - m(b) : m(b) - m(a)));
  const shown = all ? sorted : sorted.slice(0, 15);

  function download() {
    const cell = (v: string | number) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
    const head = ["Invoice #", "Customer", "Job date", "Paid", "Salesperson", "Revenue (ex fee)", "Platform fee", "Crew cost", "Margin", "Margin %"];
    const lines = sorted.map((j) =>
      [j.number, j.customerName, j.jobDate, melbourneToday(j.paidAt), j.quotedBy, j.revenue.toFixed(2), j.platformFee.toFixed(2), j.crewCost.toFixed(2), m(j).toFixed(2), j.revenue > 0 ? ((m(j) / j.revenue) * 100).toFixed(1) : ""]
        .map(cell)
        .join(","),
    );
    const url = URL.createObjectURL(new Blob(["﻿" + [head.join(","), ...lines].join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `movera-job-margins-${periodLabel.toLowerCase().replace(/\s+/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Card className="mt-6 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="m-0 text-[15px] font-semibold text-crm-ink">Margin by job</h2>
          <p className="m-0 mt-0.5 text-[12.5px] text-crm-ink-400">Revenue excludes the platform fee, as on the invoice&apos;s job summary.</p>
        </div>
        <div className="flex items-center gap-2">
          <Segmented
            label="Sort jobs"
            value={sort}
            onChange={setSort}
            items={[
              { id: "recent", label: "Recent" },
              { id: "lowest", label: "Lowest margin" },
              { id: "highest", label: "Highest" },
            ]}
          />
          <Btn variant="outline" icon="arrowUpRight" disabled={jobs.length === 0} onClick={download}>
            CSV
          </Btn>
        </div>
      </div>
      {jobs.length === 0 ? (
        <p className="m-0 mt-5 text-[13px] text-crm-ink-400">No jobs completed in this period.</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-[13px]">
            <thead>
              <tr className="text-left text-[12px] text-crm-ink-400">
                {["Job", "Job date", "Revenue", "Crew cost", "Margin", "Margin %"].map((h, i) => (
                  <th key={h} className={cx("border-b border-crm-border py-2 font-medium", i > 1 && "text-right")}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((j) => {
                const mm = m(j);
                return (
                  <tr key={j.quoteId} className="border-b border-crm-border last:border-b-0">
                    <td className="py-2">
                      <Link href={`/crm/invoices?invoice=${j.quoteId}`} className={cx("rounded text-crm-ink hover:underline", focusRing)}>
                        {j.customerName || "Customer"}
                      </Link>
                      <span className="ms-2 font-mono text-[11.5px] text-crm-ink-400">INV#{j.number}</span>
                    </td>
                    <td className="py-2 text-crm-ink-600">{moveDateLabel(j.jobDate, false)}</td>
                    <td className="py-2 text-right tabular-nums text-crm-ink">{audCents(j.revenue)}</td>
                    <td className="py-2 text-right tabular-nums text-crm-ink">{audCents(j.crewCost)}</td>
                    <td className={cx("py-2 text-right tabular-nums", mm < 0 ? "text-crm-red-fg" : "text-crm-ink")}>
                      {mm < 0 && <Icon name="alert" size={12} className="me-1 inline" />}
                      {signed(mm)}
                    </td>
                    <td className="py-2 text-right tabular-nums text-crm-ink-600">{pct(mm, j.revenue)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {sorted.length > 15 && (
            <button type="button" onClick={() => setAll((a) => !a)} className={cx("mt-3 cursor-pointer rounded text-[13px] font-medium text-crm-ink-600 hover:text-crm-ink", focusRing)}>
              {all ? "Show fewer" : `Show all ${sorted.length} jobs`}
            </button>
          )}
        </div>
      )}
    </Card>
  );
}
