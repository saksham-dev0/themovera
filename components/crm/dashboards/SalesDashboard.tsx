"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { PageHeader } from "@/components/crm/CrmShell";
import { Icon } from "@/components/crm/icons";
import { useSession } from "@/components/crm/session";
import { BigStat, Btn, Chip, HeroStat, Loading, Notice, Panel, Stat, errorText, panelLink } from "@/components/crm/ui";
import { LEAD_STATUSES, jobStatusMeta, leadStatusMeta, slotMeta } from "@/lib/crm/constants";
import { money, shortDate, smsHref, telHref, timeAgo } from "@/lib/crm/format";
import { useClock } from "@/lib/crm/useClock";
import { BarRow, List, Nothing, Row, greeting, iconLink, mins, relDay, todayLabel, weekday } from "./shared";

/** A salesperson's day: who to call, what to claim, which quotes to chase. */
export function SalesDashboard({ switcher }: { switcher?: ReactNode }) {
  const { token, me } = useSession();
  const { now, today } = useClock();
  const data = useQuery(api.crm.dashboard.sales, { token, today, now });
  const update = useMutation(api.crm.leads.update);
  const [err, setErr] = useState<string | null>(null);
  const [claiming, setClaiming] = useState<string | null>(null);

  if (!data) return <Loading />;
  const mine = data.scope === "mine";
  const pipelineMax = Math.max(1, ...LEAD_STATUSES.map((s) => data.statusCounts[s.id] ?? 0));
  const todo = data.dueToday + data.overdue;

  async function claim(leadId: Id<"quoteRequests">) {
    setErr(null);
    setClaiming(leadId);
    try {
      await update({ token, leadId, patch: { ownerId: me._id } });
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setClaiming(null);
    }
  }

  const contact = (phone: string) => (
    <>
      <a href={telHref(phone)} className={iconLink} aria-label="Call" title={`Call ${phone}`}>
        <Icon name="phone" size={14} />
      </a>
      <a href={smsHref(phone)} className={iconLink} aria-label="Text" title="Send SMS">
        <Icon name="message" size={14} />
      </a>
    </>
  );

  return (
    <>
      <PageHeader
        title={greeting(now, me.name)}
        sub={[
          todayLabel(now),
          todo ? `${todo} follow-up${todo === 1 ? "" : "s"} to make` : "No follow-ups due",
          data.newLeads ? `${data.newLeads} new lead${data.newLeads === 1 ? "" : "s"} waiting` : null,
        ]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <>
            {switcher}
            <Link
              href="/crm/sales"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-crm-accent px-3.5 text-sm font-medium text-crm-on-accent no-underline shadow-crm-xs transition-colors hover:bg-crm-accent-hover"
            >
              <Icon name="users" size={15} />
              {mine ? "My leads" : "All leads"}
            </Link>
          </>
        }
      />

      {err && <Notice>{err}</Notice>}

      <section aria-label="This month" className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <HeroStat label={mine ? "My bookings this month" : "Bookings this month"} value={money(data.bookedMonthValue)} sub={`${data.bookedMonth} move${data.bookedMonth === 1 ? "" : "s"} booked`} />
        <BigStat label={mine ? "My open pipeline" : "Open pipeline"} value={money(data.pipelineValue)} sub={`${data.open} open lead${data.open === 1 ? "" : "s"}`} />
        <BigStat label="Quotes awaiting reply" value={money(data.quotesOutValue)} sub={`${data.quotesOut} to chase`} tone={data.quotesOut ? "warn" : "default"} />
      </section>

      <section aria-label="Key numbers" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Follow-ups due today" value={data.dueToday} sub={data.overdue ? `${data.overdue} overdue` : "None overdue"} tone={data.overdue ? "warn" : "good"} />
        <Stat label="New leads to contact" value={data.newLeads} sub={mine ? "Unclaimed or yours" : "Still in New"} tone={data.newLeads ? "warn" : "good"} />
        <Stat label="Win rate · 30 days" value={data.winRate === null ? "—" : `${data.winRate}%`} sub="Booked ÷ closed" />
        <Stat label="Avg first response" value={mins(data.avgResponseMins)} sub="Aim for under 15m" tone={data.avgResponseMins !== null && data.avgResponseMins > 15 ? "warn" : "default"} />
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Panel title="Follow-ups" sub="Due today or overdue" actions={<Link href="/crm/sales" className={panelLink}>Pipeline →</Link>}>
          {data.followUps.length === 0 ? (
            <Nothing>You&apos;re all caught up.</Nothing>
          ) : (
            <List>
              {data.followUps.map((l) => {
                const s = leadStatusMeta(l.status);
                const late = l.nextFollowUp! < today;
                return (
                  <Row
                    key={l._id}
                    href={`/crm/sales?lead=${l._id}`}
                    title={l.name}
                    sub={
                      <>
                        <span className={late ? "font-medium text-crm-red-fg" : "font-medium text-crm-amber-fg"}>{relDay(l.nextFollowUp!, today)}</span>
                        {" · "}
                        {s.label} · moving {shortDate(l.moveDate)}
                      </>
                    }
                    trail={contact(l.phone)}
                  />
                );
              })}
            </List>
          )}
        </Panel>

        <Panel title="New leads" sub="Call within 15 minutes — speed wins the job">
          {data.fresh.length === 0 ? (
            <Nothing>No new leads waiting.</Nothing>
          ) : (
            <List>
              {data.fresh.map((l) => {
                const age = now - l._creationTime;
                return (
                  <Row
                    key={l._id}
                    href={`/crm/sales?lead=${l._id}`}
                    title={
                      <>
                        {l.name}
                        {l.reference && <span className="ml-1.5 text-xs font-normal text-crm-ink-400">#{l.reference}</span>}
                      </>
                    }
                    sub={
                      <>
                        <span className={age > 15 * 60_000 ? "font-medium text-crm-red-fg" : "text-crm-green-fg"}>{timeAgo(l._creationTime, now)}</span>
                        {" · "}
                        {l.movingFrom || "—"} · {shortDate(l.moveDate)}
                      </>
                    }
                    trail={
                      <>
                        {!l.ownerId && (
                          <Btn
                            size="sm"
                            variant="secondary"
                            disabled={claiming === l._id}
                            onClick={() => void claim(l._id)}
                          >
                            Claim
                          </Btn>
                        )}
                        {contact(l.phone)}
                      </>
                    }
                  />
                );
              })}
            </List>
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Panel title="Quotes to chase" sub="Sent and waiting on the customer, oldest first" actions={<Link href="/crm/actions" className={panelLink}>All quotes →</Link>}>
          {data.chase.length === 0 ? (
            <Nothing>No quotes waiting on a reply.</Nothing>
          ) : (
            <List>
              {data.chase.map((q) => {
                const days = Math.floor((now - q.sentAt) / 86_400_000);
                return (
                  <Row
                    key={q._id}
                    href={`/crm/actions/${q._id}`}
                    title={
                      <>
                        <span className="tabular-nums text-crm-ink-600">Q-{q.number}</span> · {q.customerName}
                      </>
                    }
                    sub={
                      <>
                        <span className={days >= 3 ? "font-medium text-crm-amber-fg" : ""}>Sent {days ? `${days} day${days === 1 ? "" : "s"} ago` : "today"}</span>
                        {" · "}moving {shortDate(q.moveDate)}
                      </>
                    }
                    trail={
                      <>
                        <span className="text-[13px] font-semibold tabular-nums text-crm-ink">{money(q.total)}</span>
                        {q.phone && contact(q.phone)}
                      </>
                    }
                  />
                );
              })}
            </List>
          )}
        </Panel>

        <Panel title={mine ? "My pipeline" : "Pipeline"} sub={`${data.open} open`}>
          <div className="flex flex-col gap-0.5">
            {LEAD_STATUSES.map((s) => (
              <BarRow key={s.id} label={s.label} dot={s.dot} bar={s.dot} value={data.statusCounts[s.id] ?? 0} max={pipelineMax} href={`/crm/sales?status=${s.id}`} />
            ))}
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        <Panel title="Crew availability" sub="Next 14 days — use it before promising a date" className="xl:col-span-3">
          <div className="grid grid-cols-7 gap-1.5">
            {data.availability.days.map((d) => {
              const load = d.jobs / data.availability.capacity;
              const tone =
                load >= 1
                  ? { box: "border-crm-red-bg bg-crm-red-bg", txt: "text-crm-red-fg", label: "Full" }
                  : load >= 0.6
                    ? { box: "border-crm-amber-bg bg-crm-amber-bg", txt: "text-crm-amber-fg", label: "Filling" }
                    : { box: "border-crm-border bg-crm-surface", txt: "text-crm-green-fg", label: "Open" };
              return (
                <div key={d.date} className={`flex flex-col items-center gap-0.5 rounded-lg border px-1 py-2 ${tone.box} ${d.date === today ? "ring-2 ring-crm-accent/40" : ""}`} title={`${d.jobs} job${d.jobs === 1 ? "" : "s"} booked`}>
                  <span className="text-[11px] text-crm-ink-600">{weekday(d.date)}</span>
                  <span className="text-sm font-semibold tabular-nums text-crm-ink">{Number(d.date.slice(8))}</span>
                  <span className={`text-[11px] font-medium ${tone.txt}`}>{tone.label}</span>
                  <span className="text-[11px] tabular-nums text-crm-ink-400">{d.jobs} job{d.jobs === 1 ? "" : "s"}</span>
                </div>
              );
            })}
          </div>
        </Panel>

        <Panel title={mine ? "My customers moving soon" : "Moves this week"} sub="Next 7 days" className="xl:col-span-2">
          {data.upcoming.length === 0 ? (
            <Nothing>No moves in the next 7 days.</Nothing>
          ) : (
            <List>
              {data.upcoming.map((j) => {
                const st = jobStatusMeta(j.status);
                return (
                  <Row
                    key={j._id}
                    href={`/crm/sales?lead=${j.leadId}`}
                    title={j.customerName}
                    sub={`${relDay(j.date, today)} · ${slotMeta(j.timeSlot).window} · ${j.pickupAddress}`}
                    trail={<Chip className={st.chip}>{st.label}</Chip>}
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
