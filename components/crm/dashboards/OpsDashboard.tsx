"use client";

import type { ReactNode } from "react";
import { WEEKDAYS } from "@/lib/crm/format";
import { Columns, Page, SectionHead, StatCards } from "../ui";
import { EmptyLine, Greeting, Split } from "./parts";

/** Operations desk: today's run sheet, crews, trucks and the week's load. No prices, no pipeline. */
export function OpsDashboard({ switcher }: { switcher?: ReactNode }) {
  return (
    <Page>
      <Greeting description="No jobs on today." actions={switcher} />

      <div className="mt-7">
        <StatCards
          stats={[
            { label: "Jobs today", value: "0", icon: "truck", href: "/crm/jobs" },
            { label: "Needs a crew", value: "0", icon: "alert", href: "/crm/schedule" },
            { label: "Crew on shift", value: "0", icon: "hardHat", href: "/crm/crews" },
            { label: "To invoice", value: "0", icon: "receipt", href: "/crm/job-invoices" },
          ]}
        />
      </div>

      <Split
        main={
          <>
            <section aria-label="Today's run sheet">
              <SectionHead title="Today's run sheet" count={0} href="/crm/jobs" />
              <EmptyLine>No jobs scheduled for today.</EmptyLine>
            </section>

            <section aria-label="Jobs this week">
              <SectionHead title="Jobs this week" href="/crm/schedule" linkLabel="Open schedule" />
              <Columns data={WEEKDAYS.map((label) => ({ label, value: 0 }))} format={(n) => `${n} jobs`} />
            </section>
          </>
        }
        side={
          <>
            <section aria-label="Crew">
              <SectionHead title="Crew" count={0} href="/crm/crews" />
              <EmptyLine>No crew added yet.</EmptyLine>
            </section>

            <section aria-label="Invoices">
              <SectionHead title="Invoices" count={0} href="/crm/job-invoices" />
              <EmptyLine>No job invoices yet.</EmptyLine>
            </section>
          </>
        }
      />
    </Page>
  );
}
