"use client";

import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Icon } from "@/components/crm/icons";
import { JobPanel } from "@/components/crm/jobs/JobPanel";
import { ScheduleDialog, type Job } from "@/components/crm/jobs/ScheduleDialog";
import { useSession } from "@/components/crm/session";
import { Btn, Dialog, EmptyState, Face, IconBtn, Page, Segmented, Spinner, cx, focusRing } from "@/components/crm/ui";
import { addDays, fromYmd, hourLabel, timeLabel, toYmd, weekStart, windowForHour, windowStart } from "@/lib/crm/calendar";
import { moveDateLabel } from "@/lib/crm/format";
import { melbourneHour, melbourneToday } from "@/lib/melbourne";
import { canSee, itemFor } from "@/lib/crm/roles";
import { useNow } from "@/lib/crm/useNow";

type View = "week" | "month";

const FIRST_HOUR = 5;
const LAST_HOUR = 22; // grid ends at 10pm
const HOUR_PX = 52;

/** Event colours, picked per job so neighbours differ (Notion Calendar style). Green is kept for completed jobs. */
const TONES = [
  "bg-crm-blue-bg text-crm-blue-fg border-crm-blue-fg",
  "bg-crm-violet-bg text-crm-violet-fg border-crm-violet-fg",
  "bg-crm-cyan-bg text-crm-cyan-fg border-crm-cyan-fg",
  "bg-crm-amber-bg text-crm-amber-fg border-crm-amber-fg",
] as const;
const COMPLETED_TONE = "bg-crm-green-bg text-crm-green-fg border-crm-green-fg";
function tone(j: Job) {
  if (j.completedAt !== null) return COMPLETED_TONE;
  let h = 0;
  for (const ch of j._id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TONES[h % TONES.length];
}

/** Start and end hours of a scheduled job on the grid. */
function span(j: Job) {
  const start = windowStart(j.schedule?.arrivalWindow ?? "");
  if (start === null) return null;
  const hours = Math.max(1, Math.min(14, j.billableHours || j.estHours || 2));
  return { start, end: Math.min(LAST_HOUR + 2, start + hours) };
}

/** "Richmond 3121" → "Richmond" for tight event blocks. */
const place = (s: string) => s.replace(/\s+\d{4}$/, "");

export default function SchedulePage() {
  const { me } = useSession();
  const item = itemFor("schedule");
  if (item && !canSee(item, me.role)) {
    return (
      <Page>
        <EmptyState icon="shield" title="You don't have access to this page" description="Schedule isn't part of your workspace. Ask an admin if you need it." />
      </Page>
    );
  }
  return <Schedule />;
}

function Schedule() {
  const { token } = useSession();
  const now = useNow();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const data = useQuery(api.crm.jobs.list, { token });
  const jobs = useMemo(() => data?.jobs ?? [], [data]);

  // View, date and open job live in the URL so a reload keeps them.
  const view: View = params.get("view") === "month" ? "month" : "week";
  const today = melbourneToday(now);
  const anchor = fromYmd(params.get("date") ?? "") ?? fromYmd(today)!;
  const selected = params.get("job");
  const go = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) next.delete(k);
      else next.set(k, v);
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const [picking, setPicking] = useState<{ date?: string; window?: string } | null>(null);
  const [scheduling, setScheduling] = useState<{ job: Job; date?: string; window?: string } | null>(null);

  const scheduled = jobs.filter((j) => j.schedule);
  const byDay = useMemo(() => {
    const m = new Map<string, Job[]>();
    for (const j of jobs) if (j.schedule) m.set(j.schedule.date, [...(m.get(j.schedule.date) ?? []), j]);
    for (const list of m.values()) list.sort((a, b) => (windowStart(a.schedule!.arrivalWindow) ?? -1) - (windowStart(b.schedule!.arrivalWindow) ?? -1));
    return m;
  }, [jobs]);
  const toSchedule = jobs.filter((j) => !j.schedule);

  const step = (dir: -1 | 1) => {
    const d = view === "week" ? addDays(anchor, 7 * dir) : new Date(anchor.getFullYear(), anchor.getMonth() + dir, 1);
    go({ date: toYmd(d) });
  };
  const title = anchor.toLocaleDateString("en-AU", { month: "long", year: "numeric" });
  const openJob = jobs.find((j) => j._id === selected) ?? null;

  return (
    <div className="relative flex h-full min-h-0">
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Toolbar */}
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-crm-border px-4 py-3 sm:px-6">
          <Btn variant="outline" onClick={() => go({ date: null })}>
            Today
          </Btn>
          <div className="flex">
            <IconBtn icon="chevronLeft" label={view === "week" ? "Previous week" : "Previous month"} onClick={() => step(-1)} />
            <IconBtn icon="chevronRight" label={view === "week" ? "Next week" : "Next month"} onClick={() => step(1)} />
          </div>
          <h1 className="m-0 text-[18px] font-semibold tracking-tight text-crm-ink">{title}</h1>
          {data && (
            <span className="text-[12.5px] text-crm-ink-400">
              {scheduled.length} scheduled{toSchedule.length ? ` · ${toSchedule.length} to schedule` : ""}
            </span>
          )}
          <div className="ms-auto flex items-center gap-2">
            <Segmented
              label="Calendar view"
              value={view}
              onChange={(v) => go({ view: v === "week" ? null : v })}
              items={[
                { id: "week", label: "Week" },
                { id: "month", label: "Month" },
              ]}
            />
            <Btn icon="plus" onClick={() => setPicking({})}>
              Schedule a job
            </Btn>
          </div>
        </div>

        {data === undefined ? (
          <div className="grid flex-1 place-items-center">
            <Spinner />
          </div>
        ) : view === "week" ? (
          <WeekView
            start={weekStart(anchor)}
            today={today}
            now={now}
            byDay={byDay}
            selected={selected}
            onOpen={(j) => go({ job: j._id })}
            onSlot={(date, hour) => setPicking({ date, window: windowForHour(hour) })}
          />
        ) : (
          <MonthView
            anchor={anchor}
            today={today}
            byDay={byDay}
            selected={selected}
            onOpen={(j) => go({ job: j._id })}
            onDay={(date) => setPicking({ date })}
            onMore={(date) => go({ view: null, date })}
          />
        )}
      </div>

      {selected && (
        <JobPanel
          key={selected}
          job={openJob}
          loading={data === undefined}
          now={now}
          onClose={() => go({ job: null })}
          onSchedule={(j) => setScheduling({ job: j })}
        />
      )}

      {picking && (
        <PickJobDialog
          jobs={toSchedule}
          date={picking.date}
          window={picking.window}
          onClose={() => setPicking(null)}
          onPick={(j) => {
            setScheduling({ job: j, date: picking.date, window: picking.window });
            setPicking(null);
          }}
        />
      )}
      {scheduling && (
        <ScheduleDialog job={scheduling.job} allJobs={jobs} initialDate={scheduling.date} initialWindow={scheduling.window} onClose={() => setScheduling(null)} />
      )}
    </div>
  );
}

