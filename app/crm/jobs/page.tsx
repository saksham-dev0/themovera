"use client";

import { useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Icon } from "@/components/crm/icons";
import { JobPanel } from "@/components/crm/jobs/JobPanel";
import { ScheduleDialog, type Job } from "@/components/crm/jobs/ScheduleDialog";
import { useSession } from "@/components/crm/session";
import { Chip, EmptyState, Face, Page, PageHeader, Select, Spinner, countSquare, cx, focusRing } from "@/components/crm/ui";
import { ago, moveDateLabel } from "@/lib/crm/format";
import { canSee, itemFor } from "@/lib/crm/roles";
import { useNow } from "@/lib/crm/useNow";

type View = "all" | "todo" | "scheduled" | "completed";

function matches(j: Job, q: string) {
  if (!q) return true;
  const hay = [j.customerName, j.phone, j.email, j.movingFrom, j.movingTo, ...j.extraStops, j.leadReference !== null ? `#${j.leadReference} ${j.leadReference}` : "", `q#${j.quoteNumber}`]
    .join(" ")
    .toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .every((w) => hay.includes(w));
}

/** Booked jobs: every lead whose deposit has been paid, ready to schedule. */
export default function JobsPage() {
  const { me } = useSession();
  const item = itemFor("jobs");
  if (item && !canSee(item, me.role)) {
    return (
      <Page>
        <EmptyState icon="shield" title="You don't have access to this page" description="Jobs isn't part of your workspace. Ask an admin if you need it." />
      </Page>
    );
  }
  return <Jobs />;
}

function Jobs() {
  const { token } = useSession();
  const now = useNow();
  const router = useRouter();
  const pathname = usePathname();
  const selected = useSearchParams().get("job");
  const data = useQuery(api.crm.jobs.list, { token });
  const [q, setQ] = useState("");
  const [quotedBy, setQuotedBy] = useState("all");
  const [view, setView] = useState<View>("all");
  const [scheduling, setScheduling] = useState<Job | null>(null);

  const jobs = useMemo(() => data?.jobs ?? [], [data]);
  const people = useMemo(() => [...new Set(jobs.map((j) => j.quotedBy))].sort(), [jobs]);
  const inView = (j: Job, v: View) =>
    v === "all" || (v === "completed" ? j.completedAt !== null : v === "scheduled" ? j.schedule !== null && j.completedAt === null : j.schedule === null);
  const filtered = jobs.filter((j) => (quotedBy === "all" || j.quotedBy === quotedBy) && matches(j, q.trim()));
  const shown = filtered.filter((j) => inView(j, view));
  // Scheduled jobs read best in date order, soonest first.
  if (view === "scheduled") shown.sort((a, b) => a.schedule!.date.localeCompare(b.schedule!.date) || a.schedule!.arrivalWindow.localeCompare(b.schedule!.arrivalWindow));
  const openJob = jobs.find((j) => j._id === selected) ?? null;
  const open = (id: string | null) => router.replace(id ? `${pathname}?job=${id}` : pathname, { scroll: false });

  return (
    <div className="relative flex h-full min-h-0">
      <div className="min-w-0 flex-1 overflow-y-auto">
        <div className="crm-content mx-auto w-full max-w-[1240px] px-4 pt-7 pb-10 sm:px-6">
          <PageHeader title="Jobs" description="Leads who have paid their deposit. Schedule each one with a date, crew and truck." />

          <div className="mt-6 flex flex-wrap items-end justify-between gap-3 border-b border-crm-border">
            <nav aria-label="Job lists" className="-mb-px flex min-w-0 gap-4 overflow-x-auto">
              {(["all", "todo", "scheduled", "completed"] as const).map((v) => (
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
                  {{ todo: "To schedule", scheduled: "Scheduled", completed: "Completed", all: "All" }[v]}
                  <span className={cx(countSquare, "h-5 min-w-5 text-[11.5px]")}>
                    {data ? jobs.filter((j) => inView(j, v)).length : "–"}
                    {v === "all" && data?.capped ? "+" : ""}
                  </span>
                </button>
              ))}
            </nav>
            <div className="mb-2 flex w-full flex-wrap gap-2 sm:w-auto">
              <Select aria-label="Quoted by" value={quotedBy} onChange={(e) => setQuotedBy(e.target.value)} className="h-8 w-full text-[13px] sm:w-44">
                <option value="all">Quoted by: anyone</option>
                {people.map((n) => (
                  <option key={n} value={n}>
                    Quoted by {n}
                  </option>
                ))}
              </Select>
              <label className="flex h-8 w-full items-center gap-2 rounded-lg border border-crm-border bg-crm-surface px-2.5 focus-within:border-crm-accent sm:w-64">
                <Icon name="search" size={14} className="text-crm-ink-400" />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search name, phone, suburb…"
                  aria-label="Search jobs"
                  className="min-w-0 flex-1 bg-transparent text-[13px] text-crm-ink placeholder:text-crm-ink-400 focus:outline-none"
                />
              </label>
            </div>
          </div>

          {data === undefined ? (
            <div className="grid place-items-center py-20">
              <Spinner />
            </div>
          ) : jobs.length === 0 ? (
            <EmptyState icon="truck" title="No booked jobs yet" description="A lead appears here once sales marks its deposit as paid in Follow-ups." />
          ) : shown.length === 0 ? (
            q.trim() || quotedBy !== "all" ? (
              <EmptyState icon="search" title="No matching jobs" description="Try a different name, phone or suburb." />
            ) : (
              <EmptyState
                icon={view === "todo" ? "check" : "calendar"}
                title={view === "todo" ? "Everything is scheduled" : view === "completed" ? "No completed jobs yet" : "Nothing scheduled yet"}
                description={view === "todo" ? "Every booked job has a date, crew and truck." : "Open a job and press Schedule to assign a date, crew and truck."}
              />
            )
          ) : (
            <ul className="m-0 mt-1 list-none p-0">
              {shown.map((j) => (
                <JobRow key={j._id} job={j} now={now} active={j._id === selected} onOpen={() => open(j._id)} />
              ))}
            </ul>
          )}

          {data?.capped && <p className="m-0 mt-4 text-[12.5px] text-crm-ink-400">Showing the latest 1,000 booked jobs.</p>}
        </div>
      </div>

      {selected && <JobPanel key={selected} job={openJob} loading={data === undefined} now={now} onClose={() => open(null)} onSchedule={setScheduling} />}
      {scheduling && <ScheduleDialog job={scheduling} allJobs={jobs} onClose={() => setScheduling(null)} />}
    </div>
  );
}

