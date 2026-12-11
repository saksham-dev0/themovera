"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import { Facts, MoneyRow, SearchBox, Section, SidePanel, Tabs } from "@/components/crm/accounts/shared";
import { Icon } from "@/components/crm/icons";
import { useSession } from "@/components/crm/session";
import { Btn, Chip, EmptyState, Face, Page, PageHeader, Select, Spinner, StatCards, cx, focusRing } from "@/components/crm/ui";
import { dateTimeLabel, moveDateLabel } from "@/lib/crm/format";
import { PAYMENT_METHODS } from "@/lib/crm/payments";
import { canSee, itemFor } from "@/lib/crm/roles";
import { useNow } from "@/lib/crm/useNow";
import { melbourneMidnight, melbourneToday } from "@/lib/melbourne";
import { audCents } from "@/lib/quote";

type Row = FunctionReturnType<typeof api.crm.accounts.payments>["rows"][number];
type Kind = "all" | "deposit" | "invoice";
type Period = "month" | "lastMonth" | "90d" | "fy" | "all";

const PERIODS: { id: Period; label: string }[] = [
  { id: "month", label: "This month" },
  { id: "lastMonth", label: "Last month" },
  { id: "90d", label: "Last 90 days" },
  { id: "fy", label: "This financial year" },
  { id: "all", label: "All time" },
];

const pad = (n: number) => String(n).padStart(2, "0");

/** [from, until) as Melbourne-midnight timestamps; null = open-ended. */
function range(p: Period, today: string): { since: number | null; until: number | null } {
  const [y, m] = today.split("-").map(Number);
  if (p === "month") return { since: melbourneMidnight(`${y}-${pad(m)}-01`), until: null };
  if (p === "lastMonth") {
    const ly = m === 1 ? y - 1 : y;
    const lm = m === 1 ? 12 : m - 1;
    return { since: melbourneMidnight(`${ly}-${pad(lm)}-01`), until: melbourneMidnight(`${y}-${pad(m)}-01`) };
  }
  if (p === "90d") {
    const d = new Date(Date.UTC(y, m - 1, Number(today.slice(8, 10))) - 89 * 86_400_000);
    return { since: melbourneMidnight(`${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`), until: null };
  }
  // Australian financial year: 1 July to 30 June.
  if (p === "fy") return { since: melbourneMidnight(`${m >= 7 ? y : y - 1}-07-01`), until: null };
  return { since: null, until: null };
}

const kindLabel = (k: Row["kind"]) => (k === "deposit" ? "Deposit" : "Invoice payment");

function matches(r: Row, q: string) {
  if (!q) return true;
  const hay = [r.customerName, r.email, r.method, r.by, `q#${r.quoteNumber}`, r.invoiceNumber ? `#${r.invoiceNumber} ${r.invoiceNumber}` : ""].join(" ").toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .every((w) => hay.includes(w));
}

function csv(rows: Row[]) {
  const cell = (v: string | number) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = ["Date", "Type", "Customer", "Email", "Quote #", "Invoice #", "Method", "Amount", "Recorded by"];
  const lines = rows.map((r) =>
    [
      new Date(r.at).toLocaleString("en-AU", { timeZone: "Australia/Melbourne" }),
      kindLabel(r.kind),
      r.customerName,
      r.email,
      r.quoteNumber,
      r.invoiceNumber ?? "",
      r.method,
      r.amount.toFixed(2),
      r.by,
    ]
      .map(cell)
      .join(","),
  );
  return [head.join(","), ...lines].join("\r\n");
}

/** Accounts: every payment received from customers, deposits and invoice payments. */
export default function PaymentsPage() {
  const { me } = useSession();
  const item = itemFor("payments");
  if (item && !canSee(item, me.role)) {
    return (
      <Page>
        <EmptyState icon="shield" title="You don't have access to this page" description="Payments aren't part of your workspace. Ask an admin if you need them." />
      </Page>
    );
  }
  return <Payments />;
}

