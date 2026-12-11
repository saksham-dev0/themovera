"use client";

import type { ReactNode } from "react";
import {
  CLIENT_ADDITIONS,
  CLIENT_DEDUCTIONS,
  CREW_ADDITIONS,
  CREW_DEDUCTIONS,
  INVOICE_LIMITS,
  billableHours,
  clientTotals,
  crewPayees,
  crewTotals,
  endTimeLabel,
  lineAmount,
  lineHours,
  type Adjustment,
  type InvoiceDraft,
  type ItemLine,
  type LabourLine,
  payeeNames,
} from "@/lib/invoice";
import { audCents } from "@/lib/quote";
import { moveDateLabel } from "@/lib/crm/format";
import type { QuoteDraft } from "@/lib/quote";
import { Btn, Field, IconBtn, NumInput, Select, TextArea, TextInput, cx, focusRing } from "../ui";

export type InvoiceStepProps = { draft: InvoiceDraft; set: (fn: (d: InvoiceDraft) => InvoiceDraft) => void };

export function Card({ title, hint, action, children, className }: { title: string; hint?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("rounded-xl ring-1 ring-crm-border", className)}>
      <div className="flex items-start justify-between gap-3 border-b border-crm-border px-4 py-3">
        <div>
          <h3 className="m-0 text-[14px] font-medium text-crm-ink">{title}</h3>
          {hint && <p className="m-0 mt-0.5 text-[12.5px] text-crm-ink-400">{hint}</p>}
        </div>
        {action}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

function Sub({ title, total, children }: { title: string; total?: ReactNode; children: ReactNode }) {
  return (
    <div className="border-b border-crm-border pb-4 last:border-b-0 [&+&]:pt-4">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h4 className="m-0 text-[12.5px] font-medium text-crm-ink-400">{title}</h4>
        {total !== undefined && <span className="text-[13px] font-medium tabular-nums text-crm-ink">{total}</span>}
      </div>
      {children}
    </div>
  );
}

const amountCell = "w-24 shrink-0 text-right text-[13px] font-medium tabular-nums text-crm-ink";

/* ───────────── 1 · Job info ───────────── */

export type JobInfo = {
  quoteNumber: number;
  quote: QuoteDraft;
  schedule: { date: string; arrivalWindow: string; crew: string[]; trucks: string[]; notes: string };
};

function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="m-0 grid grid-cols-[8.5rem_minmax(0,1fr)] gap-x-4 gap-y-2 text-[13.5px]">
      {rows
        .filter(([, v]) => v !== "" && v !== null && v !== undefined)
        .map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-crm-ink-400">{k}</dt>
            <dd className="m-0 break-words text-crm-ink">{v}</dd>
          </div>
        ))}
    </dl>
  );
}

/** Everything sales captured for the job, read-only. */
export function JobInfoStep({ job }: { job: JobInfo }) {
  const m = job.quote.move;
  const l = job.quote.labour;
  const s = job.schedule;
  const rooms = new Map<string, string[]>();
  for (const it of job.quote.inventory) if (it.qty > 0) rooms.set(it.room, [...(rooms.get(it.room) ?? []), `${it.qty} × ${it.item}`]);
  return (
    <div className="grid gap-5">
      <Card title="Customer">
        <Facts
          rows={[
            ["Name", m.customerName],
            ["Phone", m.phone && <a href={`tel:${m.phone.replace(/\s+/g, "")}`} className="underline underline-offset-2">{m.phone}</a>],
            ["Email", m.email],
          ]}
        />
      </Card>
      <Card title="When & where">
        <Facts
          rows={[
            ["Scheduled", `${moveDateLabel(s.date)}${s.arrivalWindow ? `, ${s.arrivalWindow}` : ""}`],
            ["Customer asked", m.moveDate ? `${moveDateLabel(m.moveDate)}${m.arrivalWindow ? `, ${m.arrivalWindow}` : ""}` : ""],
            ["Pickup", m.movingFrom],
            ...job.quote.extraStops.filter((x) => x.suburb).map((x, i): [string, string] => [`Stop ${i + 1}`, x.suburb]),
            ["Drop-off", m.movingTo],
            ["Pickup access", m.pickupAccess],
            ["Drop-off access", m.dropoffAccess],
            ["Property", [m.propertyType, m.bedrooms].filter(Boolean).join(", ")],
          ]}
        />
      </Card>
      <Card title="Crew & trucks">
        <Facts
          rows={[
            ["Crew on the day", s.crew.join(", ")],
            ["Trucks on the day", s.trucks.join(", ")],
            ["Quoted crew", `${l.crew} mover${l.crew === 1 ? "" : "s"}${l.driverIncluded ? " (incl. driver)" : ` + ${l.trucks} driver${l.trucks === 1 ? "" : "s"}`}`],
            ["Quoted trucks", `${l.trucks} × ${l.truckSize}`],
            ["Quoted labour", l.pricing === "hourly" ? `${audCents(l.hourlyRate)}/hr · ${l.hours} hrs job + ${l.callOutHours} hrs call-out · min ${l.minHours} hrs` : `Fixed ${audCents(l.fixedPrice)}`],
            ["Packing", l.packing ? `${l.packingHours} hrs at ${audCents(l.packingRate)}/hr` : "No"],
            ["Crew notes", s.notes],
          ]}
        />
      </Card>
      {(rooms.size > 0 || job.quote.specialItems.some((x) => x.qty > 0) || job.quote.otherItems.length > 0) && (
        <Card title="Inventory">
          <Facts
            rows={[
              ...[...rooms].map(([room, items]): [string, string] => [room, items.join(", ")]),
              ["Special items", job.quote.specialItems.filter((x) => x.qty > 0).map((x) => `${x.qty} × ${x.item}`).join(", ")],
              ["Other items", job.quote.otherItems.map((x) => `${x.qty} × ${x.item}`).join(", ")],
            ]}
          />
        </Card>
      )}
      {(m.notes || job.quote.final.notes) && (
        <Card title="Notes">
          <Facts
            rows={[
              ["From the customer", m.notes],
              ["On the quote", job.quote.final.notes],
            ]}
          />
        </Card>
      )}
    </div>
  );
}

