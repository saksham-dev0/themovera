"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "../icons";
import { Btn, Chip, Face, IconBtn, Spinner, cx, focusRing } from "../ui";
import { agoText, dateTimeLabel, moveDateLabel } from "@/lib/crm/format";
import { audCents } from "@/lib/quote";
import type { Job } from "./ScheduleDialog";

const panelAction = "inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-crm-border text-[13px] font-medium text-crm-ink hover:bg-crm-fill";

/** Side panel for one job, like the lead panel: overlays below xl, sits beside the list from xl. */
export function JobPanel({ job: j, loading, now, onClose, onSchedule }: { job: Job | null; loading: boolean; now: number; onClose: () => void; onSchedule: (j: Job) => void }) {
  return (
    <aside
      aria-label="Job details"
      className="animate-crm-fade absolute inset-y-0 right-0 z-20 flex w-[min(26rem,100%)] flex-col border-l border-crm-border bg-crm-surface shadow-crm-dialog xl:static xl:z-auto xl:shadow-none"
    >
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-crm-border px-3">
        <span className="text-[13px] font-medium text-crm-ink-600">
          Job{j && <span className="ms-1.5 font-mono text-crm-ink-400">Q#{j.quoteNumber}</span>}
        </span>
        <IconBtn icon="x" label="Close" onClick={onClose} />
      </div>

      {loading ? (
        <div className="grid flex-1 place-items-center">
          <Spinner />
        </div>
      ) : j === null ? (
        <p className="m-0 px-4 py-10 text-center text-[13px] text-crm-ink-400">This job isn&apos;t booked any more.</p>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5">
          <div className="flex items-center gap-3">
            <Face name={j.customerName || "?"} size="size-10" className="rounded-[10px] text-[13px]" />
            <div className="min-w-0">
              <h2 className="m-0 truncate text-[17px] font-semibold tracking-tight text-crm-ink">{j.customerName || "Unnamed customer"}</h2>
              <div className="mt-0.5 flex gap-1.5">
                {j.completedAt !== null ? (
                  <Chip tone="green" dot>
                    Completed
                  </Chip>
                ) : (
                  <Chip tone="green" dot>
                    Deposit paid
                  </Chip>
                )}
                {j.completedAt !== null ? null : j.schedule ? (
                  <Chip tone="blue" dot>
                    Scheduled
                  </Chip>
                ) : (
                  <Chip tone="amber" dot>
                    To schedule
                  </Chip>
                )}
              </div>
            </div>
          </div>

          <div className="mt-4 flex gap-2">
            {j.phone && (
              <a href={`tel:${j.phone.replace(/\s+/g, "")}`} className={cx(panelAction, focusRing)}>
                <Icon name="phone" size={14} /> Call
              </a>
            )}
            {j.email && (
              <a href={`mailto:${j.email}`} className={cx(panelAction, focusRing)}>
                <Icon name="mail" size={14} /> Email
              </a>
            )}
          </div>

          {j.completedAt !== null ? (
            <Link href={`/crm/job-invoices/${j._id}?step=3`} className={cx("mt-2 flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-crm-green-bg text-[13px] font-medium text-crm-green-fg", focusRing)}>
              <Icon name="check" size={14} /> Completed · view invoice
            </Link>
          ) : (
            <Btn icon="calendar" onClick={() => onSchedule(j)} className="mt-2 h-9 w-full">
              {j.schedule ? "Reschedule" : "Schedule"}
            </Btn>
          )}

          {j.schedule ? (
            <Section title="Schedule">
              <Facts
                rows={[
                  ["Date", moveDateLabel(j.schedule.date)],
                  ["Arrival", j.schedule.arrivalWindow || "Not set"],
                  ["Crew", j.schedule.crew.join(", ")],
                  ["Trucks", j.schedule.trucks.join(", ")],
                  ["Crew notes", j.schedule.notes],
                  ["Scheduled by", `${j.schedule.by}, ${agoText(j.schedule.at, now)}`],
                ]}
              />
              {j.moveDate && j.schedule.date !== j.moveDate && <p className="m-0 mt-1.5 text-[12.5px] text-crm-amber-fg">Customer asked for {moveDateLabel(j.moveDate)}.</p>}
            </Section>
          ) : (
            <Section title="Requested by the customer">
              <Facts
                rows={[
                  ["Move date", j.moveDate ? moveDateLabel(j.moveDate) : "Not set"],
                  ["Arrival", j.arrivalWindow || "Not set"],
                ]}
              />
            </Section>
          )}

          <Section title="Route">
            <ol className="m-0 flex list-none flex-col gap-2 p-0 text-[13px] text-crm-ink">
              <Stop label="Pickup" place={j.movingFrom} note={j.pickupAccess} />
              {j.extraStops.map((s, i) => (
                <Stop key={i} label={`Stop ${i + 1}`} place={s} />
              ))}
              <Stop label="Drop-off" place={j.movingTo} note={j.dropoffAccess} />
            </ol>
          </Section>

          <Section title="Crew & trucks">
            <Facts
              rows={[
                ["Crew", `${j.crew} mover${j.crew === 1 ? "" : "s"}${j.driverIncluded ? " (incl. driver)" : ` + ${j.trucks} driver${j.trucks === 1 ? "" : "s"}`}`],
                ["Trucks", `${j.trucks} × ${j.truckSize}`],
                ["Est. hours", j.hourly ? `${j.estHours} hrs job (${j.billableHours} billed)` : `${j.estHours} hrs (fixed price)`],
                ["Packing", j.packing ? `Full packing, ${j.packing.hours} hrs` : "No"],
                ["Property", j.property],
                ["Storage", j.storage ? `${j.storage.size || "Unit"}, ${j.storage.weeks} weeks` : ""],
              ]}
            />
          </Section>

          {(j.inventory.length > 0 || j.specialItems.length > 0 || j.otherItems.length > 0) && (
            <Section title="Inventory">
              <Facts
                rows={[
                  ...j.inventory.map((r): [string, string] => [r.room, r.items.join(", ")]),
                  ["Special items", j.specialItems.join(", ")],
                  ["Other items", j.otherItems.join(", ")],
                ]}
              />
            </Section>
          )}

          {(j.customerNotes || j.quoteNotes) && (
            <Section title="Notes">
              {j.customerNotes && <p className="m-0 text-[13px] whitespace-pre-line text-crm-ink">{j.customerNotes}</p>}
              {j.quoteNotes && <p className="m-0 mt-2 text-[13px] whitespace-pre-line text-crm-ink-600">{j.quoteNotes}</p>}
            </Section>
          )}

          <Section title="Payment">
            <Facts
              rows={[
                ["Quote total", audCents(j.total)],
                ["Deposit paid", audCents(j.depositPaid)],
                ["Balance due", audCents(j.balance)],
              ]}
            />
          </Section>

          <Section title="Booking">
            <Facts
              rows={[
                ["Booked", `${dateTimeLabel(j.bookedAt)} (${agoText(j.bookedAt, now)})`],
                ["Quoted by", j.quotedBy],
              ]}
            />
            <Link href={`/crm/quotes/${j._id}?step=4`} className={cx("mt-2 inline-block rounded text-[13px] text-crm-ink-400 underline underline-offset-2 hover:text-crm-ink", focusRing)}>
              Open quote #{j.quoteNumber}
            </Link>
          </Section>
        </div>
      )}
    </aside>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5">
      <h3 className="m-0 mb-1.5 text-[12px] font-medium text-crm-ink-400">{title}</h3>
      {children}
    </section>
  );
}

function Facts({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="m-0 grid grid-cols-[7rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[13px]">
      {rows
        .filter(([, v]) => v)
        .map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-crm-ink-400">{k}</dt>
            <dd className="m-0 break-words text-crm-ink">{v}</dd>
          </div>
        ))}
    </dl>
  );
}

function Stop({ label, place, note }: { label: string; place: string; note?: string }) {
  return (
    <li className="flex items-start gap-3">
      <Face name={label} size="size-6" className="rounded-full text-[10px]" />
      <span>
        <span className="block">{place || "—"}</span>
        <span className="block text-[12.5px] text-crm-ink-400">
          {label}
          {note ? ` · ${note}` : ""}
        </span>
      </span>
    </li>
  );
}
