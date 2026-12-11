"use client";

import Link from "next/link";
import { useState } from "react";
import { usePaginatedQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Icon } from "@/components/crm/icons";
import { useSession } from "@/components/crm/session";
import { Btn, Chip, EmptyState, Face, PageHeader, Spinner, countSquare, cx, focusRing } from "@/components/crm/ui";
import { ago, moveDateLabel } from "@/lib/crm/format";
import { audCents } from "@/lib/quote";
import { useNow } from "@/lib/crm/useNow";

const PAGE_SIZE = 50;
type Filter = "all" | "draft" | "ready";

/** Every quote built in the CRM: the quoted leads. */
export default function QuotesPage() {
  const { token } = useSession();
  const now = useNow();
  const { results, status, loadMore } = usePaginatedQuery(api.crm.quotations.list, { token }, { initialNumItems: PAGE_SIZE });
  const [filter, setFilter] = useState<Filter>("all");
  const more = status === "CanLoadMore" || status === "LoadingMore";
  const shown = results.filter((q) => filter === "all" || q.status === filter);
  const count = (f: Filter) => (f === "all" ? results.length : results.filter((q) => q.status === f).length);

  return (
    <div className="crm-content mx-auto w-full max-w-[1240px] px-4 pt-7 pb-10 sm:px-6">
      <PageHeader
        title="Quotes"
        description="Quotes built for leads, newest first."
        actions={
          <Link href="/crm/leads">
            <Btn variant="outline" icon="inbox">
              Quote a lead
            </Btn>
          </Link>
        }
      />

      <nav aria-label="Filter quotes" className="mt-6 flex gap-4 border-b border-crm-border">
        {(["all", "draft", "ready"] as const).map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
            className={cx(
              "-mb-px flex h-10 cursor-pointer items-center gap-1.5 border-b-2 text-[13.5px]",
              filter === f ? "border-crm-ink font-medium text-crm-ink" : "border-transparent text-crm-ink-400 hover:text-crm-ink",
              focusRing,
            )}
          >
            {{ all: "All", draft: "Drafts", ready: "Ready" }[f]}
            <span className={cx(countSquare, "h-5 min-w-5 text-[11.5px]")}>
              {count(f)}
              {f === "all" && more ? "+" : ""}
            </span>
          </button>
        ))}
      </nav>

      {status === "LoadingFirstPage" ? (
        <div className="grid place-items-center py-20">
          <Spinner />
        </div>
      ) : shown.length === 0 ? (
        <EmptyState
          icon="file"
          title={results.length ? "Nothing here" : "No quotes yet"}
          description={results.length ? "No quotes match this filter." : "Open a lead and choose “Create a quote” to build one."}
        />
      ) : (
        <ul className="m-0 mt-1 list-none p-0">
          {shown.map((q) => (
            <li key={q._id} className="border-b border-crm-border last:border-b-0">
              <Link href={`/crm/quotes/${q._id}`} className={cx("flex min-h-[52px] items-center gap-3 rounded-md px-2 py-2 hover:bg-crm-hover", focusRing)}>
                <Face name={q.customerName || "?"} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-[14px] text-crm-ink">{q.customerName || "Unnamed customer"}</span>
                    <span className="font-mono text-[11.5px] text-crm-ink-400">Q#{q.number}</span>
                    {q.leadReference !== null && <span className="hidden font-mono text-[11.5px] text-crm-ink-400 sm:inline">· Lead #{q.leadReference}</span>}
                  </span>
                  <span className="block truncate text-[12.5px] text-crm-ink-400">
                    {q.movingFrom || "—"} → {q.movingTo || "—"}
                  </span>
                </span>
                <span className="hidden w-36 shrink-0 text-[12.5px] text-crm-ink-600 md:block">{q.moveDate ? moveDateLabel(q.moveDate, false) : "No date"}</span>
                <span className="hidden w-32 shrink-0 items-center gap-1.5 lg:flex">
                  <Face name={q.createdBy} size="size-5" className="rounded-[5px] text-[9px]" />
                  <span className="truncate text-[12.5px] text-crm-ink-600">{q.createdBy}</span>
                </span>
                <span className="w-24 shrink-0 text-right text-[13.5px] font-medium tabular-nums text-crm-ink">{audCents(q.total)}</span>
                <span className="hidden w-10 shrink-0 text-right text-[12.5px] tabular-nums text-crm-ink-400 sm:block">{ago(q.updatedAt, now)}</span>
                <span className="w-24 shrink-0 text-right">
                  {q.completed ? <Chip tone="green">Completed</Chip> : q.depositPaid ? <Chip tone="blue">Deposit paid</Chip> : <Chip tone={q.status === "ready" ? "green" : "grey"}>{q.status === "ready" ? "Ready" : "Draft"}</Chip>}
                </span>
                <Icon name="chevronRight" size={14} className="hidden shrink-0 text-crm-ink-400 sm:block" />
              </Link>
            </li>
          ))}
        </ul>
      )}

      {more && (
        <div className="mt-5 flex justify-center">
          <Btn variant="outline" disabled={status === "LoadingMore"} onClick={() => loadMore(PAGE_SIZE)}>
            {status === "LoadingMore" ? "Loading…" : "Load older quotes"}
          </Btn>
        </div>
      )}
    </div>
  );
}