/* ───────────── Timesheet (shared by both charge steps) ───────────── */

export function TimesheetCard({ draft, set }: InvoiceStepProps) {
  const t = draft.timesheet;
  const setT = (patch: Partial<InvoiceDraft["timesheet"]>) => set((d) => ({ ...d, timesheet: { ...d.timesheet, ...patch } }));
  const billable = billableHours(t);
  const worked = Math.max(0, t.jobHours - t.breakMinutes / 60);
  return (
    <Card title="Timesheet" hint="Shared by client and crew charges. Labour lines set to “timesheet” use the billable hours.">
      <div className="grid gap-4 sm:grid-cols-5">
        <Field label="Start time">{(id) => <TextInput id={id} type="time" value={t.startTime} onChange={(e) => setT({ startTime: e.target.value })} />}</Field>
        <Field label="Job hours">{(id) => <NumInput id={id} step="0.25" suffix="hrs" value={t.jobHours} onChange={(n) => setT({ jobHours: n })} />}</Field>
        <Field label="Break taken">{(id) => <NumInput id={id} step="5" suffix="min" value={t.breakMinutes} onChange={(n) => setT({ breakMinutes: Math.round(n) })} />}</Field>
        <Field label="Call-out time">{(id) => <NumInput id={id} step="0.25" suffix="hrs" value={t.callOutHours} onChange={(n) => setT({ callOutHours: n })} />}</Field>
        <Field label="Minimum hours">{(id) => <NumInput id={id} step="0.5" suffix="hrs" value={t.minHours} onChange={(n) => setT({ minHours: n })} />}</Field>
      </div>
      <p className="m-0 mt-4 rounded-lg bg-crm-hover px-3 py-2.5 text-[13px] tabular-nums text-crm-ink-600">
        {endTimeLabel(t.startTime, 0)} – {endTimeLabel(t.startTime, t.jobHours)} · {t.jobHours} hrs job − {t.breakMinutes} min break + {t.callOutHours} hrs call-out
        {billable > worked + t.callOutHours + 0.001 ? `, minimum ${t.minHours} hrs applies` : ""} ={" "}
        <span className="font-medium text-crm-ink">{Math.round(billable * 100) / 100} billable hrs</span>
      </p>
    </Card>
  );
}

/* ───────────── Editors ───────────── */

