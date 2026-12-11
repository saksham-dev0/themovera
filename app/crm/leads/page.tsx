"use client";

import { useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { usePaginatedQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Icon } from "@/components/crm/icons";
import { LeadPanel } from "@/components/crm/leads/LeadPanel";
import { NewLeadDialog } from "@/components/crm/leads/NewLeadDialog";
import { LeadRowItem, type LeadRow } from "@/components/crm/leads/LeadRows";
import { useSession } from "@/components/crm/session";
import { Btn, EmptyState, PageHeader, Select, Spinner, countSquare, cx, focusRing } from "@/components/crm/ui";
import { LEAD_STATUS, type LeadStatus } from "@/lib/crm/format";
import { useNow } from "@/lib/crm/useNow";

const PAGE_SIZE = 50;

type Filter = "all" | LeadStatus;

function matches(l: LeadRow, q: string) {
  if (!q) return true;
  const hay = [l.name, l.email, l.phone, l.movingFrom, l.movingTo ?? "", l.reference !== null ? `#${l.reference} ${l.reference}` : ""].join(" ").toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .every((w) => hay.includes(w));
}

/** Every lead captured by the website's quote forms, newest first. */
export default function LeadsPage() {
  const { token, me } = useSession();
  const now = useNow();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const selected = params.get("lead");
  const creating = params.get("new") === "1";

  const { results, status, loadMore } = usePaginatedQuery(api.crm.leads.list, { token }, { initialNumItems: PAGE_SIZE });
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  /** "all", "website", or a staff id: who brought the lead in (for commission). */
  const [addedBy, setAddedBy] = useState("all");

  const creators = useMemo(() => {
    const m = new Map<string, string>();
    for (const l of results) if (l.createdBy) m.set(l.createdBy.id, l.createdBy.name);
    m.delete(me._id);
    return [...m].sort((a, b) => a[1].localeCompare(b[1]));
  }, [results, me._id]);

  const counts = useMemo(() => {
    const c: Partial<Record<LeadStatus, number>> = {};
    for (const l of results) c[l.status] = (c[l.status] ?? 0) + 1;
    return c;
  }, [results]);

  const byCreator = (l: LeadRow) => addedBy === "all" || (addedBy === "website" ? !l.createdBy : l.createdBy?.id === addedBy);
  const shown = results.filter((l) => (filter === "all" || l.status === filter) && byCreator(l) && matches(l, q.trim()));
  const tabs: Filter[] = ["all", ...(Object.keys(LEAD_STATUS) as LeadStatus[]).filter((s) => counts[s])];
  const more = status === "CanLoadMore" || status === "LoadingMore";

  const open = (id: Id<"quoteRequests"> | null) => router.replace(id ? `${pathname}?lead=${id}` : pathname, { scroll: false });

  return (
    <div className="relative flex h-full min-h-0">
      <div className="min-w-0 flex-1 overflow-y-auto">
        <div className="crm-content mx-auto w-full max-w-[1240px] px-4 pt-7 pb-10 sm:px-6">
          <PageHeader
            title="Leads"
            description="Website enquiries and leads added by the team, newest first."
            actions={
              <Btn icon="plus" onClick={() => router.replace(`${pathname}?new=1`, { scroll: false })}>
                New lead
              </Btn>
            }
          />

          <div className="mt-6 flex flex-wrap items-end justify-between gap-3 border-b border-crm-border">
            <nav aria-label="Filter by status" className="-mb-px flex min-w-0 gap-4 overflow-x-auto">
              {tabs.map((t) => {
                const on = filter === t;
                const n = t === "all" ? results.length : (counts[t] ?? 0);
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setFilter(t)}
                    aria-pressed={on}
                    className={cx(
                      "relative flex h-10 shrink-0 cursor-pointer items-center gap-1.5 border-b-2 text-[13.5px] transition-colors",
                      on ? "border-crm-ink font-medium text-crm-ink" : "border-transparent text-crm-ink-400 hover:text-crm-ink",
                      focusRing,
                    )}
                  >
                    {t === "all" ? "All" : LEAD_STATUS[t].label}
                    <span className={cx(countSquare, "h-5 min-w-5 text-[11.5px]")}>
                      {n}
                      {t === "all" && more ? "+" : ""}
                    </span>
                  </button>
                );
              })}
            </nav>
            <div className="mb-2 flex w-full flex-wrap gap-2 sm:w-auto">
            <Select aria-label="Added by" value={addedBy} onChange={(e) => setAddedBy(e.target.value)} className="h-8 w-full text-[13px] sm:w-44">
              <option value="all">Added by: anyone</option>
              <option value="website">Website (customer)</option>
              <option value={me._id}>Added by me</option>
              {creators.map(([id, name]) => (
                <option key={id} value={id}>
                  Added by {name}
                </option>
              ))}
            </Select>
            <label className="flex h-8 w-full items-center gap-2 rounded-lg border border-crm-border bg-crm-surface px-2.5 focus-within:border-crm-accent sm:w-64">
              <Icon name="search" size={14} className="text-crm-ink-400" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search name, phone, suburb…"
                aria-label="Search leads"
                className="min-w-0 flex-1 bg-transparent text-[13px] text-crm-ink placeholder:text-crm-ink-400 focus:outline-none"
              />
            </label>
            </div>
          </div>

          {status === "LoadingFirstPage" ? (
            <div className="grid place-items-center py-20">
              <Spinner />
            </div>
          ) : results.length === 0 ? (
            <EmptyState icon="inbox" title="No leads yet" description="Website enquiries appear here as they arrive, or add one yourself." />
          ) : shown.length === 0 ? (
            <EmptyState icon="search" title="No matching leads" description={more ? "Only loaded leads are searched. Load more to search further back." : "Try a different name, phone or suburb."} />
          ) : (
            <ul className="m-0 mt-1 list-none p-0">
              {shown.map((l) => (
                <LeadRowItem key={l._id} lead={l} now={now} active={l._id === selected} onOpen={() => open(l._id)} />
              ))}
            </ul>
          )}

          {more && (
            <div className="mt-5 flex justify-center">
              <Btn variant="outline" disabled={status === "LoadingMore"} onClick={() => loadMore(PAGE_SIZE)}>
                {status === "LoadingMore" ? "Loading…" : "Load older leads"}
              </Btn>
            </div>
          )}
        </div>
      </div>

      {selected && <LeadPanel key={selected} leadId={selected} onClose={() => open(null)} />}
      {creating && <NewLeadDialog onClose={() => open(null)} onCreated={(id) => open(id)} />}
    </div>
  );
}