/* ───────────── Week ───────────── */

function WeekView({
  start,
  today,
  now,
  byDay,
  selected,
  onOpen,
  onSlot,
}: {
  start: Date;
  today: string;
  now: number;
  byDay: Map<string, Job[]>;
  selected: string | null;
  onOpen: (j: Job) => void;
  onSlot: (date: string, hour: number) => void;
}) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const hours = Array.from({ length: LAST_HOUR - FIRST_HOUR }, (_, i) => FIRST_HOUR + i);
  const scroller = useRef<HTMLDivElement>(null);

  // Open scrolled to the working day (7am), like Notion Calendar.
  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = (7 - FIRST_HOUR) * HOUR_PX - 8;
  }, []);

  const untimed = days.map((d) => (byDay.get(toYmd(d)) ?? []).filter((j) => span(j) === null));
  const hasUntimed = untimed.some((l) => l.length);
  const nowDate = new Date(now);
  const nowHour = nowDate.getHours() + nowDate.getMinutes() / 60;

  /** Past days, and hours already gone today, can't be scheduled. */
  const isPastSlot = (date: string, hour: number) => date < today || (date === today && hour + 1 <= melbourneHour(now));

  function slotClick(e: MouseEvent<HTMLDivElement>, date: string) {
    if (e.target !== e.currentTarget) return;
    const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
    const hour = FIRST_HOUR + Math.floor(y / HOUR_PX);
    if (isPastSlot(date, hour)) return;
    onSlot(date, hour);
  }

  return (
    <div ref={scroller} className="min-h-0 flex-1 overflow-auto">
      <div className="min-w-[760px]">
        {/* Day header */}
        <div className="sticky top-0 z-10 grid grid-cols-[3.5rem_repeat(7,minmax(0,1fr))] border-b border-crm-border bg-crm-surface">
          <div />
          {days.map((d, i) => {
            const ymd = toYmd(d);
            const isToday = ymd === today;
            return (
              <div key={ymd} className="border-l border-crm-border px-2 pt-2 pb-1.5">
                <div className={cx("text-[11.5px] font-medium uppercase", isToday ? "text-crm-red-fg" : "text-crm-ink-400")}>{d.toLocaleDateString("en-AU", { weekday: "short" })}</div>
                <div className={cx("mt-0.5 grid size-7 place-items-center rounded-full text-[17px] tabular-nums", isToday ? "bg-crm-red-fg font-semibold text-white" : "text-crm-ink")}>{d.getDate()}</div>
                {hasUntimed && (
                  <div className="mt-1.5 flex min-h-6 flex-col gap-1">
                    {untimed[i].map((j) => (
                      <EventChip key={j._id} j={j} active={j._id === selected} onOpen={onOpen} />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Hour grid */}
        <div className="grid grid-cols-[3.5rem_repeat(7,minmax(0,1fr))]">
          <div className="relative">
            {hours.map((h) => (
              <div key={h} style={{ height: HOUR_PX }} className="relative">
                {h > FIRST_HOUR && <span className="absolute -top-2 right-2 text-[10.5px] tabular-nums text-crm-ink-400">{hourLabel(h)}</span>}
              </div>
            ))}
          </div>
          {days.map((d) => {
            const ymd = toYmd(d);
            const list = (byDay.get(ymd) ?? []).filter((j) => span(j) !== null);
            const lanes = layout(list);
            const past = ymd < today;
            return (
              <div
                key={ymd}
                onClick={(e) => slotClick(e, ymd)}
                className={cx("relative border-l border-crm-border", past ? "cursor-not-allowed bg-crm-hover/60" : "cursor-pointer")}
                style={{
                  height: hours.length * HOUR_PX,
                  backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${HOUR_PX - 1}px, var(--color-crm-border) ${HOUR_PX - 1}px, var(--color-crm-border) ${HOUR_PX}px)`,
                }}
                aria-label={`${d.toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long" })}${past ? " (past)" : ": click an empty slot to schedule a job"}`}
              >
                {/* Shade the hours already gone today. */}
                {ymd === today && (
                  <div
                    className="pointer-events-none absolute inset-x-0 top-0 bg-crm-hover/60"
                    style={{ height: Math.max(0, Math.min(hours.length, Math.ceil(melbourneHour(now)) - FIRST_HOUR)) * HOUR_PX }}
                  />
                )}
                {list.map((j) => {
                  const sp = span(j)!;
                  const { lane, of } = lanes.get(j._id)!;
                  return (
                    <button
                      key={j._id}
                      type="button"
                      onClick={() => onOpen(j)}
                      style={{
                        top: (sp.start - FIRST_HOUR) * HOUR_PX + 1,
                        height: Math.max(22, (sp.end - sp.start) * HOUR_PX - 3),
                        left: `calc(${(lane / of) * 100}% + 2px)`,
                        width: `calc(${100 / of}% - 5px)`,
                      }}
                      className={cx(
                        "absolute cursor-pointer overflow-hidden rounded-md border-l-[3px] px-1.5 py-1 text-left text-[11.5px] leading-[1.3] hover:brightness-[0.97]",
                        tone(j),
                        j._id === selected && "ring-2 ring-crm-ink",
                        past && "opacity-60",
                        focusRing,
                      )}
                    >
                      <span className="block truncate font-semibold">{j.customerName || "Job"}</span>
                      <span className="block truncate opacity-80">
                        {timeLabel(sp.start)} – {timeLabel(sp.end)}
                      </span>
                      {sp.end - sp.start >= 1.5 && (
                        <span className="block truncate opacity-80">
                          {place(j.movingFrom) || "—"} → {place(j.movingTo) || "—"}
                        </span>
                      )}
                      {sp.end - sp.start >= 2 && (
                        <span className="block truncate opacity-80">
                          {j.schedule!.crew.length} crew · {j.schedule!.trucks.join(", ")}
                        </span>
                      )}
                    </button>
                  );
                })}
                {ymd === today && nowHour >= FIRST_HOUR && nowHour <= LAST_HOUR && (
                  <div className="pointer-events-none absolute right-0 left-0 z-[1]" style={{ top: (nowHour - FIRST_HOUR) * HOUR_PX }}>
                    <div className="absolute -top-[4px] -left-[4px] size-2 rounded-full bg-crm-red-fg" />
                    <div className="h-[2px] bg-crm-red-fg" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** Side-by-side lanes for overlapping jobs within one day. */
function layout(list: Job[]) {
  const out = new Map<string, { lane: number; of: number }>();
  const items = list.map((j) => ({ j, ...span(j)! })).sort((a, b) => a.start - b.start || b.end - a.end);
  let cluster: typeof items = [];
  let clusterEnd = -1;
  const flush = () => {
    const laneEnds: number[] = [];
    const assigned = cluster.map((it) => {
      let lane = laneEnds.findIndex((e) => e <= it.start);
      if (lane === -1) lane = laneEnds.push(it.end) - 1;
      else laneEnds[lane] = it.end;
      return { id: it.j._id, lane };
    });
    for (const a of assigned) out.set(a.id, { lane: a.lane, of: laneEnds.length });
    cluster = [];
  };
  for (const it of items) {
    if (cluster.length && it.start >= clusterEnd) flush();
    cluster.push(it);
    clusterEnd = Math.max(clusterEnd, it.end);
  }
  if (cluster.length) flush();
  return out;
}

function EventChip({ j, active, onOpen }: { j: Job; active: boolean; onOpen: (j: Job) => void }) {
  const sp = span(j);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onOpen(j);
      }}
      className={cx(
        "flex w-full cursor-pointer items-center gap-1 overflow-hidden rounded-[5px] border-l-[3px] px-1.5 text-left text-[11.5px] leading-5 hover:brightness-[0.97]",
        tone(j),
        active && "ring-2 ring-crm-ink",
        focusRing,
      )}
    >
      {sp && <span className="shrink-0 tabular-nums opacity-80">{timeLabel(sp.start)}</span>}
      <span className="truncate font-medium">{j.customerName || "Job"}</span>
    </button>
  );
}

/* ───────────── Month ───────────── */

function MonthView({
  anchor,
  today,
  byDay,
  selected,
  onOpen,
  onDay,
  onMore,
}: {
  anchor: Date;
  today: string;
  byDay: Map<string, Job[]>;
  selected: string | null;
  onOpen: (j: Job) => void;
  onDay: (date: string) => void;
  onMore: (date: string) => void;
}) {
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const start = weekStart(first);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const MAX = 3;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-auto">
      <div className="grid shrink-0 grid-cols-7 border-b border-crm-border">
        {cells.slice(0, 7).map((d) => (
          <div key={d.getDay()} className="px-2 py-2 text-right text-[11.5px] font-medium text-crm-ink-400 uppercase">
            {d.toLocaleDateString("en-AU", { weekday: "short" })}
          </div>
        ))}
      </div>
      <div className="grid min-h-[600px] flex-1 grid-cols-7 grid-rows-6">
        {cells.map((d, i) => {
          const ymd = toYmd(d);
          const inMonth = d.getMonth() === anchor.getMonth();
          const list = byDay.get(ymd) ?? [];
          return (
            <div
              key={ymd}
              onClick={() => ymd >= today && onDay(ymd)}
              aria-disabled={ymd < today || undefined}
              className={cx(
                "flex min-h-0 flex-col gap-0.5 border-b border-crm-border p-1",
                i % 7 !== 0 && "border-l",
                ymd < today ? "cursor-not-allowed bg-crm-hover/60" : "cursor-pointer",
                !inMonth && ymd >= today && "bg-crm-hover/30",
              )}
            >
              <div className="flex justify-end">
                <span
                  className={cx(
                    "grid h-6 min-w-6 place-items-center rounded-full px-1 text-[12.5px] tabular-nums",
                    ymd === today ? "bg-crm-red-fg font-semibold text-white" : inMonth && ymd > today ? "text-crm-ink" : "text-crm-ink-400",
                  )}
                >
                  {d.getDate() === 1 ? d.toLocaleDateString("en-AU", { day: "numeric", month: "short" }) : d.getDate()}
                </span>
              </div>
              {list.slice(0, MAX).map((j) => (
                <EventChip key={j._id} j={j} active={j._id === selected} onOpen={onOpen} />
              ))}
              {list.length > MAX && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onMore(ymd);
                  }}
                  className={cx("cursor-pointer rounded px-1.5 text-left text-[11.5px] text-crm-ink-400 hover:text-crm-ink", focusRing)}
                >
                  {list.length - MAX} more
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ───────────── Pick a job ───────────── */

function PickJobDialog({ jobs, date, window: win, onClose, onPick }: { jobs: Job[]; date?: string; window?: string; onClose: () => void; onPick: (j: Job) => void }) {
  const [q, setQ] = useState("");
  const shown = jobs.filter((j) => {
    const hay = [j.customerName, j.phone, j.movingFrom, j.movingTo, String(j.quoteNumber), String(j.leadReference ?? "")].join(" ").toLowerCase();
    return q
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .every((w) => hay.includes(w));
  });
  const when = date ? `${moveDateLabel(date)}${win ? `, ${win}` : ""}` : null;

  return (
    <Dialog title="Schedule a job" description={when ? `Pick a booked job for ${when}.` : "Pick a booked job that still needs a date, crew and truck."} onClose={onClose} width="max-w-[560px]">
      {jobs.length === 0 ? (
        <EmptyState icon="check" title="Nothing to schedule" description="Every booked job is already scheduled. New jobs appear once sales marks a deposit paid." />
      ) : (
        <div className="flex flex-col gap-3">
          <label className="flex h-9 items-center gap-2 rounded-lg border border-crm-border bg-crm-surface px-2.5 focus-within:border-crm-accent">
            <Icon name="search" size={14} className="text-crm-ink-400" />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search name, phone, suburb…"
              aria-label="Search jobs to schedule"
              className="min-w-0 flex-1 bg-transparent text-[13px] text-crm-ink placeholder:text-crm-ink-400 focus:outline-none"
            />
          </label>
          {shown.length === 0 ? (
            <p className="m-0 py-6 text-center text-[13px] text-crm-ink-400">No matching jobs.</p>
          ) : (
            <ul className="m-0 list-none p-0">
              {shown.map((j) => (
                <li key={j._id} className="border-b border-crm-border last:border-b-0">
                  <button type="button" onClick={() => onPick(j)} className={cx("flex min-h-[52px] w-full cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-crm-hover", focusRing)}>
                    <Face name={j.customerName || "?"} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] text-crm-ink">{j.customerName || "Unnamed customer"}</span>
                      <span className="block truncate text-[12.5px] text-crm-ink-400">
                        {j.movingFrom || "—"} → {j.movingTo || "—"}
                      </span>
                    </span>
                    <span className="shrink-0 text-right text-[12.5px] text-crm-ink-600">
                      {j.moveDate ? moveDateLabel(j.moveDate, false) : "No date"}
                      <span className="block text-crm-ink-400">{j.arrivalWindow || "Requested"}</span>
                    </span>
                    <Icon name="chevronRight" size={14} className="shrink-0 text-crm-ink-400" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Dialog>
  );
}