function Payments() {
  const { token } = useSession();
  const now = useNow();
  const router = useRouter();
  const pathname = usePathname();
  const selected = useSearchParams().get("payment");
  const [period, setPeriod] = useState<Period>("month");
  const [kind, setKind] = useState<Kind>("all");
  const [method, setMethod] = useState("all");
  const [q, setQ] = useState("");

  const today = melbourneToday(now);
  const { since, until } = range(period, today);
  const data = useQuery(api.crm.accounts.payments, { token, since });

  const inPeriod = (data?.rows ?? []).filter((r) => until === null || r.at < until);
  const byMethod = inPeriod.filter((r) => method === "all" || r.method === method);
  const shown = byMethod.filter((r) => (kind === "all" || r.kind === kind) && matches(r, q.trim()));
  const sum = (rs: Row[]) => rs.reduce((a, r) => a + r.amount, 0);
  const deposits = inPeriod.filter((r) => r.kind === "deposit");
  const balances = inPeriod.filter((r) => r.kind === "invoice");
  const methods = PAYMENT_METHODS.map((m) => ({ m, total: sum(inPeriod.filter((r) => r.method === m)) })).filter((x) => x.total > 0);
  const total = sum(inPeriod);
  const periodLabel = PERIODS.find((p) => p.id === period)!.label.toLowerCase();
  const open = (key: string | null) => router.replace(key ? `${pathname}?payment=${encodeURIComponent(key)}` : pathname, { scroll: false });
  const openRow = (data?.rows ?? []).find((r) => r.key === selected) ?? null;

  function download() {
    const blob = new Blob(["﻿" + csv(shown)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `movera-payments-${period}-${today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="relative flex h-full min-h-0">
      <div className="min-w-0 flex-1 overflow-y-auto">
        <div className="crm-content mx-auto w-full max-w-[1240px] px-4 pt-7 pb-10 sm:px-6">
          <PageHeader
            title="Payments"
            description="Money received from customers: deposits recorded by sales and invoice payments."
            actions={
              <Btn variant="outline" icon="arrowUpRight" disabled={!data || shown.length === 0} onClick={download}>
                Export CSV
              </Btn>
            }
          />

          <div className="mt-6 flex flex-wrap items-center gap-2">
            <Select aria-label="Period" value={period} onChange={(e) => setPeriod(e.target.value as Period)} className="h-8 w-48 text-[13px]">
              {PERIODS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </Select>
            <Select aria-label="Payment method" value={method} onChange={(e) => setMethod(e.target.value)} className="h-8 w-44 text-[13px]">
              <option value="all">Any method</option>
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </Select>
          </div>

          <div className="mt-4">
            <StatCards
              stats={[
                { label: "Received", value: data ? audCents(total) : "–", icon: "wallet", since: `${inPeriod.length} ${inPeriod.length === 1 ? "payment" : "payments"} · ${periodLabel}` },
                { label: "Deposits", value: data ? audCents(sum(deposits)) : "–", icon: "card", since: `${deposits.length} from sales` },
                { label: "Invoice payments", value: data ? audCents(sum(balances)) : "–", icon: "receipt", since: `${balances.length} completed ${balances.length === 1 ? "job" : "jobs"}` },
                { label: "Average payment", value: data && inPeriod.length ? audCents(total / inPeriod.length) : "–", icon: "chart", since: periodLabel },
              ]}
            />
          </div>

          {data && methods.length > 0 && (
            <div className="mt-4 rounded-xl p-4 ring-1 ring-crm-border">
              <div className="text-[13px] font-medium text-crm-ink">By method</div>
              <div className="mt-3 flex h-2 w-full gap-0.5 overflow-hidden rounded-full">
                {methods.map((x, i) => (
                  <span key={x.m} className={METHOD_BAR[i % METHOD_BAR.length]} style={{ width: `${(x.total / total) * 100}%` }} />
                ))}
              </div>
              <ul className="m-0 mt-3 flex list-none flex-wrap gap-x-5 gap-y-1.5 p-0 text-[12.5px] text-crm-ink-400">
                {methods.map((x, i) => (
                  <li key={x.m} className="flex items-center gap-1.5">
                    <span className={cx("size-2 rounded-full", METHOD_BAR[i % METHOD_BAR.length])} />
                    {x.m} <span className="font-medium tabular-nums text-crm-ink">{audCents(x.total)}</span>
                    <span className="tabular-nums">({Math.round((x.total / total) * 100)}%)</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-end justify-between gap-3 border-b border-crm-border">
            <Tabs
              label="Payment types"
              value={kind}
              onChange={setKind}
              tabs={[
                { id: "all", label: "All", count: data ? byMethod.length : null },
                { id: "deposit", label: "Deposits", count: data ? byMethod.filter((r) => r.kind === "deposit").length : null },
                { id: "invoice", label: "Invoice payments", count: data ? byMethod.filter((r) => r.kind === "invoice").length : null },
              ]}
            />
            <SearchBox value={q} onChange={setQ} placeholder="Search name, email, Q# or invoice #…" label="Search payments" />
          </div>

          {data === undefined ? (
            <div className="grid place-items-center py-20">
              <Spinner />
            </div>
          ) : inPeriod.length === 0 ? (
            <EmptyState icon="wallet" title={`No payments ${periodLabel}`} description="Deposits show once sales marks them paid; invoice payments once a job's invoice is paid." />
          ) : shown.length === 0 ? (
            <EmptyState icon="search" title="No matching payments" description="Try a different search, type or method." />
          ) : (
            <ul className="m-0 mt-1 list-none p-0">
              {shown.map((r) => (
                <li key={r.key} className="border-b border-crm-border last:border-b-0">
                  <button
                    type="button"
                    onClick={() => open(r.key)}
                    aria-current={selected === r.key ? "true" : undefined}
                    className={cx("flex min-h-[52px] w-full cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-crm-hover", selected === r.key && "bg-crm-hover", focusRing)}
                  >
                    <Face name={r.customerName || "?"} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-[14px] text-crm-ink">{r.customerName || "Unnamed customer"}</span>
                        <span className="font-mono text-[11.5px] text-crm-ink-400">{r.kind === "invoice" && r.invoiceNumber ? `INV#${r.invoiceNumber}` : `Q#${r.quoteNumber}`}</span>
                      </span>
                      <span className="block truncate text-[12.5px] text-crm-ink-400">Job {moveDateLabel(r.jobDate, false)}</span>
                    </span>
                    <span className="hidden w-48 shrink-0 text-[12.5px] md:block">
                      <span className="block text-crm-ink-600">
                        {r.method} · {dateTimeLabel(r.at)}
                      </span>
                      <span className="block text-crm-ink-400">by {r.by}</span>
                    </span>
                    <span className="w-28 shrink-0 text-right">
                      <span className="block text-[13.5px] font-medium tabular-nums text-crm-ink">{audCents(r.amount)}</span>
                      <span className="block text-[12px] tabular-nums text-crm-ink-400">of {audCents(r.total)}</span>
                    </span>
                    <span className="hidden w-[130px] shrink-0 text-right sm:block">
                      <Chip tone={r.kind === "deposit" ? "blue" : "green"} dot>
                        {kindLabel(r.kind)}
                      </Chip>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {data?.capped && <p className="m-0 mt-4 text-[12.5px] text-crm-ink-400">Showing the latest 1,000 of each type. Pick a shorter period to see everything.</p>}
        </div>
      </div>

      {selected && (
        <SidePanel label="Payment details" heading="Payment" onClose={() => open(null)}>
          {data === undefined ? (
            <div className="grid place-items-center py-16">
              <Spinner />
            </div>
          ) : openRow === null ? (
            <p className="m-0 py-10 text-center text-[13px] text-crm-ink-400">This payment isn&apos;t in the selected period, or it was undone.</p>
          ) : (
            <PaymentDetail r={openRow} rows={data.rows} />
          )}
        </SidePanel>
      )}
    </div>
  );
}

const METHOD_BAR = ["bg-crm-blue", "bg-crm-violet", "bg-crm-cyan", "bg-crm-amber"];

function PaymentDetail({ r, rows }: { r: Row; rows: Row[] }) {
  // Everything this customer has paid on this job (within what's loaded).
  const job = rows.filter((x) => x.quoteId === r.quoteId).sort((a, b) => a.at - b.at);
  return (
    <>
      <div className="flex items-center gap-3">
        <Face name={r.customerName || "?"} size="size-10" className="rounded-[10px] text-[13px]" />
        <div className="min-w-0">
          <h2 className="m-0 truncate text-[17px] font-semibold tracking-tight text-crm-ink">{r.customerName || "Unnamed customer"}</h2>
          <div className="mt-0.5 flex gap-1.5">
            <Chip tone={r.kind === "deposit" ? "blue" : "green"} dot>
              {kindLabel(r.kind)}
            </Chip>
            {r.completed && <Chip tone="green">Job completed</Chip>}
          </div>
        </div>
      </div>

      <div className="mt-5 rounded-xl bg-crm-fill px-4 py-3">
        <div className="text-[12px] text-crm-ink-400">Amount received</div>
        <div className="text-[24px] leading-8 font-semibold tracking-tight tabular-nums text-crm-ink">{audCents(r.amount)}</div>
        <div className="text-[12.5px] text-crm-ink-600">
          {r.method} · {dateTimeLabel(r.at)}
        </div>
      </div>

      <div className="mt-5">
        <Section title="Details">
          <Facts
            rows={[
              ["Recorded by", r.by],
              ["Quote", `#${r.quoteNumber}`],
              ["Invoice", r.invoiceNumber ? `#${r.invoiceNumber}` : "Not invoiced yet"],
              [r.kind === "deposit" ? "Quote total" : "Invoice total", audCents(r.total)],
              ["Job date", moveDateLabel(r.jobDate)],
              ["Email", r.email],
              ["Phone", r.phone],
            ]}
          />
        </Section>

        {job.length > 1 && (
          <Section title="Payments on this job">
            {job.map((x) => (
              <MoneyRow key={x.key} label={kindLabel(x.kind)} detail={`${x.method} · ${dateTimeLabel(x.at)}`} amount={audCents(x.amount)} />
            ))}
            <MoneyRow label="Total received" amount={audCents(job.reduce((a, x) => a + x.amount, 0))} strong />
          </Section>
        )}

        {r.invoiceNumber && (
          <Link href={`/crm/invoices?invoice=${r.quoteId}`} className={cx("mt-5 flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-crm-border text-[13px] font-medium text-crm-ink hover:bg-crm-fill", focusRing)}>
            <Icon name="receipt" size={14} /> View invoice #{r.invoiceNumber}
          </Link>
        )}
      </div>
    </>
  );
}
