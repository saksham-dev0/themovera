"use client";

import { useState, type ReactNode } from "react";
import { MOVE_DETAIL_SELECTS } from "@/lib/leadForm";
import {
  ARRIVAL_WINDOWS,
  INVENTORY_CATALOG,
  LIMITS,
  SPECIAL_ITEMS,
  TRUCK_SIZES,
  audCents,
  labourBreakdown,
  storageTotal,
  type QuoteDraft,
  type QuoteTotals,
} from "@/lib/quote";
import { moveDateLabel } from "@/lib/crm/format";
import { useMelbourneToday } from "@/lib/dates";
import { Icon } from "../icons";
import { SuburbInput } from "../SuburbInput";
import { Btn, Field, IconBtn, NumInput, Segmented, Select, Stepper, TextArea, TextInput, countSquare, cx, focusRing, press } from "../ui";

export type StepProps = { draft: QuoteDraft; set: (fn: (d: QuoteDraft) => QuoteDraft) => void };

/* ─────────────── layout pieces ─────────────── */

export function Block({ title, hint, action, children }: { title: string; hint?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="border-b border-crm-border pb-7 last:border-b-0 [&+&]:pt-7">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h3 className="m-0 text-[14px] font-medium text-crm-ink">{title}</h3>
          {hint && <p className="m-0 mt-0.5 text-[12.5px] text-crm-ink-400">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

const grid = "grid gap-4 sm:grid-cols-2";

/**
 * Inventory category that folds away. Closed, the header still shows the count
 * and what's been picked, so nothing is hidden by folding.
 */
function Collapsible({ title, hint, count, summary, open, onToggle, children }: { title: string; hint?: string; count: number; summary?: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <section className="border-b border-crm-border">
      <h3 className="m-0">
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className={cx("flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-md px-1 py-2.5 text-left hover:bg-crm-hover", focusRing)}
        >
          <Icon name="chevronRight" size={15} className={cx("shrink-0 text-crm-ink-400 transition-transform duration-200", open && "rotate-90")} />
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-medium text-crm-ink">{title}</span>
            {open ? hint && <span className="block text-[12.5px] font-normal text-crm-ink-400">{hint}</span> : summary && <span className="block truncate text-[12.5px] font-normal text-crm-ink-400">{summary}</span>}
          </span>
          {count > 0 ? <span className={cx(countSquare, "bg-crm-ink text-crm-surface")}>{count}</span> : <span className="text-[12.5px] font-normal text-crm-ink-400">None</span>}
        </button>
      </h3>
      <div
        inert={!open}
        className={cx("grid transition-[grid-template-rows,opacity] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none", open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="px-1 pt-1 pb-5">{children}</div>
        </div>
      </div>
    </section>
  );
}

const picked = (lines: { item: string; qty: number }[]) => lines.filter((l) => l.qty > 0).map((l) => `${l.qty} × ${l.item}`).join(", ");

/* ─────────────── 1 · Moving info ─────────────── */

export function MoveStep({ draft, set }: StepProps) {
  const m = draft.move;
  const today = useMelbourneToday();
  const setMove = (patch: Partial<QuoteDraft["move"]>) => set((d) => ({ ...d, move: { ...d.move, ...patch } }));
  const setStop = (i: number, patch: Partial<QuoteDraft["extraStops"][number]>) =>
    set((d) => ({ ...d, extraStops: d.extraStops.map((s, j) => (j === i ? { ...s, ...patch } : s)) }));

  return (
    <>
      <Block title="Customer" hint="From the lead. Edits here only change this quote.">
        <div className={grid}>
          <Field label="Name" className="sm:col-span-2">
            {(id) => <TextInput id={id} value={m.customerName} onChange={(e) => setMove({ customerName: e.target.value })} />}
          </Field>
          <Field label="Phone">{(id) => <TextInput id={id} type="tel" value={m.phone} onChange={(e) => setMove({ phone: e.target.value })} />}</Field>
          <Field label="Email">{(id) => <TextInput id={id} type="email" value={m.email} onChange={(e) => setMove({ email: e.target.value })} />}</Field>
        </div>
      </Block>

      <Block title="Move">
        <div className={grid}>
          <Field label="Pickup">{(id) => <SuburbInput id={id} value={m.movingFrom} onValueChange={(v) => setMove({ movingFrom: v })} placeholder="Start typing a suburb…" />}</Field>
          <Field label="Drop-off">{(id) => <SuburbInput id={id} value={m.movingTo} onValueChange={(v) => setMove({ movingTo: v })} placeholder="Start typing a suburb…" />}</Field>
          <Field label="Move date">{(id) => <TextInput id={id} type="date" min={today || undefined} value={m.moveDate} onChange={(e) => setMove({ moveDate: e.target.value })} />}</Field>
        </div>

        <div className="mt-5">
          <div className="mb-1.5 text-[13px] font-medium text-crm-ink">Arrival window</div>
          <div role="radiogroup" aria-label="Arrival window" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {ARRIVAL_WINDOWS.map((w) => {
              const on = m.arrivalWindow === w;
              return (
                <button
                  key={w}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setMove({ arrivalWindow: w })}
                  className={cx(
                    "flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg border text-[13px] tabular-nums",
                    on ? "border-crm-ink bg-crm-ink text-crm-surface" : "border-crm-border text-crm-ink-600 hover:border-crm-line hover:text-crm-ink",
                    press,
                    focusRing,
                  )}
                >
                  <Icon name="clock" size={14} /> {w}
                </button>
              );
            })}
          </div>
          <p className="m-0 mt-1.5 text-[12.5px] text-crm-ink-400">When the crew should arrive at the pickup.</p>
        </div>
      </Block>

      <Block
        title="Extra stops"
        hint={draft.extraStops.length ? `${draft.extraStops.length} stop${draft.extraStops.length > 1 ? "s" : ""} between pickup and drop-off.` : "No extra stops."}
        action={
          <Btn variant="outline" icon="plus" disabled={draft.extraStops.length >= LIMITS.extraStops} onClick={() => set((d) => ({ ...d, extraStops: [...d.extraStops, { suburb: "", price: 0 }] }))}>
            Add stop
          </Btn>
        }
      >
        {draft.extraStops.length > 0 && (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {draft.extraStops.map((s, i) => (
              <li key={i} className="grid grid-cols-[1.5rem_minmax(0,1fr)_8.5rem_2rem] items-center gap-2">
                <span className={countSquare}>{i + 1}</span>
                <SuburbInput aria-label={`Stop ${i + 1} suburb`} value={s.suburb} onValueChange={(v) => setStop(i, { suburb: v })} placeholder="Stop suburb" />
                <NumInput aria-label={`Stop ${i + 1} price`} prefix="$" value={s.price} onChange={(n) => setStop(i, { price: n })} />
                <IconBtn icon="trash" label={`Remove stop ${i + 1}`} onClick={() => set((d) => ({ ...d, extraStops: d.extraStops.filter((_, j) => j !== i) }))} />
              </li>
            ))}
          </ul>
        )}
      </Block>

      <Block title="Move details" hint="What the customer told us (website step two or entered by sales).">
        <div className={grid}>
          {MOVE_DETAIL_SELECTS.map((f) => (
            <Field key={f.name} label={f.label}>
              {(id) => (
                <Select id={id} value={m[f.name]} onChange={(e) => setMove({ [f.name]: e.target.value })}>
                  <option value="">Not specified</option>
                  {/* Keep an older free-text answer selectable. */}
                  {m[f.name] && !(f.options as readonly string[]).includes(m[f.name]) && <option value={m[f.name]}>{m[f.name]}</option>}
                  {f.options.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          ))}
          <Field label="Notes" className="sm:col-span-2">
            {(id) => <TextArea id={id} value={m.notes} onChange={(e) => setMove({ notes: e.target.value })} placeholder="Access, parking, anything else" />}
          </Field>
        </div>
      </Block>
    </>
  );
}

/* ─────────────── 2 · Inventory ─────────────── */

export function InventoryStep({ draft, set }: StepProps) {
  const qty = (room: string, item: string) => draft.inventory.find((l) => l.room === room && l.item === item)?.qty ?? 0;
  const setQty = (room: string, item: string, n: number) =>
    set((d) => {
      const rest = d.inventory.filter((l) => !(l.room === room && l.item === item));
      return { ...d, inventory: n > 0 ? [...rest, { room, item, qty: n }] : rest };
    });
  const special = (item: string) => draft.specialItems.find((s) => s.item === item);
  const setSpecial = (item: string, patch: { qty?: number; price?: number }) =>
    set((d) => {
      const cur = d.specialItems.find((s) => s.item === item) ?? { item, qty: 0, price: 0 };
      const next = { ...cur, ...patch };
      const rest = d.specialItems.filter((s) => s.item !== item);
      return { ...d, specialItems: next.qty > 0 || next.price > 0 ? [...rest, next] : rest };
    });

  const SPECIAL = "Special items";
  const OTHER = "Other items";
  const allSections = [...INVENTORY_CATALOG.map((c) => c.room), SPECIAL, OTHER];
  // Start with only the categories that already hold something open.
  const [open, setOpen] = useState<ReadonlySet<string>>(
    () =>
      new Set([
        ...INVENTORY_CATALOG.filter((c) => draft.inventory.some((l) => l.room === c.room)).map((c) => c.room),
        ...(draft.specialItems.some((x) => x.qty > 0) ? [SPECIAL] : []),
        ...(draft.otherItems.length ? [OTHER] : []),
      ]),
  );
  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const allOpen = open.size === allSections.length;
  const total =
    draft.inventory.reduce((a, l) => a + l.qty, 0) + draft.specialItems.reduce((a, x) => a + x.qty, 0) + draft.otherItems.reduce((a, x) => a + x.qty, 0);

  return (
    <>
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="m-0 text-[13px] text-crm-ink-400">
          <span className="font-medium text-crm-ink tabular-nums">{total}</span> item{total === 1 ? "" : "s"} on this quote
        </p>
        <Btn variant="ghost" icon={allOpen ? "chevronUp" : "chevronDown"} onClick={() => setOpen(allOpen ? new Set() : new Set(allSections))}>
          {allOpen ? "Collapse all" : "Expand all"}
        </Btn>
      </div>

      {INVENTORY_CATALOG.map(({ room, items }) => {
        const lines = items.map((item) => ({ item, qty: qty(room, item) }));
        const n = lines.reduce((a, l) => a + l.qty, 0);
        return (
          <Collapsible key={room} title={room} count={n} summary={picked(lines)} open={open.has(room)} onToggle={() => toggle(room)}>
            <ul className="m-0 grid list-none gap-x-6 p-0 sm:grid-cols-2">
              {items.map((item) => (
                <li key={item} className="flex h-11 items-center justify-between gap-3 border-b border-crm-border">
                  <span className={cx("truncate text-[13.5px]", qty(room, item) ? "text-crm-ink" : "text-crm-ink-600")}>{item}</span>
                  <Stepper label={item} value={qty(room, item)} onChange={(v) => setQty(room, item, v)} />
                </li>
              ))}
            </ul>
          </Collapsible>
        );
      })}

      <Collapsible
        title={SPECIAL}
        hint="Heavy or delicate. Set a surcharge per item."
        count={draft.specialItems.reduce((a, x) => a + x.qty, 0)}
        summary={picked(draft.specialItems)}
        open={open.has(SPECIAL)}
        onToggle={() => toggle(SPECIAL)}
      >
        <ul className="m-0 list-none p-0">
          {SPECIAL_ITEMS.map((item) => {
            const s = special(item);
            return (
              <li key={item} className="grid min-h-12 grid-cols-[minmax(0,1fr)_auto_8.5rem] items-center gap-3 border-b border-crm-border py-1.5">
                <span className={cx("truncate text-[13.5px]", s?.qty ? "text-crm-ink" : "text-crm-ink-600")}>{item}</span>
                <Stepper label={item} value={s?.qty ?? 0} max={99} onChange={(v) => setSpecial(item, { qty: v })} />
                <NumInput aria-label={`${item} price each`} prefix="$" suffix="each" value={s?.price ?? 0} onChange={(v) => setSpecial(item, { price: v })} />
              </li>
            );
          })}
        </ul>
      </Collapsible>

      <OtherItems draft={draft} set={set} open={open.has(OTHER)} onToggle={() => toggle(OTHER)} />
    </>
  );
}

/** Items not in the catalogue: type one, set qty and price, press Add. Repeat for each. */
function OtherItems({ draft, set, open, onToggle }: StepProps & { open: boolean; onToggle: () => void }) {
  const [item, setItem] = useState("");
  const [qty, setQty] = useState(1);
  const [price, setPrice] = useState(0);
  // Remount the price box after Add so it clears.
  const [entryKey, setEntryKey] = useState(0);
  const full = draft.otherItems.length >= LIMITS.otherItems;
  const canAdd = item.trim().length > 0 && !full;

  function add() {
    if (!canAdd) return;
    set((d) => ({ ...d, otherItems: [...d.otherItems, { item: item.trim(), qty, price }] }));
    setItem("");
    setQty(1);
    setPrice(0);
    setEntryKey((k) => k + 1);
  }
  const setLine = (i: number, patch: Partial<QuoteDraft["otherItems"][number]>) =>
    set((d) => ({ ...d, otherItems: d.otherItems.map((x, j) => (j === i ? { ...x, ...patch } : x)) }));

  return (
    <Collapsible
      title="Other items"
      hint="Anything not listed above. Add each one with its own price."
      count={draft.otherItems.reduce((a, x) => a + x.qty, 0)}
      summary={picked(draft.otherItems)}
      open={open}
      onToggle={onToggle}
    >
      {draft.otherItems.length > 0 && (
        <ul className="m-0 mb-4 list-none p-0">
          {draft.otherItems.map((x, i) => (
            <li key={i} className="grid min-h-12 grid-cols-[minmax(0,1fr)_auto_8.5rem_5.5rem_2rem] items-center gap-3 border-b border-crm-border py-1.5">
              <TextInput aria-label={`Other item ${i + 1}`} value={x.item} onChange={(e) => setLine(i, { item: e.target.value })} />
              <Stepper label={x.item || "items"} value={x.qty} min={1} onChange={(n) => setLine(i, { qty: n })} />
              <NumInput aria-label={`${x.item} price each`} prefix="$" suffix="each" value={x.price} onChange={(n) => setLine(i, { price: n })} />
              <span className="text-right text-[13px] font-medium tabular-nums text-crm-ink">{audCents(x.qty * x.price)}</span>
              <IconBtn icon="trash" label={`Remove ${x.item}`} onClick={() => set((d) => ({ ...d, otherItems: d.otherItems.filter((_, j) => j !== i) }))} />
            </li>
          ))}
        </ul>
      )}

      <div className="grid items-end gap-3 rounded-xl bg-crm-hover p-3 ring-1 ring-crm-border sm:grid-cols-[minmax(0,1fr)_auto_8.5rem_auto]">
        <Field label="Item">
          {(id) => (
            <TextInput
              id={id}
              value={item}
              maxLength={200}
              onChange={(e) => setItem(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  add();
                }
              }}
              placeholder="e.g. Outdoor heater, kayak, dog kennel"
            />
          )}
        </Field>
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-crm-ink">Qty</span>
          <Stepper label="quantity" value={qty} min={1} onChange={setQty} />
        </div>
        <Field label="Price each">{(id) => <NumInput key={entryKey} id={id} prefix="$" value={price} onChange={setPrice} />}</Field>
        <Btn icon="plus" disabled={!canAdd} onClick={add} className="h-9">
          Add
        </Btn>
      </div>
      {full && <p className="m-0 mt-2 text-[12.5px] text-crm-ink-400">Limit of {LIMITS.otherItems} other items reached.</p>}
    </Collapsible>
  );
}

/* ─────────────── 3 · Labour ─────────────── */

export function LabourStep({ draft, set }: StepProps) {
  const l = draft.labour;
  const setL = (patch: Partial<QuoteDraft["labour"]>) => set((d) => ({ ...d, labour: { ...d.labour, ...patch } }));
  const people = l.crew + (l.driverIncluded ? 0 : l.trucks);
  const b = labourBreakdown(l);
  return (
    <>
      <Block title="Crew" hint={`${people} ${people === 1 ? "person" : "people"} on the day.`}>
        <div className="flex flex-col gap-4">
          <Row label="Crew members">
            <Stepper label="crew members" value={l.crew} min={1} max={50} onChange={(n) => setL({ crew: n })} />
          </Row>
          <Row label="Driver">
            <Segmented
              label="Driver"
              value={l.driverIncluded ? "in" : "extra"}
              onChange={(v) => setL({ driverIncluded: v === "in" })}
              items={[
                { id: "in", label: "Included in crew" },
                { id: "extra", label: "Extra, per truck" },
              ]}
            />
          </Row>
        </div>
      </Block>

      <Block title="Trucks">
        <div className="flex flex-col gap-4">
          <Row label="Truck size">
            <Select aria-label="Truck size" value={l.truckSize} onChange={(e) => setL({ truckSize: e.target.value })} className="w-44">
              {/* A size saved before the list changed stays visible until replaced. */}
              {!(TRUCK_SIZES as readonly string[]).includes(l.truckSize) && <option value={l.truckSize}>{l.truckSize}</option>}
              {TRUCK_SIZES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </Row>
          <Row label="Number of trucks">
            <Stepper label="trucks" value={l.trucks} min={1} max={20} onChange={(n) => setL({ trucks: n })} />
          </Row>
        </div>
      </Block>

      <Block title="Moving labour" action={<span className="text-[14px] font-semibold tabular-nums text-crm-ink">{audCents(b.moving)}</span>}>
        <Segmented
          label="Labour pricing"
          value={l.pricing}
          onChange={(v) => setL({ pricing: v })}
          items={[
            { id: "hourly", label: "Hourly" },
            { id: "fixed", label: "Fixed price" },
          ]}
        />
        {l.pricing === "hourly" ? (
          <>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Hourly rate (whole team)">{(id) => <NumInput id={id} prefix="$" suffix="/ hr" value={l.hourlyRate} onChange={(n) => setL({ hourlyRate: n })} />}</Field>
              <Field label="Est. job hours">{(id) => <NumInput id={id} step="0.5" suffix="hrs" value={l.hours} onChange={(n) => setL({ hours: n })} />}</Field>
              <Field label="Call-out (depot travel)">{(id) => <NumInput id={id} step="0.25" suffix="hrs" value={l.callOutHours} onChange={(n) => setL({ callOutHours: n })} />}</Field>
              <Field label="Minimum hours">{(id) => <NumInput id={id} step="0.5" suffix="hrs" value={l.minHours} onChange={(n) => setL({ minHours: n })} />}</Field>
            </div>
            <p className="m-0 mt-4 rounded-lg bg-crm-hover px-3 py-2.5 text-[13px] tabular-nums text-crm-ink-600">
              {hoursLabel(l.hours)} job + {hoursLabel(l.callOutHours)} call-out
              {b.minApplied ? ` = ${hoursLabel(b.workedHours)}, minimum ${hoursLabel(b.billableHours)} applies` : ` = ${hoursLabel(b.billableHours)}`} × {audCents(l.hourlyRate)}/hr ={" "}
              <span className="font-medium text-crm-ink">{audCents(b.moving)}</span>
            </p>
          </>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Fixed labour price">{(id) => <NumInput id={id} prefix="$" value={l.fixedPrice} onChange={(n) => setL({ fixedPrice: n })} />}</Field>
          </div>
        )}
      </Block>

      <Block title="Packing service" hint="Charged separately from the move." action={l.packing ? <span className="text-[14px] font-semibold tabular-nums text-crm-ink">{audCents(b.packing)}</span> : undefined}>
        <label className="flex cursor-pointer items-start gap-3 rounded-xl p-4 ring-1 ring-crm-border has-[:checked]:ring-crm-ink">
          <input type="checkbox" checked={l.packing} onChange={(e) => setL({ packing: e.target.checked })} className="mt-0.5 size-4 cursor-pointer accent-crm-ink" />
          <span>
            <span className="block text-[14px] font-medium text-crm-ink">Client wants full packing and moving</span>
            <span className="block text-[12.5px] text-crm-ink-400">
              {draft.move.packingHelp ? `Customer said: ${draft.move.packingHelp}` : "Tick to add packing hours to this quote."}
            </span>
          </span>
        </label>
        {l.packing && (
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Field label="Packing hours">{(id) => <NumInput id={id} step="0.5" suffix="hrs" value={l.packingHours} onChange={(n) => setL({ packingHours: n })} />}</Field>
            <Field label="Packing rate">{(id) => <NumInput id={id} prefix="$" suffix="/ hr" value={l.packingRate} onChange={(n) => setL({ packingRate: n })} />}</Field>
          </div>
        )}
      </Block>

      <Block title="Extra fees">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Stairs fee">{(id) => <NumInput id={id} prefix="$" value={l.stairsFee} onChange={(n) => setL({ stairsFee: n })} />}</Field>
          <Field label="Heavy item fee">{(id) => <NumInput id={id} prefix="$" value={l.heavyItemFee} onChange={(n) => setL({ heavyItemFee: n })} />}</Field>
        </div>
        {(draft.move.pickupAccess || draft.move.dropoffAccess) && (
          <p className="m-0 mt-3 text-[12.5px] text-crm-ink-400">
            Access: pickup {draft.move.pickupAccess || "not given"} · drop-off {draft.move.dropoffAccess || "not given"}
          </p>
        )}
      </Block>

      <Block title="Labour charges" action={<span className="text-[16px] font-semibold tabular-nums text-crm-ink">{audCents(b.total)}</span>}>
        <dl className="m-0 grid grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 text-[13px]">
          <dt className="text-crm-ink-400">Moving labour{l.pricing === "hourly" ? ` (${hoursLabel(b.billableHours)})` : " (fixed)"}</dt>
          <dd className="m-0 text-right tabular-nums text-crm-ink">{audCents(b.moving)}</dd>
          {l.packing && (
            <>
              <dt className="text-crm-ink-400">Packing service ({hoursLabel(l.packingHours)})</dt>
              <dd className="m-0 text-right tabular-nums text-crm-ink">{audCents(b.packing)}</dd>
            </>
          )}
          <dt className="text-crm-ink-400">Stairs fee</dt>
          <dd className="m-0 text-right tabular-nums text-crm-ink">{audCents(b.stairs)}</dd>
          <dt className="text-crm-ink-400">Heavy item fee</dt>
          <dd className="m-0 text-right tabular-nums text-crm-ink">{audCents(b.heavy)}</dd>
        </dl>
      </Block>
    </>
  );
}

const hoursLabel = (n: number) => `${Math.round(n * 100) / 100} ${n === 1 ? "hr" : "hrs"}`;

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <span className="text-[13.5px] text-crm-ink">{label}</span>
      {children}
    </div>
  );
}

/* ─────────────── 4 · Storage ─────────────── */

export function StorageStep({ draft, set }: StepProps) {
  const s = draft.storage;
  const setS = (patch: Partial<QuoteDraft["storage"]>) => set((d) => ({ ...d, storage: { ...d.storage, ...patch } }));
  return (
    <Block title="Storage" hint="Optional." action={s.required ? <span className="text-[14px] font-semibold tabular-nums text-crm-ink">{audCents(storageTotal(s))}</span> : undefined}>
      <label className="flex cursor-pointer items-start gap-3 rounded-xl p-4 ring-1 ring-crm-border has-[:checked]:ring-crm-ink">
        <input type="checkbox" checked={s.required} onChange={(e) => setS({ required: e.target.checked })} className="mt-0.5 size-4 cursor-pointer accent-crm-ink" />
        <span>
          <span className="block text-[14px] font-medium text-crm-ink">Client wants storage</span>
          <span className="block text-[12.5px] text-crm-ink-400">Tick to add storage pricing to this quote.</span>
        </span>
      </label>
      {s.required && (
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Field label="Unit size" className="sm:col-span-2">
            {(id) => <TextInput id={id} value={s.size} onChange={(e) => setS({ size: e.target.value })} placeholder="e.g. 3 × 3 m unit, 2 storage modules" />}
          </Field>
          <Field label="Duration">{(id) => <NumInput id={id} step="1" suffix="weeks" value={s.weeks} onChange={(n) => setS({ weeks: Math.round(n) })} />}</Field>
          <Field label="Weekly rate">{(id) => <NumInput id={id} prefix="$" suffix="/ week" value={s.weeklyRate} onChange={(n) => setS({ weeklyRate: n })} />}</Field>
          <Field label="Handling / transfer fee">{(id) => <NumInput id={id} prefix="$" value={s.handlingFee} onChange={(n) => setS({ handlingFee: n })} />}</Field>
        </div>
      )}
    </Block>
  );
}

/* ─────────────── 5 · Final ─────────────── */

/** The whole quotation, every price editable in place. */
export function FinalStep({ draft, set, totals, number }: StepProps & { totals: QuoteTotals; number: number | null }) {
  const m = draft.move;
  const l = draft.labour;
  const s = draft.storage;
  const f = draft.final;
  const setF = (patch: Partial<QuoteDraft["final"]>) => set((d) => ({ ...d, final: { ...d.final, ...patch } }));
  const lb = labourBreakdown(l);
  const setL = (patch: Partial<QuoteDraft["labour"]>) => set((d) => ({ ...d, labour: { ...d.labour, ...patch } }));
  const setS = (patch: Partial<QuoteDraft["storage"]>) => set((d) => ({ ...d, storage: { ...d.storage, ...patch } }));
  const items = draft.inventory.reduce((a, i) => a + i.qty, 0);
  const people = l.crew + (l.driverIncluded ? 0 : l.trucks);

  return (
    <div className="rounded-xl ring-1 ring-crm-border">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-crm-border p-5">
        <div>
          <div className="text-[12px] font-medium text-crm-ink-400">Quotation{number !== null ? ` #${number}` : " (unsaved)"}</div>
          <div className="mt-1 text-[18px] font-semibold tracking-tight text-crm-ink">{m.customerName || "Customer"}</div>
          <div className="text-[13px] text-crm-ink-400">{[m.phone, m.email].filter(Boolean).join(" · ")}</div>
        </div>
        <dl className="m-0 grid grid-cols-[auto_auto] gap-x-4 gap-y-1 text-[13px]">
          <dt className="text-crm-ink-400">Move date</dt>
          <dd className="m-0 text-crm-ink">{m.moveDate ? moveDateLabel(m.moveDate) : "—"}</dd>
          <dt className="text-crm-ink-400">Arrival</dt>
          <dd className="m-0 text-crm-ink">{m.arrivalWindow}</dd>
        </dl>
      </div>

      {/* Route + scope */}
      <div className="grid gap-4 border-b border-crm-border p-5 text-[13px] sm:grid-cols-2">
        <div>
          <div className="text-crm-ink-400">Route</div>
          <ol className="m-0 mt-1 list-none p-0 text-crm-ink">
            <li>{m.movingFrom || "—"}</li>
            {draft.extraStops.map((st, i) => (
              <li key={i} className="text-crm-ink-600">
                ↳ {st.suburb || `Stop ${i + 1}`}
              </li>
            ))}
            <li>→ {m.movingTo || "—"}</li>
          </ol>
        </div>
        <div>
          <div className="text-crm-ink-400">Scope</div>
          <p className="m-0 mt-1 text-crm-ink">
            {people} movers · {l.trucks} × {l.truckSize} truck{l.trucks > 1 ? "s" : ""}
            <br />
            {items} inventory item{items === 1 ? "" : "s"}
            {draft.specialItems.length ? ` · ${draft.specialItems.reduce((a, x) => a + x.qty, 0)} special` : ""}
            {draft.otherItems.length ? ` · ${draft.otherItems.reduce((a, x) => a + x.qty, 0)} other` : ""}
            {s.required ? " · storage" : ""}
          </p>
        </div>
      </div>

      {/* Price lines */}
      <ul className="m-0 list-none px-5 py-2">
        <Line label="Base price" hint="Your starting price for this move.">
          <NumInput aria-label="Base price" prefix="$" value={f.basePrice} onChange={(n) => setF({ basePrice: n })} className="w-36" />
        </Line>
        <Line
          label="Moving labour"
          hint={
            l.pricing === "hourly"
              ? `${hoursLabel(l.hours)} job + ${hoursLabel(l.callOutHours)} call-out${lb.minApplied ? ` (min ${hoursLabel(lb.billableHours)})` : ""} × ${audCents(l.hourlyRate)}/hr`
              : "Fixed"
          }
          amount={lb.moving}
        >
          {l.pricing === "hourly" ? (
            <span className="flex flex-wrap gap-2">
              <NumInput aria-label="Hourly rate" prefix="$" suffix="/hr" value={l.hourlyRate} onChange={(n) => setL({ hourlyRate: n })} className="w-32" />
              <NumInput aria-label="Est. job hours" step="0.5" suffix="job" value={l.hours} onChange={(n) => setL({ hours: n })} className="w-24" />
              <NumInput aria-label="Call-out hours" step="0.25" suffix="call-out" value={l.callOutHours} onChange={(n) => setL({ callOutHours: n })} className="w-32" />
            </span>
          ) : (
            <NumInput aria-label="Fixed labour price" prefix="$" value={l.fixedPrice} onChange={(n) => setL({ fixedPrice: n })} className="w-36" />
          )}
        </Line>
        {l.packing && (
          <Line label="Packing service" hint={`${hoursLabel(l.packingHours)} × ${audCents(l.packingRate)}/hr`} amount={lb.packing}>
            <span className="flex gap-2">
              <NumInput aria-label="Packing rate" prefix="$" suffix="/hr" value={l.packingRate} onChange={(n) => setL({ packingRate: n })} className="w-32" />
              <NumInput aria-label="Packing hours" step="0.5" suffix="hrs" value={l.packingHours} onChange={(n) => setL({ packingHours: n })} className="w-24" />
            </span>
          </Line>
        )}
        <Line label="Stairs fee" hint="Labour charge">
          <NumInput aria-label="Stairs fee" prefix="$" value={l.stairsFee} onChange={(n) => setL({ stairsFee: n })} className="w-36" />
        </Line>
        <Line label="Heavy item fee" hint="Labour charge">
          <NumInput aria-label="Heavy item fee" prefix="$" value={l.heavyItemFee} onChange={(n) => setL({ heavyItemFee: n })} className="w-36" />
        </Line>
        {draft.extraStops.map((st, i) => (
          <Line key={`stop-${i}`} label={`Extra stop · ${st.suburb || `Stop ${i + 1}`}`}>
            <NumInput
              aria-label={`Extra stop ${i + 1} price`}
              prefix="$"
              value={st.price}
              onChange={(n) => set((d) => ({ ...d, extraStops: d.extraStops.map((x, j) => (j === i ? { ...x, price: n } : x)) }))}
              className="w-36"
            />
          </Line>
        ))}
        {draft.specialItems
          .filter((x) => x.qty > 0)
          .map((x) => (
            <Line key={x.item} label={`${x.item} × ${x.qty}`} amount={x.qty * x.price}>
              <NumInput
                aria-label={`${x.item} price each`}
                prefix="$"
                suffix="each"
                value={x.price}
                onChange={(n) => set((d) => ({ ...d, specialItems: d.specialItems.map((y) => (y.item === x.item ? { ...y, price: n } : y)) }))}
                className="w-36"
              />
            </Line>
          ))}
        {draft.otherItems.map((x, i) => (
          <Line key={`other-${i}`} label={`${x.item} × ${x.qty}`} hint="Other item" amount={x.qty * x.price}>
            <NumInput
              aria-label={`${x.item} price each`}
              prefix="$"
              suffix="each"
              value={x.price}
              onChange={(n) => set((d) => ({ ...d, otherItems: d.otherItems.map((y, j) => (j === i ? { ...y, price: n } : y)) }))}
              className="w-36"
            />
          </Line>
        ))}
        {s.required && (
          <Line label={`Storage${s.size ? ` · ${s.size}` : ""}`} hint={`${s.weeks} weeks × ${audCents(s.weeklyRate)} + ${audCents(s.handlingFee)} handling`} amount={totals.storage}>
            <span className="flex gap-2">
              <NumInput aria-label="Weekly storage rate" prefix="$" suffix="/wk" value={s.weeklyRate} onChange={(n) => setS({ weeklyRate: n })} className="w-28" />
              <NumInput aria-label="Storage weeks" step="1" suffix="wks" value={s.weeks} onChange={(n) => setS({ weeks: Math.round(n) })} className="w-24" />
              <NumInput aria-label="Handling fee" prefix="$" value={s.handlingFee} onChange={(n) => setS({ handlingFee: n })} className="w-28" />
            </span>
          </Line>
        )}
        <Line label="Discount">
          <NumInput aria-label="Discount" prefix="−$" value={f.discount} onChange={(n) => setF({ discount: n })} className="w-36" />
        </Line>
      </ul>

      {/* Totals */}
      <div className="border-t border-crm-border bg-crm-hover p-5">
        <dl className="m-0 ms-auto grid max-w-md grid-cols-[1fr_auto] items-center gap-x-6 gap-y-2 text-[13px]">
          <dt className="text-crm-ink-400">Subtotal</dt>
          <dd className="m-0 text-right tabular-nums text-crm-ink">{audCents(totals.subtotal)}</dd>
          {totals.discount > 0 && (
            <>
              <dt className="text-crm-ink-400">Discount</dt>
              <dd className="m-0 text-right tabular-nums text-crm-ink">−{audCents(totals.discount)}</dd>
            </>
          )}
          <dt className="flex items-center gap-2 text-crm-ink-400">
            Platform fee
            <NumInput aria-label="Platform fee percent" step="0.5" suffix="%" value={f.platformFeePercent} onChange={(n) => setF({ platformFeePercent: Math.min(100, n) })} className="h-8 w-20" />
          </dt>
          <dd className="m-0 text-right tabular-nums text-crm-ink">{audCents(totals.platformFee)}</dd>
          <dt className="border-t border-crm-border pt-2 text-[14px] font-medium text-crm-ink">Total</dt>
          <dd className="m-0 border-t border-crm-border pt-2 text-right text-[18px] font-semibold tabular-nums text-crm-ink">{audCents(totals.total)}</dd>
        </dl>
      </div>

      {/* Deposit */}
      <div className="border-t border-crm-border p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <div className="text-[13.5px] font-medium text-crm-ink">Deposit</div>
            <p className="m-0 text-[12.5px] text-crm-ink-400">Paid by the customer before movers are sent to the pickup.</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <NumInput aria-label="Deposit amount" prefix="$" value={f.deposit} onChange={(n) => setF({ deposit: n })} className="w-36" />
              {[10, 20, 25, 50].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setF({ deposit: Math.round((totals.total * pct) / 100) })}
                  className={cx("h-8 cursor-pointer rounded-lg px-2.5 text-[12.5px] text-crm-ink-600 ring-1 ring-crm-border hover:bg-crm-fill hover:text-crm-ink", press, focusRing)}
                >
                  {pct}%
                </button>
              ))}
            </div>
            {f.deposit > totals.total && totals.total > 0 && <p className="m-0 mt-1.5 text-[12.5px] text-crm-amber-fg">More than the total. The deposit is capped at {audCents(totals.total)}.</p>}
          </div>
          <dl className="m-0 grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-[13px]">
            <dt className="text-crm-ink-400">Deposit due now</dt>
            <dd className="m-0 text-right font-medium tabular-nums text-crm-ink">{audCents(totals.deposit)}</dd>
            <dt className="text-crm-ink-400">Balance on the day</dt>
            <dd className="m-0 text-right font-medium tabular-nums text-crm-ink">{audCents(totals.balance)}</dd>
          </dl>
        </div>
      </div>

      <div className="grid gap-4 border-t border-crm-border p-5 sm:grid-cols-[10rem_minmax(0,1fr)]">
        <Field label="Valid for">{(id) => <NumInput id={id} step="1" suffix="days" value={f.validDays} onChange={(n) => setF({ validDays: Math.round(n) })} />}</Field>
        <Field label="Notes for the customer">{(id) => <TextArea id={id} value={f.notes} onChange={(e) => setF({ notes: e.target.value })} placeholder="Inclusions, terms, payment details…" />}</Field>
      </div>
    </div>
  );
}

function Line({ label, hint, amount, children }: { label: string; hint?: string; amount?: number; children: ReactNode }) {
  return (
    <li className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-crm-border py-2.5 last:border-b-0">
      <span className="min-w-0">
        <span className="block text-[13.5px] text-crm-ink">{label}</span>
        {hint && <span className="block max-w-md truncate text-[12px] text-crm-ink-400">{hint}</span>}
      </span>
      <span className="flex items-center gap-3">
        {children}
        {amount !== undefined && <span className="w-24 text-right text-[13.5px] font-medium tabular-nums text-crm-ink">{audCents(amount)}</span>}
      </span>
    </li>
  );
}
