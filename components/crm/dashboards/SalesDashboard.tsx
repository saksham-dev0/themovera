"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { LEAD_STATUS, startOfToday, startOfWeek, type LeadStatus } from "@/lib/crm/format";
import { useNow } from "@/lib/crm/useNow";
import { LeadRowItem } from "../leads/LeadRows";
import { useSession } from "../session";
import { Page, SectionHead, Spinner, SplitBar, StatCards } from "../ui";
import { EmptyLine, Greeting, Split } from "./parts";

const LATEST = 6;
const PIPELINE: LeadStatus[] = ["new", "contacted", "quoted", "booked"];
const PIPE_CLASS: Partial<Record<LeadStatus, string>> = { new: "bg-crm-blue", contacted: "bg-crm-violet", quoted: "bg-crm-amber", booked: "bg-crm-green" };

/** Sales desk: fresh website leads, follow-ups, the rep's pipeline. Nothing about jobs or money owed. */
export function SalesDashboard({ switcher }: { switcher?: ReactNode }) {
  const { token } = useSession();
  const now = useNow();
  const router = useRouter();
  const counts = useQuery(api.crm.leads.counts, { token, todayStart: startOfToday(), weekStart: startOfWeek() });
  const latest = useQuery(api.crm.leads.list, { token, paginationOpts: { numItems: LATEST, cursor: null } });

  const fmt = (n: number | undefined) => (n === undefined ? "–" : counts && n >= counts.cap ? `${counts.cap}+` : String(n));
  const today = counts?.today ?? 0;

  return (
    <Page>
      <Greeting description={today === 1 ? "1 new lead today." : `${today} new leads today.`} actions={switcher} />

      <div className="mt-7">
        <StatCards
          stats={[
            { label: "Leads today", value: fmt(counts?.today), icon: "inbox", href: "/crm/leads" },
            { label: "Leads this week", value: fmt(counts?.week), icon: "calendar", href: "/crm/leads" },
            { label: "Booked this month", value: "$0", icon: "dollar" },
            { label: "Win rate", value: "0%", icon: "trend" },
          ]}
        />
      </div>

      <Split
        main={
          <>
            <section aria-label="Latest leads">
              <SectionHead title="Latest leads" href="/crm/leads" />
              {latest === undefined ? (
                <div className="grid place-items-center py-10">
                  <Spinner />
                </div>
              ) : latest.page.length === 0 ? (
                <EmptyLine>No leads yet. Website enquiries will appear here.</EmptyLine>
              ) : (
                <ul className="m-0 list-none p-0">
                  {latest.page.map((l) => (
                    <LeadRowItem key={l._id} lead={l} now={now} onOpen={() => router.push(`/crm/leads?lead=${l._id}`)} />
                  ))}
                </ul>
              )}
            </section>

            <section aria-label="Follow-ups today">
              <SectionHead title="Follow-ups today" count={0} href="/crm/follow-ups" />
              <EmptyLine>No follow-ups due.</EmptyLine>
            </section>
          </>
        }
        side={
          <>
            <section aria-label="My pipeline">
              <SectionHead title="My pipeline" />
              <SplitBar parts={PIPELINE.map((s) => ({ label: LEAD_STATUS[s].label, value: 0, className: PIPE_CLASS[s]! }))} />
              <ul className="m-0 mt-5 list-none p-0">
                {PIPELINE.map((s) => (
                  <li key={s} className="flex h-9 items-center justify-between border-b border-crm-border text-[13px] last:border-b-0">
                    <span className="text-crm-ink-600">{LEAD_STATUS[s].label}</span>
                    <span className="tabular-nums text-crm-ink">$0</span>
                  </li>
                ))}
              </ul>
            </section>

            <section aria-label="Lead sources">
              <SectionHead title="Lead sources" />
              <EmptyLine>No data yet.</EmptyLine>
            </section>
          </>
        }
      />
    </Page>
  );
}
