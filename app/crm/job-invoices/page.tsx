"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import { Icon } from "@/components/crm/icons";
import { useSession } from "@/components/crm/session";
import { Chip, EmptyState, Face, Page, PageHeader, Spinner, countSquare, cx, focusRing } from "@/components/crm/ui";
import { agoText, moveDateLabel } from "@/lib/crm/format";
import { canSee, itemFor } from "@/lib/crm/roles";
import { audCents } from "@/lib/quote";
import { useNow } from "@/lib/crm/useNow";

type Row = FunctionReturnType<typeof api.crm.jobInvoices.list>["rows"][number];
type View = "todo" | "draft" | "final" | "completed" | "all";

function matches(r: Row, q: string) {
  if (!q) return true;
  const hay = [r.customerName, r.movingFrom, r.movingTo, ...r.crew, `q#${r.quoteNumber}`, r.invoice ? `#${r.invoice.number} ${r.invoice.number}` : ""].join(" ").toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .every((w) => hay.includes(w));
}

const inView = (r: Row, v: View) =>
  v === "all" ? true : v === "todo" ? r.invoice === null : v === "completed" ? r.invoice?.paidAt != null : r.invoice?.paidAt == null && r.invoice?.status === v;

/** Scheduled jobs and their invoices. Click a job to build or edit its invoice. */
export default function JobInvoicesPage() {
  const { me } = useSession();
  const item = itemFor("job-invoices");
  if (item && !canSee(item, me.role)) {
    return (
      <Page>
        <EmptyState icon="shield" title="You don't have access to this page" description="Invoices aren't part of your workspace. Ask an admin if you need them." />
      </Page>
    );
  }
  return <JobInvoices />;
}

function JobInvoices() {
  const { token } = useSession();
  const now = useNow();
  const data = useQuery(api.crm.jobInvoices.list, { token });
  const [view, setView] = useState<View>("all");
  const [q, setQ] = useState("");
  const rows = data?.rows ?? [];
  const shown = rows.filter((r) => inView(r, view) && matches(r, q.trim()));

  return (
    <div className="crm-content mx-auto w-full max-w-[1240px] px-4 pt-7 pb-10 sm:px-6">
      <PageHeader title="Invoice" description="Every scheduled job. Open one to fill in the timesheet, client charges and crew charges." />

      <div className="mt-6 flex flex-wrap items-end justify-between gap-3 border-b border-crm-border">
        <nav aria-label="Filter invoices" className="-mb-px flex min-w-0 gap-4 overflow-x-auto">
          {(["all", "todo", "draft", "final", "completed"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={cx(
                "flex h-10 shrink-0 cursor-pointer items-center gap-1.5 border-b-2 text-[13.5px] transition-colors",
                view === v ? "border-crm-ink font-medium text-crm-ink" : "border-transparent text-crm-ink-400 hover:text-crm-ink",
                focusRing,
              )}
            >
              {{ todo: "To invoice", draft: "Drafts", final: "Final", completed: "Completed", all: "All" }[v]}
              <span className={cx(countSquare, "h-5 min-w-5 text-[11.5px]")}>{data ? rows.filter((r) => inView(r, v)).length : "–"}</span>
            </button>
          ))}
        </nav>
        <label className="mb-2 flex h-8 w-full items-center gap-2 rounded-lg border border-crm-border bg-crm-surface px-2.5 focus-within:border-crm-accent sm:w-64">
          <Icon name="search" size={14} className="text-crm-ink-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name, suburb, crew…"
            aria-label="Search invoices"
            className="min-w-0 flex-1 bg-transparent text-[13px] text-crm-ink placeholder:text-crm-ink-400 focus:outline-none"
          />
        </label>
      </div>

      {data === undefined ? (
        <div className="grid place-items-center py-20">
          <Spinner />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState icon="receipt" title="No scheduled jobs yet" description="Jobs appear here once they're scheduled on the Jobs or Schedule page." />
      ) : shown.length === 0 ? (
        <EmptyState
          icon={q.trim() ? "search" : "check"}
          title={q.trim() ? "No matching jobs" : { todo: "Every job has an invoice", draft: "No drafts", final: "No final invoices yet", completed: "No completed jobs yet", all: "Nothing here" }[view]}
          description={q.trim() ? "Try a different name, suburb or crew member." : "Nothing in this list right now."}
        />
      ) : (
        <ul className="m-0 mt-1 list-none p-0">
          {shown.map((r) => (
            <li key={r.quoteId} className="border-b border-crm-border last:border-b-0">
              <Link href={`/crm/job-invoices/${r.quoteId}`} className={cx("flex min-h-[52px] items-center gap-3 rounded-md px-2 py-2 hover:bg-crm-hover", focusRing)}>
                <Face name={r.customerName || "?"} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-[14px] text-crm-ink">{r.customerName || "Unnamed customer"}</span>
                    <span className="font-mono text-[11.5px] text-crm-ink-400">{r.invoice ? `INV#${r.invoice.number}` : `Q#${r.quoteNumber}`}</span>
                  </span>
                  <span className="block truncate text-[12.5px] text-crm-ink-400">
                    {r.movingFrom || "—"} → {r.movingTo || "—"}
                  </span>
                </span>
                <span className="hidden w-36 shrink-0 text-[12.5px] md:block">
                  <span className="block text-crm-ink-600">{moveDateLabel(r.date, false)}</span>
                  <span className="block text-crm-ink-400">{r.arrivalWindow || "No arrival window"}</span>
                </span>
                <span className="hidden w-44 shrink-0 truncate text-[12.5px] text-crm-ink-600 lg:block">{r.crew.join(", ")}</span>
                <span className="w-24 shrink-0 text-right">
                  {r.invoice ? (
                    <>
                      <span className="block text-[13.5px] font-medium tabular-nums text-crm-ink">{audCents(r.invoice.clientTotal)}</span>
                      <span className="block text-[12px] text-crm-ink-400">{agoText(r.invoice.updatedAt, now)}</span>
                    </>
                  ) : (
                    <span className="text-[12.5px] text-crm-ink-400">—</span>
                  )}
                </span>
                <span className="hidden w-[100px] shrink-0 text-right sm:block">
                  {r.invoice === null ? (
                    <Chip tone="amber" dot>
                      To invoice
                    </Chip>
                  ) : r.invoice.paidAt ? (
                    <Chip tone="green" dot>
                      Completed
                    </Chip>
                  ) : r.invoice.sentAt ? (
                    <Chip tone="blue" dot>
                      Sent
                    </Chip>
                  ) : r.invoice.status === "final" ? (
                    <Chip tone="green" dot>
                      Final
                    </Chip>
                  ) : (
                    <Chip tone="grey" dot>
                      Draft
                    </Chip>
                  )}
                </span>
                <Icon name="chevronRight" size={14} className="hidden shrink-0 text-crm-ink-400 sm:block" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {data?.capped && <p className="m-0 mt-4 text-[12.5px] text-crm-ink-400">Showing the latest 1,000 booked jobs.</p>}
    </div>
  );
}