/** One job on a hairline row, laid out like a lead row. */
function JobRow({ job: j, now, active, onOpen }: { job: Job; now: number; active: boolean; onOpen: () => void }) {
  return (
    <li className="border-b border-crm-border last:border-b-0">
      <button
        type="button"
        onClick={onOpen}
        aria-current={active || undefined}
        className={cx(
          "flex min-h-[52px] w-full cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-left transition-colors hover:bg-crm-hover",
          active && "bg-crm-fill hover:bg-crm-fill",
          focusRing,
        )}
      >
        <Face name={j.customerName || "?"} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-[14px] text-crm-ink">{j.customerName || "Unnamed customer"}</span>
            {j.leadReference !== null && <span className="font-mono text-[11.5px] text-crm-ink-400">#{j.leadReference}</span>}
          </span>
          <span className="block truncate text-[12.5px] text-crm-ink-400">
            {j.movingFrom || "—"} → {j.movingTo || "—"}
            {j.extraStops.length ? ` · +${j.extraStops.length} stop${j.extraStops.length === 1 ? "" : "s"}` : ""}
          </span>
        </span>
        <span className="hidden w-40 shrink-0 text-[12.5px] md:block">
          {j.schedule ? (
            <>
              <span className="block text-crm-ink">{moveDateLabel(j.schedule.date, false)}</span>
              <span className="block truncate text-crm-ink-400">
                {j.schedule.crew.length} crew · {j.schedule.trucks.join(", ")}
              </span>
            </>
          ) : (
            <>
              <span className="block text-crm-ink-600">{j.moveDate ? moveDateLabel(j.moveDate, false) : "No date"}</span>
              <span className="block text-crm-ink-400">Requested</span>
            </>
          )}
        </span>
        <span className="hidden w-44 shrink-0 lg:block">
          <span className="flex min-w-0 items-center gap-1.5" title={`Quoted by ${j.quotedBy}`}>
            <Face name={j.quotedBy} size="size-5" className="rounded-[5px] text-[9px]" />
            <span className="truncate text-[12.5px] text-crm-ink-600">{j.quotedBy}</span>
          </span>
        </span>
        <span className="w-10 shrink-0 text-right text-[12.5px] tabular-nums text-crm-ink-400" title="Booked">
          {ago(j.bookedAt, now)}
        </span>
        <span className="hidden w-[108px] shrink-0 text-right sm:block">
          {j.completedAt !== null ? (
            <Chip tone="green" dot>
              Completed
            </Chip>
          ) : j.schedule ? (
            <Chip tone="blue" dot>
              Scheduled
            </Chip>
          ) : (
            <Chip tone="amber" dot>
              To schedule
            </Chip>
          )}
        </span>
      </button>
    </li>
  );
}
