"use client";

import type { ReactNode } from "react";
import { useSession } from "../session";
import { PageHeader } from "../ui";

function greeting(d: Date) {
  const h = d.getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/** Task Board greeting: "Good morning, Ava" + today, a desk switcher for admins. */
export function Greeting({ description, actions }: { description: string; actions?: ReactNode }) {
  const { me } = useSession();
  const now = new Date();
  const first = me.name.split(" ")[0];
  return (
    <PageHeader
      title={`${greeting(now)}, ${first}`}
      description={
        <>
          {now.toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long" })} · {description}
        </>
      }
      actions={actions}
    />
  );
}

/** Two-column body: main work on the left, context on the right. */
export function Split({ main, side }: { main: ReactNode; side: ReactNode }) {
  return (
    <div className="mt-8 grid gap-x-8 gap-y-10 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex min-w-0 flex-col gap-10">{main}</div>
      <div className="flex min-w-0 flex-col gap-10">{side}</div>
    </div>
  );
}

/** Quiet empty line inside a dashboard section. */
export function EmptyLine({ children }: { children: ReactNode }) {
  return <p className="m-0 rounded-lg border border-dashed border-crm-line px-4 py-6 text-center text-[13px] text-crm-ink-400">{children}</p>;
}
