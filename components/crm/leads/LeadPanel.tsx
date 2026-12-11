"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { LEAD_STATUS, dateTimeLabel, moveDateLabel, sourceLabel } from "@/lib/crm/format";
import { audCents } from "@/lib/quote";
import { Icon, type IconName } from "../icons";
import { useSession } from "../session";
import { Chip, Face, IconBtn, Spinner, cx, focusRing, press } from "../ui";

const prop = "grid min-h-8 grid-cols-[7rem_minmax(0,1fr)] items-start gap-2 py-1 text-[13px]";

function Prop({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={prop}>
      <dt className="pt-px text-crm-ink-400">{label}</dt>
      <dd className="m-0 min-w-0 break-words text-crm-ink">{children || <span className="text-crm-ink-400">—</span>}</dd>
    </div>
  );
}

function Action({ href, icon, children }: { href: string; icon: IconName; children: ReactNode }) {
  return (
    <a href={href} className={cx("inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-crm-border text-[13px] font-medium text-crm-ink hover:bg-crm-fill", press, focusRing)}>
      <Icon name={icon} size={14} /> {children}
    </a>
  );
}

/** Read-only side panel for one lead: overlays below xl, sits beside the list from xl. */
export function LeadPanel({ leadId, onClose }: { leadId: string; onClose: () => void }) {
  const { token } = useSession();
  const lead = useQuery(api.crm.leads.get, { token, leadId });

  return (
    <aside
      aria-label="Lead details"
      className="animate-crm-fade absolute inset-y-0 right-0 z-20 flex w-[min(24rem,100%)] flex-col border-l border-crm-border bg-crm-surface shadow-crm-dialog xl:static xl:z-auto xl:shadow-none"
    >
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-crm-border px-3">
        <span className="text-[13px] font-medium text-crm-ink-600">Lead{lead?.reference != null && <span className="ms-1.5 font-mono text-crm-ink-400">#{lead.reference}</span>}</span>
        <IconBtn icon="x" label="Close" onClick={onClose} />
      </div>

      {lead === undefined ? (
        <div className="grid flex-1 place-items-center">
          <Spinner />
        </div>
      ) : lead === null ? (
        <p className="m-0 px-4 py-10 text-center text-[13px] text-crm-ink-400">This lead no longer exists.</p>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5">
          <div className="flex items-center gap-3">
            <Face name={lead.name} size="size-10" className="rounded-[10px] text-[13px]" />
            <div className="min-w-0">
              <h2 className="m-0 truncate text-[17px] font-semibold tracking-tight text-crm-ink">{lead.name}</h2>
              <div className="mt-0.5">
                <Chip tone={LEAD_STATUS[lead.status].tone} dot>
                  {LEAD_STATUS[lead.status].label}
                </Chip>
              </div>
            </div>
          </div>

          <div className="mt-4 flex gap-2">
            <Action href={`tel:${lead.phone}`} icon="phone">
              Call
            </Action>
            <Action href={`mailto:${lead.email}`} icon="mail">
              Email
            </Action>
          </div>
          <Link
            href={`/crm/quotes/new?lead=${lead._id}`}
            className={cx("mt-2 flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-crm-ink text-[13px] font-medium text-crm-surface hover:opacity-85", press, focusRing)}
          >
            <Icon name="file" size={15} /> Create a quote
          </Link>
          <LeadQuotes leadId={lead._id} />

          <h3 className="m-0 mt-6 mb-1 text-[12px] font-medium text-crm-ink-400">Contact</h3>
          <dl className="m-0">
            <Prop label="Phone">{lead.phone}</Prop>
            <Prop label="Email">{lead.email}</Prop>
          </dl>

          <h3 className="m-0 mt-5 mb-1 text-[12px] font-medium text-crm-ink-400">Move</h3>
          <dl className="m-0">
            <Prop label="Move date">{moveDateLabel(lead.moveDate)}</Prop>
            <Prop label="From">{lead.movingFrom}</Prop>
            <Prop label="To">{lead.movingTo}</Prop>
          </dl>

          <h3 className="m-0 mt-5 mb-1 text-[12px] font-medium text-crm-ink-400">More details</h3>
          {lead.details ? (
            <dl className="m-0">
              <Prop label="Property">{lead.details.propertyType}</Prop>
              <Prop label="Bedrooms">{lead.details.bedrooms}</Prop>
              <Prop label="Pickup access">{lead.details.pickupAccess}</Prop>
              <Prop label="Drop-off access">{lead.details.dropoffAccess}</Prop>
              <Prop label="Preferred time">{lead.details.preferredTime}</Prop>
              <Prop label="Packing help">{lead.details.packingHelp}</Prop>
              <Prop label="Special items">{lead.details.specialItems}</Prop>
              <Prop label="Notes">{lead.details.notes}</Prop>
            </dl>
          ) : (
            <p className="m-0 py-1 text-[13px] text-crm-ink-400">The customer hasn&apos;t added move details yet.</p>
          )}

          <h3 className="m-0 mt-5 mb-1 text-[12px] font-medium text-crm-ink-400">Source</h3>
          <dl className="m-0">
            <Prop label={lead.createdBy ? "Source" : "Form"}>{sourceLabel(lead.source)}</Prop>
            <Prop label="Added by">
              {lead.createdBy ? (
                <span className="inline-flex items-center gap-1.5">
                  <Face name={lead.createdBy.name} size="size-5" className="rounded-[5px] text-[9px]" />
                  {lead.createdBy.name}
                </span>
              ) : (
                "Website (customer)"
              )}
            </Prop>
            <Prop label="Received">{dateTimeLabel(lead._creationTime)}</Prop>
            {lead.detailsAt !== null && <Prop label="Details added">{dateTimeLabel(lead.detailsAt)}</Prop>}
          </dl>
        </div>
      )}
    </aside>
  );
}

/** This lead's quotes, newest first. */
function LeadQuotes({ leadId }: { leadId: Id<"quoteRequests"> }) {
  const { token } = useSession();
  const quotes = useQuery(api.crm.quotations.forLead, { token, leadId });
  if (!quotes || quotes.length === 0) return null;
  return (
    <>
      <h3 className="m-0 mt-6 mb-1 text-[12px] font-medium text-crm-ink-400">Quotes</h3>
      <ul className="m-0 list-none p-0">
        {quotes.map((q) => (
          <li key={q._id}>
            <Link href={`/crm/quotes/${q._id}`} className={cx("-mx-2 flex h-10 items-center gap-2 rounded-md px-2 text-[13px] hover:bg-crm-fill", focusRing)}>
              <Icon name="file" size={14} className="text-crm-ink-400" />
              <span className="font-mono text-[12px] text-crm-ink-600">Q#{q.number}</span>
              <Chip tone={q.status === "ready" ? "green" : "grey"}>{q.status === "ready" ? "Ready" : "Draft"}</Chip>
              <span className="ms-auto font-medium tabular-nums text-crm-ink">{audCents(q.total)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
