"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { PageHeader } from "@/components/crm/CrmShell";
import { Icon } from "@/components/crm/icons";
import { useSession } from "@/components/crm/session";
import { BigStat, Chip, HeroStat, Loading, Panel, Stat, linkBtn, panelLink } from "@/components/crm/ui";
import { LEAD_STATUSES, jobStatusMeta, leadStatusMeta, slotMeta } from "@/lib/crm/constants";
import { addDays, money, timeAgo } from "@/lib/crm/format";
import { useClock } from "@/lib/crm/useClock";
import { BarRow, List, Nothing, Row, greeting, mins, todayLabel } from "./shared";

/** Business overview for admins: revenue, pipeline, team performance, ops health. */
export function AdminDashboard({ switcher }: { switcher?: ReactNode }) {
  const { token, me } = useSession();
  const { now, today } = useClock();
  const data = useQuery(api.crm.dashboard.overview, { token, today, weekEnd: addDays(today, 6), now });

  if (!data) return <Loading />;
  const pipelineMax = Math.max(1, ...LEAD_STATUSES.map((s) => data.statusCounts[s.id] ?? 0));
  const pipelineTotal = Object.values(data.statusCounts).reduce((a, b) => a + b, 0);
  const sources = Object.entries(data.sourceCounts).sort((a, b) => b[1] - a[1]);
  const maxSource = Math.max(1, ...sources.map(([, n]) => n));
  const maxLost = Math.max(1, ...data.lostReasons.map(([, n]) => n));
  const delta = data.revenueLastMonth ? Math.round(((data.revenueMonth - data.revenueLastMonth) / data.revenueLastMonth) * 100) : null;

  const attention = [
    data.overdueFollowUps ? `${data.overdueFollowUps} overdue follow-up${data.overdueFollowUps === 1 ? "" : "s"}` : null,
    data.unassignedJobs ? `${data.unassignedJobs} job${data.unassignedJobs === 1 ? "" : "s"} need crew` : null,
    data.readyToSchedule ? `${data.readyToSchedule} booked move${data.readyToSchedule === 1 ? "" : "s"} to schedule` : null,
  ].filter(Boolean);

  return (
    <>
      <PageHeader
        title={greeting(now, me.name)}
        sub={[todayLabel(now), ...(attention.length ? attention : ["Nothing needs attention"])].join(" · ")}
        actions={
          <>
            {switcher}
            <Link href="/crm/team" className={`${linkBtn} h-9`}>
              <Icon name="shield" size={15} />
              Team
            </Link>
          </>
        }
      />

      <section aria-label="Revenue" className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <HeroStat
          label="Booked this month"
          value={money(data.revenueMonth)}
          sub={`${data.bookedMonth} move${data.bookedMonth === 1 ? "" : "s"} · ${
            delta === null ? `${money(data.revenueLastMonth)} last month` : `${delta >= 0 ? "+" : ""}${delta}% vs last month`
          }`}
        />
        <BigStat label="Open pipeline" value={money(data.pipelineValue)} sub={`${data.unownedOpen} open lead${data.unownedOpen === 1 ? "" : "s"} with no owner`} tone={data.unownedOpen ? "warn" : "default"} />
        <BigStat label="Quotes awaiting reply" value={money(data.openQuotesValue)} sub={`${data.openQuotes} quote${data.openQuotes === 1 ? "" : "s"} sent`} tone={data.openQuotes ? "warn" : "default"} />
      </section>

      <section aria-label="Key numbers" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="New leads today" value={data.newToday} sub={`${data.new7} this week · ${data.new30} in 30 days`} />
        <Stat label="Not contacted" value={data.uncontacted} sub={data.uncontacted ? "Still in New" : "All contacted"} tone={data.uncontacted ? "warn" : "good"} />
        <Stat label="Win rate · 30 days" value={data.conversionRate === null ? "—" : `${data.conversionRate}%`} sub={`${data.booked30} booked · ${money(data.bookedValue30)}`} />
        <Stat label="Avg first response" value={mins(data.avgResponseMins)} sub="Lead → first contact" />
        <Stat label="Jobs this week" value={data.jobsWeek} sub={`${data.jobsToday} today`} />
        <Stat label="Need crew" value={data.unassignedJobs} sub={data.unassignedJobs ? "Next 7 days" : "All crewed"} tone={data.unassignedJobs ? "warn" : "good"} />
        <Stat label="Ready to schedule" value={data.readyToSchedule} sub="Booked, no job yet" tone={data.readyToSchedule ? "warn" : "good"} />
        <Stat label="Overdue follow-ups" value={data.overdueFollowUps} sub={data.overdueFollowUps ? "Across the team" : "On track"} tone={data.overdueFollowUps ? "warn" : "good"} />
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Panel
          title="Sales pipeline"
          sub={`${pipelineTotal} lead${pipelineTotal === 1 ? "" : "s"}`}
          actions={
            <Link href="/crm/sales" className={panelLink}>
              Open sales →
            </Link>
          }
        >
          <div className="flex flex-col gap-0.5">
            {LEAD_STATUSES.map((s) => (
              <BarRow key={s.id} label={s.label} dot={s.dot} bar={s.dot} value={data.statusCounts[s.id] ?? 0} max={pipelineMax} href={`/crm/sales?status=${s.id}`} />
            ))}
          </div>
        </Panel>

        <Panel
          title="Team performance"
          sub="Leads received in the last 30 days, by owner"
          actions={
            <Link href="/crm/team" className={panelLink}>
              Manage →
            </Link>
          }
        >
          {data.team.length === 0 ? (
            <Nothing>No leads in the last 30 days.</Nothing>
          ) : (
            <div className="-mx-5 overflow-x-auto">
              <table className="w-full min-w-[440px] border-collapse text-[13px]">
                <thead className="text-left text-xs text-crm-ink-600">
                  <tr className="border-b border-crm-fill">
                    {["Owner", "Leads", "Booked", "Win rate", "Value"].map((h, i) => (
                      <th key={h} className={`px-5 pb-2 font-medium ${i ? "text-right" : ""}`}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.team.map((r) => (
                    <tr key={r.id} className="border-t border-crm-fill first:border-t-0">
                      <td className={`px-5 py-2 ${r.id === "none" ? "text-crm-amber-fg" : "font-medium text-crm-ink"}`}>{r.name}</td>
                      <td className="px-5 py-2 text-right tabular-nums text-crm-ink">{r.leads}</td>
                      <td className="px-5 py-2 text-right tabular-nums text-crm-ink">{r.booked}</td>
                      <td className="px-5 py-2 text-right tabular-nums text-crm-ink-600">{r.winRate === null ? "—" : `${r.winRate}%`}</td>
                      <td className="px-5 py-2 text-right font-semibold tabular-nums text-crm-ink">{money(r.value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel
          title="Today's jobs"
          sub={`${data.jobsToday} scheduled`}
          className="xl:col-span-2"
          actions={
            <Link href="/crm/operations" className={panelLink}>
              Schedule →
            </Link>
          }
        >
          {data.todayJobs.length === 0 ? (
            <Nothing>No jobs today.</Nothing>
          ) : (
            <List>
              {data.todayJobs.map((j) => {
                const slot = slotMeta(j.timeSlot);
                const st = jobStatusMeta(j.status);
                return (
                  <Row
                    key={j._id}
                    lead={
                      <div className="flex w-[74px] shrink-0 flex-col items-center rounded-lg bg-crm-fill py-1.5">
                        <span className="text-[11px] font-medium text-crm-ink-600">{slot.label.split(" ")[0]}</span>
                        <span className="text-[13px] font-semibold tabular-nums text-crm-ink">{slot.window}</span>
                      </div>
                    }
                    title={j.customerName}
                    sub={`${j.pickupAddress} · ${j.assignees ? `${j.assignees} assigned` : "no crew yet"}`}
                    trail={<Chip className={j.assignees ? st.chip : "border-crm-red-bg bg-crm-red-bg text-crm-red-fg"}>{j.assignees ? st.label : "Unassigned"}</Chip>}
                  />
                );
              })}
            </List>
          )}
        </Panel>

        <Panel title="Why deals were lost" sub="Last 30 days">
          {data.lostReasons.length === 0 ? (
            <Nothing>No lost leads in the last 30 days.</Nothing>
          ) : (
            <div className="flex flex-col gap-0.5">
              {data.lostReasons.map(([r, n]) => (
                <BarRow key={r} label={r} value={n} max={maxLost} bar="bg-crm-red" labelWidth={140} />
              ))}
            </div>
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel title="Lead sources" sub="Last 30 days">
          {sources.length === 0 ? (
            <Nothing>No leads in the last 30 days.</Nothing>
          ) : (
            <div className="flex flex-col gap-0.5">
              {sources.map(([src, n]) => (
                <BarRow key={src} label={<span className="capitalize">{src.replace(/-/g, " ")}</span>} value={n} max={maxSource} labelWidth={120} />
              ))}
            </div>
          )}
        </Panel>

        <Panel
          title="Latest leads"
          className="xl:col-span-2"
          actions={
            <Link href="/crm/sales?view=table" className={panelLink}>
              All leads →
            </Link>
          }
        >
          {data.recentLeads.length === 0 ? (
            <Nothing>No leads yet.</Nothing>
          ) : (
            <List>
              {data.recentLeads.map((l) => {
                const s = leadStatusMeta(l.status);
                return (
                  <Row
                    key={l._id}
                    href={`/crm/sales?lead=${l._id}`}
                    title={l.name}
                    sub={l.movingFrom || "—"}
                    trail={
                      <>
                        <Chip className={s.chip}>{s.label}</Chip>
                        <span className="w-16 text-right text-xs text-crm-ink-400">{timeAgo(l._creationTime, now)}</span>
                      </>
                    }
                  />
                );
              })}
            </List>
          )}
        </Panel>
      </div>
    </>
  );
}
