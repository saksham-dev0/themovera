"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { audCents } from "@/lib/quote";
import { dateTimeLabel, moveDateLabel } from "@/lib/crm/format";
import { Chip, Columns, Face, Page, SectionHead, SplitBar, StatCards, cx, focusRing, rowClass } from "../ui";
import { EmptyLine, Greeting, Split } from "./parts";
import { monthShort, useAccountsDashboard } from "./useAccountsDashboard";

/** Ageing bands, matching Reports; the last two are overdue (over 30 days). */
const AGING_CLASS = ["bg-crm-green", "bg-crm-amber", "bg-crm-red/70", "bg-crm-red"];

const dollars = (n: number) => (n >= 1000 ? `$${Math.round(n / 100) / 10}k` : `$${Math.round(n)}`);

/** Accounts desk: money in, money owed, money out. No leads, no crews. */
export function AccountsDashboard({ switcher }: { switcher?: ReactNode }) {
  const d = useAccountsDashboard();
  const v = (s: string) => (d ? s : "–");

  const change = d && d.collected.lastMonth > 0 ? Math.round(((d.collected.thisMonth - d.collected.lastMonth) / d.collected.lastMonth) * 100) : null;
  const status = !d
    ? "Loading the numbers…"
    : d.overdue.count > 0
      ? `${d.overdue.count} ${d.overdue.count === 1 ? "invoice is" : "invoices are"} overdue (${audCents(d.overdue.amount)}).`
      : d.outstanding.count > 0
        ? "Nothing overdue."
        : "Nothing owed to us.";

  return (
    <Page>
      <Greeting description={status} actions={switcher} />

      <div className="mt-7">
        <StatCards
          stats={[
            { label: "Outstanding", value: v(audCents(d?.outstanding.amount ?? 0)), icon: "receipt", href: "/crm/invoices", since: d ? `${d.outstanding.count} unpaid ${d.outstanding.count === 1 ? "invoice" : "invoices"}` : undefined },
            { label: "Overdue", value: v(audCents(d?.overdue.amount ?? 0)), icon: "alert", href: "/crm/reports", since: d ? `${d.overdue.count} over 30 days since the job` : undefined },
            {
              label: "Collected this month",
              value: v(audCents(d?.collected.thisMonth ?? 0)),
              icon: "card",
              href: "/crm/payments",
              delta: change === null ? undefined : `${change > 0 ? "+" : ""}${change}%`,
              trend: change === null ? undefined : change > 0 ? "up" : change < 0 ? "down" : "flat",
              since: change === null ? (d ? `${d.collected.count} payments` : undefined) : "vs last month",
            },
            { label: "Payouts due", value: v(audCents(d?.payoutsDue.amount ?? 0)), icon: "wallet", href: "/crm/payouts", since: d ? `${d.payoutsDue.people} ${d.payoutsDue.people === 1 ? "person" : "people"} owed` : undefined },
          ]}
        />
      </div>

      <Split
        main={
          <>
            <section aria-label="Invoices">
              <SectionHead title="Invoices needing attention" count={d?.outstanding.count} href="/crm/invoices?view=outstanding" />
              {!d ? (
                <EmptyLine>Loading…</EmptyLine>
              ) : d.attention.length === 0 ? (
                <EmptyLine>No unpaid invoices.</EmptyLine>
              ) : (
                <ul className="m-0 list-none p-0">
                  {d.attention.map((r) => (
                    <li key={r.quoteId} className={rowClass}>
                      <Link href={`/crm/invoices?invoice=${r.quoteId}`} className={cx("flex min-w-0 flex-1 items-center gap-3 rounded-md hover:bg-crm-hover", focusRing)}>
                        <Face name={r.customerName || "?"} />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className="truncate text-[14px] text-crm-ink">{r.customerName || "Customer"}</span>
                            <span className="font-mono text-[11.5px] text-crm-ink-400">INV#{r.number}</span>
                          </span>
                          <span className="block truncate text-[12.5px] text-crm-ink-400">
                            Job {moveDateLabel(r.jobDate, false)} · {r.days} {r.days === 1 ? "day" : "days"} ago{r.sent ? "" : " · not emailed"}
                          </span>
                        </span>
                        <span className="shrink-0 text-[13.5px] font-medium tabular-nums text-crm-ink">{audCents(r.amount)}</span>
                        <span className="hidden w-[84px] shrink-0 text-right sm:block">
                          {r.days > 30 ? (
                            <Chip tone="red" dot>
                              Overdue
                            </Chip>
                          ) : (
                            <Chip tone="amber" dot>
                              Due
                            </Chip>
                          )}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-label="Revenue">
              <SectionHead title="Revenue by month" href="/crm/reports" linkLabel="Reports" />
              <Columns data={(d?.revenue ?? []).map((r) => ({ label: monthShort(r.key), value: r.amount }))} format={dollars} />
              <p className="m-0 mt-2 text-[12px] text-crm-ink-400">Completed jobs, counted when the invoice is paid. Excludes the platform fee.</p>
            </section>
          </>
        }
        side={
          <>
            <section aria-label="Receivables aging">
              <SectionHead title="Receivables aging" href="/crm/reports" linkLabel="Reports" />
              {d && d.outstanding.count === 0 ? (
                <EmptyLine>Nobody owes anything.</EmptyLine>
              ) : (
                <>
                  <SplitBar parts={(d?.ageing ?? []).map((a, i) => ({ label: a.label, value: a.count, className: AGING_CLASS[i] }))} />
                  {d && (
                    <ul className="m-0 mt-3 list-none p-0 text-[12.5px]">
                      {d.ageing.map((a) => (
                        <li key={a.label} className="flex justify-between py-0.5">
                          <span className="text-crm-ink-400">{a.label}</span>
                          <span className="tabular-nums text-crm-ink">{audCents(a.amount)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </section>

            <section aria-label="Recent payments">
              <SectionHead title="Recent payments" href="/crm/payments" />
              {!d ? (
                <EmptyLine>Loading…</EmptyLine>
              ) : d.recentPayments.length === 0 ? (
                <EmptyLine>No payments in the last 6 months.</EmptyLine>
              ) : (
                <ul className="m-0 list-none p-0">
                  {d.recentPayments.map((p) => (
                    <li key={p.key} className={rowClass}>
                      <Link href={`/crm/payments?payment=${encodeURIComponent(p.key)}`} className={cx("flex min-w-0 flex-1 items-center gap-3 rounded-md hover:bg-crm-hover", focusRing)}>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13.5px] text-crm-ink">{p.customerName || "Customer"}</span>
                          <span className="block truncate text-[12px] text-crm-ink-400">
                            {p.kind === "deposit" ? "Deposit" : "Invoice"} · {p.method} · {dateTimeLabel(p.at)}
                          </span>
                        </span>
                        <span className="shrink-0 text-[13px] tabular-nums text-crm-ink">{audCents(p.amount)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-label="Upcoming payouts">
              <SectionHead title="Upcoming payouts" href="/crm/payouts" />
              {!d ? (
                <EmptyLine>Loading…</EmptyLine>
              ) : d.owedPeople.length === 0 ? (
                <EmptyLine>The crew is all paid.</EmptyLine>
              ) : (
                <ul className="m-0 list-none p-0">
                  {d.owedPeople.map((p) => (
                    <li key={p.name} className={rowClass}>
                      <Link href={`/crm/payouts?person=${encodeURIComponent(p.name)}`} className={cx("flex min-w-0 flex-1 items-center gap-3 rounded-md hover:bg-crm-hover", focusRing)}>
                        <Face name={p.name} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13.5px] text-crm-ink">{p.name}</span>
                          <span className="block text-[12px] text-crm-ink-400">
                            {p.jobs} {p.jobs === 1 ? "job" : "jobs"}
                          </span>
                        </span>
                        <span className="shrink-0 text-[13px] tabular-nums text-crm-ink">{audCents(p.amount)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        }
      />
    </Page>
  );
}
