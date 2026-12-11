"use client";

import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api";
import { LEAD_STATUS, ago, moveDateLabel, sourceLabel } from "@/lib/crm/format";
import { Chip, Face, cx, focusRing } from "../ui";

export type LeadRow = FunctionReturnType<typeof api.crm.leads.list>["page"][number];

export function route(l: Pick<LeadRow, "movingFrom" | "movingTo">) {
  return l.movingTo ? `${l.movingFrom} → ${l.movingTo}` : l.movingFrom;
}

/** One lead on a hairline row. Used by the Leads page and the sales dashboard. */
export function LeadRowItem({ lead, onOpen, active, now }: { lead: LeadRow; onOpen: () => void; active?: boolean; now: number }) {
  const s = LEAD_STATUS[lead.status];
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
        <Face name={lead.name} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-[14px] text-crm-ink">{lead.name}</span>
            {lead.reference !== null && <span className="font-mono text-[11.5px] text-crm-ink-400">#{lead.reference}</span>}
          </span>
          <span className="block truncate text-[12.5px] text-crm-ink-400">{route(lead)}</span>
        </span>
        <span className="hidden w-36 shrink-0 text-[12.5px] text-crm-ink-600 md:block">{moveDateLabel(lead.moveDate, false)}</span>
        <span className="hidden w-44 shrink-0 lg:block">
          {lead.createdBy ? (
            <span className="flex min-w-0 items-center gap-1.5" title={`Added by ${lead.createdBy.name} · ${sourceLabel(lead.source)}`}>
              <Face name={lead.createdBy.name} size="size-5" className="rounded-[5px] text-[9px]" />
              <span className="truncate text-[12.5px] text-crm-ink-600">{lead.createdBy.name}</span>
            </span>
          ) : (
            <span className="block truncate text-[12.5px] text-crm-ink-400">{sourceLabel(lead.source)}</span>
          )}
        </span>
        <span className="w-10 shrink-0 text-right text-[12.5px] tabular-nums text-crm-ink-400">{ago(lead._creationTime, now)}</span>
        <span className="hidden w-[92px] shrink-0 text-right sm:block">
          <Chip tone={s.tone} dot>
            {s.label}
          </Chip>
        </span>
      </button>
    </li>
  );
}