function LabourEditor({ lines, onChange, draft }: { lines: LabourLine[]; onChange: (l: LabourLine[]) => void; draft: InvoiceDraft }) {
  const setLine = (i: number, patch: Partial<LabourLine>) => onChange(lines.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <>
      <ul className="m-0 list-none p-0">
        {lines.map((l, i) => (
          <li key={i} className="flex flex-wrap items-center gap-2 border-b border-crm-border py-2 last:border-b-0">
            <TextInput aria-label="Who" value={l.name} onChange={(e) => setLine(i, { name: e.target.value })} className="min-w-40 flex-1" />
            <label className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-[12.5px] text-crm-ink-600 ring-1 ring-crm-border has-[:checked]:text-crm-ink">
              <input
                type="checkbox"
                checked={l.useTimesheet}
                onChange={(e) => setLine(i, { useTimesheet: e.target.checked, hours: e.target.checked ? l.hours : lineHours(l, draft.timesheet) })}
                className="size-3.5 cursor-pointer accent-crm-ink"
              />
              Timesheet
            </label>
            {l.useTimesheet ? (
              <span className="w-24 text-[13px] tabular-nums text-crm-ink-600">{lineHours(l, draft.timesheet)} hrs</span>
            ) : (
              <NumInput aria-label={`${l.name} hours`} step="0.25" suffix="hrs" value={l.hours} onChange={(n) => setLine(i, { hours: n })} className="w-24" />
            )}
            <NumInput aria-label={`${l.name} rate`} prefix="$" suffix="/hr" value={l.rate} onChange={(n) => setLine(i, { rate: n })} className="w-32" />
            <span className={amountCell}>{audCents(lineAmount(l, draft.timesheet))}</span>
            <IconBtn icon="trash" label={`Remove ${l.name || "line"}`} onClick={() => onChange(lines.filter((_, j) => j !== i))} />
          </li>
        ))}
      </ul>
      <Btn
        variant="ghost"
        icon="plus"
        disabled={lines.length >= INVOICE_LIMITS.labour}
        onClick={() => onChange([...lines, { name: "", rate: lines[0]?.rate ?? 0, hours: 0, useTimesheet: true }])}
        className="mt-2"
      >
        Add labour line
      </Btn>
    </>
  );
}

function ItemsEditor({ items, onChange }: { items: ItemLine[]; onChange: (l: ItemLine[]) => void }) {
  const setItem = (i: number, patch: Partial<ItemLine>) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <>
      {items.length === 0 && <p className="m-0 py-1 text-[13px] text-crm-ink-400">No other charges on the quote.</p>}
      <ul className="m-0 list-none p-0">
        {items.map((it, i) => (
          <li key={i} className="flex items-center gap-2 border-b border-crm-border py-2 last:border-b-0">
            <TextInput aria-label="Charge" value={it.label} onChange={(e) => setItem(i, { label: e.target.value })} className="flex-1" />
            <NumInput aria-label={`${it.label} amount`} prefix="$" value={it.amount} onChange={(n) => setItem(i, { amount: n })} className="w-32" />
            <IconBtn icon="trash" label={`Remove ${it.label || "charge"}`} onClick={() => onChange(items.filter((_, j) => j !== i))} />
          </li>
        ))}
      </ul>
      <Btn variant="ghost" icon="plus" disabled={items.length >= INVOICE_LIMITS.items} onClick={() => onChange([...items, { label: "", amount: 0 }])} className="mt-2">
        Add charge
      </Btn>
    </>
  );
}

