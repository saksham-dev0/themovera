"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { PageHeader } from "@/components/crm/CrmShell";
import { Icon } from "@/components/crm/icons";
import { useSession } from "@/components/crm/session";
import { BigStat, Btn, Chip, HeroStat, Loading, Notice, Panel, Stat, errorText, linkBtn, panelLink } from "@/components/crm/ui";
import { RESOURCE_KINDS, jobStatusMeta, slotMeta, type JobStatus } from "@/lib/crm/constants";
import { mapsHref, shortDate, smsHref, telHref } from "@/lib/crm/format";
import { useClock } from "@/lib/crm/useClock";
import { BarRow, List, Nothing, Row, greeting, iconLink, relDay, todayLabel, weekday } from "./shared";

type Data = FunctionReturnType<typeof api.crm.dashboard.operations>;
type JobCard = Data["today"][number];

/** The next status a dispatcher moves a job to, with its button label. */
const NEXT: Partial<Record<JobStatus, { to: JobStatus; label: string }>> = {
  assigned: { to: "confirmed", label: "Crew confirmed" },
  confirmed: { to: "in_progress", label: "Start job" },
  in_progress: { to: "completed", label: "Complete" },
};

/** Dispatch desk: today's run sheet, jobs needing crew, scheduling inbox, close-outs. */
export function OpsDashboard({ switcher }: { switcher?: ReactNode }) {
  const { token, me } = useSession();
  const { now, today } = useClock();
  const data = useQuery(api.crm.dashboard.operations, { token, today });
  const setStatus = useMutation(api.crm.operations.setJobStatus);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  if (!data) return <Loading />;

  async function move(jobId: Id<"jobs">, status: JobStatus) {
    setErr(null);
    setBusy(jobId);
    try {
      await setStatus({ token, jobId, status });
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  const free = data.crew.filter((c) => c.jobs === 0);
  const busyCrew = data.crew.filter((c) => c.jobs > 0);
  const maxLoad = Math.max(1, ...data.load.map((d) => d.jobs));
  const remaining = data.jobsToday - data.completedToday;

  const slotBox = (j: JobCard) => {
    const slot = slotMeta(j.timeSlot);
    return (
      <div className={`flex w-[78px] shrink-0 flex-col items-center rounded-lg border border-l-[3px] py-1.5 ${slot.card}`}>
        <span className={`text-[11px] font-medium ${slot.text}`}>{j.startTime ?? slot.label.split(" ")[0]}</span>
        <span className="text-xs font-semibold tabular-nums text-crm-ink">{slot.window}</span>
      </div>
    );
  };

  return (
    <>
      <PageHeader
        title={greeting(now, me.name)}
        sub={[
          todayLabel(now),
          data.jobsToday ? `${remaining} of ${data.jobsToday} job${data.jobsToday === 1 ? "" : "s"} still to finish` : "No jobs today",
          data.needsCrewCount ? `${data.needsCrewCount} need crew` : null,
        ]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <>
            {switcher}
            <Link href={`/crm/operations?date=${today}`} className={`${linkBtn} h-9`}>
              <Icon name="calendar" size={15} />
              Day board
            </Link>
            <Link
              href="/crm/operations"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-crm-accent px-3.5 text-sm font-medium text-crm-on-accent no-underline shadow-crm-xs transition-colors hover:bg-crm-accent-hover"
            >
              <Icon name="truck" size={15} />
              Schedule
            </Link>
          </>
        }
      />

      {err && <Notice>{err}</Notice>}

      <section aria-label="Today" className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <HeroStat
          label="Jobs today"
          value={data.jobsToday}
          sub={`${data.inProgress} in progress · ${data.completedToday} completed · ${data.trucksToday} truck${data.trucksToday === 1 ? "" : "s"} out`}
        />
        <BigStat label="Need crew · next 7 days" value={data.needsCrewCount} sub={data.needsCrewCount ? "Assign before confirming" : "Every job is crewed"} tone={data.needsCrewCount ? "warn" : "default"} />
        <BigStat label="Booked, not scheduled" value={data.readyCount} sub={data.readyCount ? "Waiting for a date and crew" : "Inbox clear"} tone={data.readyCount ? "warn" : "default"} />
      </section>

      <section aria-label="Key numbers" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Jobs this week" value={data.jobsWeek} sub="Next 7 days" />
        <Stat label="Crew on today" value={`${busyCrew.length}/${data.activeResources}`} sub={`${free.length} free`} />
        <Stat label="Labour today" value={`${data.hoursToday}h`} sub={`${data.crewToday} removalists`} />
        <Stat label="To close out" value={data.closeOutCount} sub={data.closeOutCount ? "Past jobs not completed" : "All closed"} tone={data.closeOutCount ? "warn" : "good"} />
      </section>

      <Panel title="Today's run sheet" sub="Move each job along as the day goes" actions={<Link href={`/crm/operations?date=${today}`} className={panelLink}>Day board →</Link>}>
        {data.today.length === 0 ? (
          <Nothing>No jobs scheduled today.</Nothing>
        ) : (
          <List>
            {data.today.map((j) => {
              const st = jobStatusMeta(j.status);
              const next = j.assignees.length ? NEXT[j.status] : undefined;
              return (
                <li key={j._id} className="flex flex-wrap items-center gap-3 border-t border-crm-fill py-3 first:border-t-0 first:pt-0">
                  {slotBox(j)}
                  <div className="flex min-w-[200px] flex-1 flex-col gap-0.5">
                    <span className="truncate text-sm font-semibold text-crm-ink">{j.customerName}</span>
                    <span className="truncate text-xs text-crm-ink-600">
                      <a href={mapsHref(j.pickupAddress)} target="_blank" rel="noreferrer" className="text-crm-ink-600 no-underline hover:text-crm-accent-deep">
                        {j.pickupAddress}
                      </a>
                      {j.dropoffAddress && <> → {j.dropoffAddress}</>}
                    </span>
                    <span className="truncate text-xs text-crm-ink-400">
                      {j.crewSize} crew · {j.trucks} × {j.truckSize ?? "truck"} · {j.estimatedHours}h ·{" "}
                      {j.assignees.length ? <span className="text-crm-ink-600">{j.assignees.join(", ")}</span> : <span className="font-medium text-crm-red-fg">no crew assigned</span>}
                    </span>
                    {j.opsNotes && <span className="truncate text-xs text-crm-amber-fg">Note: {j.opsNotes}</span>}
                  </div>
                  <div className="flex items-center gap-2">
                    <Chip className={j.assignees.length ? st.chip : "border-crm-red-bg bg-crm-red-bg text-crm-red-fg"}>{j.assignees.length ? st.label : "Unassigned"}</Chip>
                    <a href={telHref(j.customerPhone)} className={iconLink} aria-label="Call customer" title="Call customer">
                      <Icon name="phone" size={14} />
                    </a>
                    {next ? (
                      <Btn size="sm" disabled={busy === j._id} onClick={() => move(j._id, next.to)}>
                        {next.label}
                      </Btn>
                    ) : !j.assignees.length ? (
                      <Link href={`/crm/operations?date=${today}`} className={`${linkBtn} !h-8`}>
                        Assign crew
                      </Link>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </List>
        )}
      </Panel>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Panel title="Needs crew" sub="Next 7 days, soonest first" actions={<Link href="/crm/operations" className={panelLink}>Assign →</Link>}>
          {data.needsCrew.length === 0 ? (
            <Nothing>Every upcoming job has crew.</Nothing>
          ) : (
            <List>
              {data.needsCrew.map((j) => (
                <Row
                  key={j._id}
                  href={`/crm/operations?date=${j.date}`}
                  lead={slotBox(j)}
                  title={j.customerName}
                  sub={`${relDay(j.date, today)} · ${j.crewSize} crew · ${j.trucks} truck · ${j.pickupAddress}`}
                  trail={<Icon name="chevronRight" size={16} className="text-crm-ink-400" />}
                />
              ))}
            </List>
          )}
        </Panel>

        <Panel title="Ready to schedule" sub="Booked moves without a job yet" actions={<Link href="/crm/operations" className={panelLink}>Open inbox →</Link>}>
          {data.ready.length === 0 ? (
            <Nothing>No booked moves waiting.</Nothing>
          ) : (
            <List>
              {data.ready.map((l) => (
                <Row
                  key={l._id}
                  href="/crm/operations"
                  title={l.name}
                  sub={`Moving ${shortDate(l.moveDate)} · ${l.movingFrom}${l.movingTo ? ` → ${l.movingTo}` : ""}`}
                  trail={
                    <span className={`text-xs font-medium ${l.moveDate <= today ? "text-crm-red-fg" : "text-crm-ink-600"}`}>{relDay(l.moveDate, today)}</span>
                  }
                />
              ))}
            </List>
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel title="Week ahead" sub="Jobs per day">
          <div className="flex flex-col gap-0.5">
            {data.load.map((d) => (
              <BarRow
                key={d.date}
                label={`${weekday(d.date)} ${Number(d.date.slice(8))}${d.date === today ? " · today" : ""}`}
                value={d.jobs}
                max={maxLoad}
                bar={d.unassigned ? "bg-crm-amber" : "bg-crm-accent"}
                href={`/crm/operations?date=${d.date}`}
                labelWidth={110}
                right={d.unassigned ? <span className="text-crm-amber-fg">{d.jobs}</span> : d.jobs}
              />
            ))}
          </div>
        </Panel>

        <Panel title="Crew today" sub={`${busyCrew.length} out · ${free.length} free`} actions={<Link href="/crm/operations" className={panelLink}>Crew →</Link>}>
          {data.crew.length === 0 ? (
            <Nothing>No active crew or sub-contractors yet.</Nothing>
          ) : (
            <List>
              {data.crew.slice(0, 8).map((c) => {
                const kind = RESOURCE_KINDS.find((k) => k.id === c.kind);
                return (
                  <Row
                    key={c._id}
                    lead={
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-crm-fill text-crm-ink-600">
                        {kind && <Icon name={kind.icon} size={15} />}
                      </span>
                    }
                    title={c.name}
                    sub={kind?.label}
                    trail={
                      <>
                        <Chip className={c.jobs ? "border-crm-amber-bg bg-crm-amber-bg text-crm-amber-fg" : "border-crm-green-bg bg-crm-green-bg text-crm-green-fg"}>
                          {c.jobs ? `${c.jobs} job${c.jobs === 1 ? "" : "s"}` : "Free"}
                        </Chip>
                        <a href={smsHref(c.phone)} className={iconLink} aria-label={`Text ${c.name}`} title={`Text ${c.name}`}>
                          <Icon name="message" size={14} />
                        </a>
                      </>
                    }
                  />
                );
              })}
            </List>
          )}
        </Panel>

        <Panel title="Close out" sub="Past jobs to complete and invoice" actions={<Link href="/crm/operations?tab=billing" className={panelLink}>Job sheets →</Link>}>
          {data.closeOut.length === 0 && data.unconfirmed.length === 0 ? (
            <Nothing>Nothing to close out.</Nothing>
          ) : (
            <List>
              {data.closeOut.map((j) => (
                <Row
                  key={j._id}
                  title={j.customerName}
                  href={`/crm/operations/jobs/${j._id}`}
                  sub={<span className="text-crm-red-fg">{relDay(j.date, today)} · {jobStatusMeta(j.status).label} · open job sheet to invoice</span>}
                  trail={
                    <Btn size="sm" variant="secondary" disabled={busy === j._id} onClick={() => move(j._id, "completed")}>
                      <Icon name="check" size={13} />
                      Done
                    </Btn>
                  }
                />
              ))}
              {data.unconfirmed.map((j) => (
                <Row
                  key={j._id}
                  title={j.customerName}
                  sub={<span className="text-crm-amber-fg">{relDay(j.date, today)} · crew not confirmed</span>}
                  trail={
                    <Btn size="sm" variant="secondary" disabled={busy === j._id} onClick={() => move(j._id, "confirmed")}>
                      Confirm
                    </Btn>
                  }
                />
              ))}
            </List>
          )}
        </Panel>
      </div>
    </>
  );
}