/** Extra charges or deductions: quick-add buttons per kind; each row has a reason and an amount. */
function AdjustmentsEditor({
  kinds,
  list,
  onChange,
  negative,
  people,
}: {
  kinds: readonly string[];
  list: Adjustment[];
  onChange: (l: Adjustment[]) => void;
  negative?: boolean;
  /** Crew only: who a line belongs to. Empty = whole job, split evenly. */
  people?: string[];
}) {
  const setRow = (i: number, patch: Partial<Adjustment>) => onChange(list.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const full = list.length >= INVOICE_LIMITS.adjustments;
  return (
    <>
      {list.length > 0 && (
        <ul className="m-0 mb-2 list-none p-0">
          {list.map((a, i) => (
            <li key={i} className="flex flex-wrap items-center gap-2 border-b border-crm-border py-2 last:border-b-0">
              <Select aria-label="Type" value={a.kind} onChange={(e) => setRow(i, { kind: e.target.value })} className="w-44">
                {kinds.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </Select>
              <TextInput
                aria-label="Reason"
                value={a.note}
                maxLength={300}
                onChange={(e) => setRow(i, { note: e.target.value })}
                placeholder={a.kind === "Other" ? "What is this for? (required)" : "Reason or details"}
                className={cx("min-w-40 flex-1", a.kind === "Other" && !a.note.trim() && "ring-1 ring-crm-amber-fg")}
              />
              {people && (
                <Select
                  aria-label="For"
                  value={a.person ?? ""}
                  onChange={(e) => setRow(i, { person: e.target.value || undefined })}
                  className={cx("w-44", a.person && !people.includes(a.person) && "ring-1 ring-crm-amber-fg")}
                >
                  <option value="">Whole job (split)</option>
                  {people.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                  {a.person && !people.includes(a.person) && <option value={a.person}>{a.person} (not on job, split)</option>}
                </Select>
              )}
              <NumInput aria-label={`${a.kind} amount`} prefix={negative ? "−$" : "$"} value={a.amount} onChange={(n) => setRow(i, { amount: n })} className="w-32" />
              <IconBtn icon="trash" label={`Remove ${a.kind}`} onClick={() => onChange(list.filter((_, j) => j !== i))} />
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-1.5">
        {kinds.map((k) => (
          <button
            key={k}
            type="button"
            disabled={full}
            onClick={() => onChange([...list, { kind: k, note: "", amount: 0 }])}
            className={cx("h-7 cursor-pointer rounded-lg px-2.5 text-[12.5px] text-crm-ink-600 ring-1 ring-crm-border hover:bg-crm-fill hover:text-crm-ink disabled:opacity-50", focusRing)}
          >
            + {k}
          </button>
        ))}
      </div>
    </>
  );
}

function TotalRow({ label, value, strong, muted }: { label: string; value: string; strong?: boolean; muted?: boolean }) {
  return (
    <div className={cx("flex items-center justify-between gap-4 py-1 text-[13px]", strong && "border-t border-crm-border pt-2 text-[14px] font-semibold")}>
      <span className={muted ? "text-crm-ink-400" : "text-crm-ink"}>{label}</span>
      <span className={cx("tabular-nums", strong ? "text-[16px] text-crm-ink" : muted ? "text-crm-ink-400" : "text-crm-ink")}>{value}</span>
    </div>
  );
}

/* ───────────── 2 · Client charges ───────────── */

export function ClientChargesCard({ draft, set }: InvoiceStepProps) {
  const c = draft.client;
  const setC = (patch: Partial<InvoiceDraft["client"]>) => set((d) => ({ ...d, client: { ...d.client, ...patch } }));
  const t = clientTotals(draft);
  return (
    <Card title="Client charges" hint="Everything here is on the customer's invoice." action={<span className="text-[16px] font-semibold tabular-nums text-crm-ink">{audCents(t.total)}</span>}>
      <Sub title="Labour" total={audCents(t.labour)}>
        <LabourEditor lines={c.labour} onChange={(labour) => setC({ labour })} draft={draft} />
      </Sub>
      <Sub title="Charges from the quote" total={audCents(t.items)}>
        <ItemsEditor items={c.items} onChange={(items) => setC({ items })} />
      </Sub>
      <Sub title="Additional charges" total={t.additions ? audCents(t.additions) : undefined}>
        <AdjustmentsEditor kinds={CLIENT_ADDITIONS} list={c.additions} onChange={(additions) => setC({ additions })} />
      </Sub>
      <Sub title="Deductions" total={t.deductions ? `−${audCents(t.deductions)}` : undefined}>
        <AdjustmentsEditor kinds={CLIENT_DEDUCTIONS} list={c.deductions} onChange={(deductions) => setC({ deductions })} negative />
      </Sub>
      <Sub title="Totals">
        <div className="ms-auto max-w-sm">
          <TotalRow label="Subtotal" value={audCents(t.subtotal)} />
          <div className="flex items-center justify-between gap-4 py-1 text-[13px]">
            <span className="flex items-center gap-2 text-crm-ink">
              Platform fee
              <NumInput aria-label="Platform fee percent" step="0.5" suffix="%" value={c.platformFeePercent} onChange={(n) => setC({ platformFeePercent: Math.min(100, n) })} className="h-8 w-20" />
            </span>
            <span className="tabular-nums text-crm-ink">{audCents(t.platformFee)}</span>
          </div>
          <TotalRow label="Total" value={audCents(t.total)} strong />
          <div className="flex items-center justify-between gap-4 py-1 text-[13px]">
            <span className="flex items-center gap-2 text-crm-ink-400">
              Deposit paid
              <NumInput aria-label="Deposit paid" prefix="$" value={c.depositPaid} onChange={(n) => setC({ depositPaid: n })} className="h-8 w-28" />
            </span>
            <span className="tabular-nums text-crm-ink-400">−{audCents(t.depositPaid)}</span>
          </div>
          <TotalRow label="Balance due" value={audCents(t.balance)} strong />
        </div>
      </Sub>
      <Field label="Notes on the invoice" className="mt-4">
        {(id) => <TextArea id={id} value={c.notes} maxLength={4000} onChange={(e) => setC({ notes: e.target.value })} placeholder="Payment details, thanks, anything the customer should read…" className="min-h-20" />}
      </Field>
    </Card>
  );
}

/* ───────────── 3 · Crew charges ───────────── */

export function CrewChargesCard({ draft, set }: InvoiceStepProps) {
  const c = draft.crew;
  const setC = (patch: Partial<InvoiceDraft["crew"]>) => set((d) => ({ ...d, crew: { ...d.crew, ...patch } }));
  const t = crewTotals(draft);
  return (
    <Card title="Crew charges" hint="What we pay the crew and sub-contractors for this job. Not shown to the customer." action={<span className="text-[16px] font-semibold tabular-nums text-crm-ink">{audCents(t.total)}</span>}>
      <Sub title="Labour" total={audCents(t.labour)}>
        <LabourEditor lines={c.labour} onChange={(labour) => setC({ labour })} draft={draft} />
      </Sub>
      <Sub title="Additions" total={t.additions ? audCents(t.additions) : undefined}>
        <AdjustmentsEditor kinds={CREW_ADDITIONS} list={c.additions} onChange={(additions) => setC({ additions })} people={payeeNames(draft)} />
      </Sub>
      <Sub title="Deductions" total={t.deductions ? `−${audCents(t.deductions)}` : undefined}>
        <AdjustmentsEditor kinds={CREW_DEDUCTIONS} list={c.deductions} onChange={(deductions) => setC({ deductions })} negative people={payeeNames(draft)} />
      </Sub>
      <Sub title="Totals">
        <div className="ms-auto max-w-sm">
          <TotalRow label="Labour" value={audCents(t.labour)} />
          <TotalRow label="Additions" value={audCents(t.additions)} />
          <TotalRow label="Deductions" value={`−${audCents(t.deductions)}`} />
          <TotalRow label="Payable to crew" value={audCents(t.total)} strong />
        </div>
      </Sub>
      <PayeeBreakdown draft={draft} />
      <Field label="Internal notes" className="mt-4">
        {(id) => <TextArea id={id} value={c.notes} maxLength={4000} onChange={(e) => setC({ notes: e.target.value })} placeholder="Who gets paid what, anything for accounts…" className="min-h-20" />}
      </Field>
    </Card>
  );
}

/** What accounts will pay each person for this job. */
function PayeeBreakdown({ draft }: { draft: InvoiceDraft }) {
  const payees = crewPayees(draft);
  if (payees.length < 2) return null;
  return (
    <Sub title="Pay per person">
      <ul className="m-0 list-none p-0">
        {payees.map((p) => {
          const extras = p.additions.reduce((a, x) => a + x.amount, 0);
          const minus = p.deductions.reduce((a, x) => a + x.amount, 0);
          return (
            <li key={p.name} className="flex items-center justify-between gap-3 border-b border-crm-border py-2 text-[13px] last:border-b-0">
              <span className="min-w-0">
                <span className="block truncate text-crm-ink">{p.name}</span>
                <span className="block text-[12px] text-crm-ink-400">
                  Labour {audCents(p.labour)}
                  {extras > 0 && ` + ${audCents(extras)} extras`}
                  {minus > 0 && ` − ${audCents(minus)} deductions`}
                </span>
              </span>
              <span className="shrink-0 font-medium tabular-nums text-crm-ink">{audCents(p.total)}</span>
            </li>
          );
        })}
      </ul>
      <p className="m-0 mt-2 text-[12px] text-crm-ink-400">Extras and deductions for the whole job are split evenly. Pick a person under “For” to put one on them.</p>
    </Sub>
  );
}

/** Margin at a glance: what the customer pays vs what the crew costs. */
export function MarginCard({ draft }: { draft: InvoiceDraft }) {
  const client = clientTotals(draft);
  const crew = crewTotals(draft);
  const margin = client.subtotal - crew.total;
  return (
    <Card title="Job summary">
      <TotalRow label="Client total (excl. platform fee)" value={audCents(client.subtotal)} />
      <TotalRow label="Crew cost" value={`−${audCents(crew.total)}`} />
      <TotalRow label="Margin" value={`${margin < 0 ? "−" : ""}${audCents(Math.abs(margin))}`} strong />
    </Card>
  );
}
