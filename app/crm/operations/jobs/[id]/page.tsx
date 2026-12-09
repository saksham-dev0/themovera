"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import type { Id } from "@/convex/_generated/dataModel";
import { PageHeader } from "@/components/crm/CrmShell";
import { useCan, useSession } from "@/components/crm/session";
import { Icon } from "@/components/crm/icons";
import { Btn, Chip, Field, Loading, Modal, Notice, NumberInput, Panel, SelectInput, Segmented, TextArea, TextInput, errorText, metaChip, panelLink } from "@/components/crm/ui";
import { InvoicePreview } from "@/components/crm/billing/InvoicePreview";
import {
  DEDUCTION_PRESETS,
  EXPENSE_PRESETS,
  FEE_PRESETS,
  MATERIAL_PRESETS,
  PAYMENT_METHODS,
  RESOURCE_KINDS,
  invoiceStatusMeta,
  jobStatusMeta,
  payoutStatusMeta,
  slotMeta,
} from "@/lib/crm/constants";
import { money, shortDate } from "@/lib/crm/format";
import { useClock } from "@/lib/crm/useClock";
import {
  computeInvoice,
  deductionsTotal,
  payoutGross,
  payoutNet,
  reimbursementsFor,
  type Deduction,
  type InvoiceExpense,
  type InvoiceLine,
  type InvoicePayment,
  type Timesheet,
} from "@/convex/crm/invoiceMath";
import { round2 } from "@/convex/crm/quoteMath";

type Sheet = NonNullable<FunctionReturnType<typeof api.crm.billing.jobSheet>>;

type Form = {
  customerEmail: string;
  pricingType: "hourly" | "fixed";
  hourlyRate: number;
  fixedPrice: number;
  timesheet: Timesheet;
  calloutFee: number;
  fuelLevy: number;
  lines: InvoiceLine[];
  expenses: InvoiceExpense[];
  discount: number;
  includeGst: boolean;
  payments: InvoicePayment[];
  dueDays: number;
  notes: string;
};

type Quote = {
  resourceId: Id<"resources">;
  rateType: "hourly" | "fixed";
  rate: number;
  quotedHours: number;
  actualHours?: number;
  deductions: Deduction[];
  notes: string;
  status: "quoted" | "approved" | "paid" | "void" | "new";
};

export default function JobSheetPage() {
  const { id } = useParams<{ id: string }>();
  const { token } = useSession();
  const sheet = useQuery(api.crm.billing.jobSheet, { token, jobId: id as Id<"jobs"> });
  if (sheet === undefined) return <Loading />;
  if (sheet === null) return <div className="py-16 text-center text-sm text-crm-ink-600">Job not found.</div>;
  // Re-mount the editor when the invoice changes state so the form reloads from the server.
  return <Editor key={`${sheet.invoice?._id ?? "new"}:${sheet.invoice?.status ?? ""}`} sheet={sheet} />;
}

function formFrom(sheet: Sheet): Form {
  const src = sheet.invoice ?? sheet.defaults;
  return {
    customerEmail: sheet.invoice?.customerEmail ?? sheet.lead?.email ?? "",
    pricingType: src.pricingType,
    hourlyRate: src.hourlyRate,
    fixedPrice: src.fixedPrice,
    timesheet: { ...src.timesheet },
    calloutFee: src.calloutFee,
    fuelLevy: src.fuelLevy,
    lines: src.lines.map((l) => ({ ...l })),
    expenses: src.expenses.map((e) => ({ ...e })),
    discount: src.discount,
    includeGst: src.includeGst,
    payments: src.payments.map((p) => ({ ...p })),
    dueDays: src.dueDays,
    notes: src.notes,
  };
}

function quotesFrom(sheet: Sheet): Quote[] {
  const rows: Quote[] = sheet.payouts
    .filter((p) => p.resourceId)
    .map((p) => ({
      resourceId: p.resourceId!,
      rateType: p.rateType,
      rate: p.rate,
      quotedHours: p.quotedHours,
      actualHours: p.actualHours,
      deductions: p.deductions.map((d) => ({ ...d })),
      notes: p.description,
      status: p.status,
    }));
  for (const a of sheet.assignees) {
    if (a.onJob && !rows.some((r) => r.resourceId === a._id)) {
      rows.push({ resourceId: a._id, rateType: "hourly", rate: a.hourlyCost, quotedHours: sheet.job.estimatedHours, deductions: [], notes: "", status: "new" });
    }
  }
  return rows;
}

function Editor({ sheet }: { sheet: Sheet }) {
  const { token } = useSession();
  const can = useCan();
  const { today, now } = useClock(30);
  const resources = useQuery(api.crm.operations.listResources, { token });
  const saveInvoice = useMutation(api.crm.billing.saveInvoice);
  const saveSubQuotes = useMutation(api.crm.billing.saveSubQuotes);
  const issueInvoice = useMutation(api.crm.billing.issueInvoice);
  const reopenInvoice = useMutation(api.crm.billing.reopenInvoice);
  const voidInvoice = useMutation(api.crm.billing.voidInvoice);
  const recordPayment = useMutation(api.crm.billing.recordPayment);

  const [form, setForm] = useState<Form>(() => formFrom(sheet));
  const [quotes, setQuotes] = useState<Quote[]>(() => quotesFrom(sheet));
  const [dirty, setDirty] = useState(false);
  const [quotesDirty, setQuotesDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [confirm, setConfirm] = useState<null | "issue" | "void" | "reopen">(null);
  const [payment, setPayment] = useState<InvoicePayment | null>(null);

  const { job, invoice, lead } = sheet;
  const editable = can("operations");
  const locked = !!invoice && invoice.status !== "draft";
  const t = computeInvoice(form);
  const nameOf = new Map(sheet.assignees.map((a) => [a._id as string, a.name]));
  for (const r of resources ?? []) nameOf.set(r._id, r.name);

  const quoteNet = (q: Quote) => payoutNet({ ...q, reimbursements: reimbursementsFor(form.expenses, q.resourceId), actualHours: q.actualHours });
  const payoutCost = round2(quotes.filter((q) => q.status !== "void").reduce((s, q) => s + quoteNet(q), 0));
  const companyExpenses = round2(form.expenses.filter((e) => !e.paidByResourceId).reduce((s, e) => s + e.amount, 0));
  const cost = round2(payoutCost + companyExpenses);
  const margin = round2(t.net - cost);
  const marginPct = t.net > 0 ? Math.round((margin / t.net) * 100) : null;

  function patch(p: Partial<Form>) {
    setForm((f) => ({ ...f, ...p }));
    setDirty(true);
  }
  function patchTs(p: Partial<Timesheet>) {
    setForm((f) => ({ ...f, timesheet: { ...f.timesheet, ...p } }));
    setDirty(true);
  }
  function patchQuote(i: number, p: Partial<Quote>) {
    setQuotes((qs) => qs.map((q, j) => (j === i ? { ...q, ...p } : q)));
    setQuotesDirty(true);
  }

  async function run(fn: () => Promise<unknown>, ok?: string) {
    setBusy(true);
    setErr(null);
    setNotice(null);
    try {
      await fn();
      if (ok) setNotice(ok);
      return true;
    } catch (e) {
      setErr(errorText(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  const saveDraft = async () => {
    const invoiceId = await saveInvoice({ token, jobId: job._id, ...form });
    setDirty(false);
    return invoiceId;
  };
  const saveQuotes = () =>
    saveSubQuotes({
      token,
      jobId: job._id,
      quotes: quotes
        .filter((q) => q.status !== "void")
        .map((q) => ({
          resourceId: q.resourceId,
          rateType: q.rateType,
          rate: q.rate,
          quotedHours: q.quotedHours,
          ...(q.actualHours !== undefined ? { actualHours: q.actualHours } : {}),
          deductions: q.deductions,
          notes: q.notes,
        })),
    }).then(() => setQuotesDirty(false));

  async function saveAll() {
    await run(async () => {
      if (!locked) await saveDraft();
      if (quotesDirty || quotes.some((q) => q.status === "new")) await saveQuotes();
    }, locked ? "Sub-contractor quotes saved." : "Job sheet saved as a draft invoice.");
  }

  function print() {
    setPreview(true);
    window.setTimeout(() => {
      document.body.classList.add("printing-quote");
      window.print();
      document.body.classList.remove("printing-quote");
    }, 50);
  }

  const status = invoice ? invoiceStatusMeta(invoice.status) : null;
  const slot = slotMeta(job.timeSlot);
  const otherResources = (resources ?? []).filter((r) => !quotes.some((q) => q.resourceId === r._id));
  const tsOk = form.pricingType === "fixed" || t.elapsedHours > 0;

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            Job sheet · {job.customerName}
            {status && <Chip className={status.chip}>{invoice?.number ? `INV-${invoice.number} · ` : ""}{status.label}</Chip>}
          </span>
        }
        sub={`${shortDate(job.date)} · ${slot.label} · ${job.crewSize} crew · ${job.trucks} × ${job.truckSize || "truck"}${lead?.reference ? ` · #${lead.reference}` : ""}`}
        actions={
          <Link href="/crm/operations?tab=billing" className={panelLink}>
            <Icon name="arrowLeft" size={14} />
            Job sheets & invoices
          </Link>
        }
      />
      {locked && (
        <Notice tone="info">
          This invoice is {invoice?.status === "paid" ? "paid" : "issued"} and locked. Sub-contractor quotes and deductions can still be adjusted; reopen the
          invoice to change hours or charges.
        </Notice>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-4">
          {/* Job */}
          <Panel title="Job" sub={<Chip className={jobStatusMeta(job.status).chip}>{jobStatusMeta(job.status).label}</Chip>}>
            <dl className="m-0 grid grid-cols-1 gap-3 text-[13px] sm:grid-cols-3">
              <Info k="Customer" v={<>{job.customerName}<div className="text-xs text-crm-ink-600">{job.customerPhone}</div></>} />
              <Info k="From" v={job.pickupAddress || "—"} />
              <Info k="To" v={job.dropoffAddress || "—"} />
              <Info k="Booked window" v={`${job.startTime ?? slot.window} · est. ${job.estimatedHours} h`} />
              <Info k="Crew assigned" v={job.assigneeIds.map((id) => nameOf.get(id) ?? "—").join(", ") || "Nobody"} />
              <Info k="Accepted quote" v={sheet.estimate ? `Q-${sheet.estimate.number} · ${money(sheet.estimate.total)}` : "None"} />
            </dl>
          </Panel>

          {/* Sub-contractor quotes */}
          <Panel
            title="Sub-contractor & crew quotes"
            sub="What each payee charges us for this job — becomes their payout in Accounts once the invoice is issued"
            actions={
              editable &&
              otherResources.length > 0 && (
                <SelectInput
                  size="sm"
                  value=""
                  aria-label="Add payee"
                  className="w-48"
                  onChange={(e) => {
                    const r = resources?.find((x) => x._id === e.target.value);
                    if (!r) return;
                    setQuotes((qs) => [...qs, { resourceId: r._id, rateType: "hourly", rate: r.hourlyCost ?? 0, quotedHours: job.estimatedHours, deductions: [], notes: "", status: "new" }]);
                    setQuotesDirty(true);
                  }}
                >
                  <option value="">+ Add payee…</option>
                  {otherResources.map((r) => (
                    <option key={r._id} value={r._id}>
                      {r.name} ({RESOURCE_KINDS.find((k) => k.id === r.kind)?.label})
                    </option>
                  ))}
                </SelectInput>
              )
            }
          >
            {quotes.length === 0 ? (
              <p className="m-0 text-[13px] text-crm-ink-600">No crew on this job yet. Assign a trucker or sub-contractor from the dispatch board, or add a payee.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {quotes.map((q, i) => {
                  if (q.status === "void") return null;
                  const paid = q.status === "paid";
                  const reimb = reimbursementsFor(form.expenses, q.resourceId);
                  const gross = payoutGross(q);
                  const st = q.status === "new" ? null : payoutStatusMeta(q.status);
                  return (
                    <fieldset key={q.resourceId} disabled={!editable || paid} className="m-0 min-w-0 rounded-lg border border-crm-border p-3">
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-crm-ink">{nameOf.get(q.resourceId) ?? "Removed"}</span>
                        {st ? <Chip className={st.chip}>{st.label}</Chip> : <Chip className={metaChip}>Not saved</Chip>}
                        <span className="ml-auto text-[13px] text-crm-ink-600">
                          Net payout <b className="tabular-nums text-crm-ink">{money(quoteNet(q), true)}</b>
                        </span>
                        {!paid && editable && (
                          <button
                            type="button"
                            className="grid h-7 w-7 cursor-pointer place-items-center rounded-md text-crm-ink-400 hover:bg-crm-red-bg hover:text-crm-red-fg"
                            aria-label="Remove payee"
                            onClick={() => patchQuote(i, { status: "void" })}
                          >
                            <Icon name="trash" size={14} />
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <Field label="Quote type">
                          {(id) => (
                            <SelectInput id={id} value={q.rateType} onChange={(e) => patchQuote(i, { rateType: e.target.value as Quote["rateType"] })}>
                              <option value="hourly">Hourly rate</option>
                              <option value="fixed">Fixed price</option>
                            </SelectInput>
                          )}
                        </Field>
                        <Field label={q.rateType === "hourly" ? "Rate / hr" : "Job price"}>
                          {(id) => <NumberInput id={id} prefix="$" value={q.rate} onChange={(n) => patchQuote(i, { rate: n })} />}
                        </Field>
                        {q.rateType === "hourly" && (
                          <>
                            <Field label="Quoted hours">{(id) => <NumberInput id={id} step={0.5} value={q.quotedHours} onChange={(n) => patchQuote(i, { quotedHours: n })} />}</Field>
                            <Field label="Actual hours" hint={`Blank = billable ${t.billableHours} h`}>
                              {(id) => (
                                <TextInput
                                  id={id}
                                  type="number"
                                  step={0.25}
                                  min={0}
                                  value={q.actualHours ?? ""}
                                  placeholder={String(t.billableHours)}
                                  onChange={(e) => patchQuote(i, { actualHours: e.target.value === "" ? undefined : Number(e.target.value) })}
                                />
                              )}
                            </Field>
                          </>
                        )}
                      </div>
                      <div className="mt-3 flex flex-col gap-2">
                        {q.deductions.map((d, k) => (
                          <div key={k} className="grid grid-cols-[1fr_120px_32px] items-center gap-2">
                            <TextInput
                              value={d.reason}
                              list="deduction-presets"
                              placeholder="Deduction reason"
                              onChange={(e) => patchQuote(i, { deductions: q.deductions.map((x, j) => (j === k ? { ...x, reason: e.target.value } : x)) })}
                            />
                            <NumberInput prefix="−$" value={d.amount} onChange={(n) => patchQuote(i, { deductions: q.deductions.map((x, j) => (j === k ? { ...x, amount: n } : x)) })} />
                            <button
                              type="button"
                              className="grid h-8 w-8 cursor-pointer place-items-center rounded-md text-crm-ink-400 hover:bg-crm-fill"
                              aria-label="Remove deduction"
                              onClick={() => patchQuote(i, { deductions: q.deductions.filter((_, j) => j !== k) })}
                            >
                              <Icon name="x" size={14} />
                            </button>
                          </div>
                        ))}
                        <div className="flex flex-wrap items-center gap-2 text-xs text-crm-ink-600">
                          {!paid && editable && (
                            <Btn size="sm" variant="ghost" onClick={() => patchQuote(i, { deductions: [...q.deductions, { reason: "", amount: 0 }] })}>
                              <Icon name="plus" size={13} /> Deduction
                            </Btn>
                          )}
                          <span className="ml-auto tabular-nums">
                            Gross {money(gross, true)}
                            {reimb > 0 && ` + reimbursed ${money(reimb, true)}`}
                            {q.deductions.length > 0 && ` − deductions ${money(deductionsTotal(q.deductions), true)}`}
                          </span>
                        </div>
                      </div>
                    </fieldset>
                  );
                })}
                <datalist id="deduction-presets">
                  {DEDUCTION_PRESETS.map((d) => (
                    <option key={d} value={d} />
                  ))}
                </datalist>
              </div>
            )}
          </Panel>

          <fieldset disabled={!editable || locked} className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
            {/* Timesheet */}
            <Panel title="Timesheet" sub="From the crew's job sheet / the customer — drives the billable hours">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                <Field label="Start (on site)">{(id) => <TextInput id={id} type="time" value={form.timesheet.startTime} onChange={(e) => patchTs({ startTime: e.target.value })} />}</Field>
                <Field label="Finish">{(id) => <TextInput id={id} type="time" value={form.timesheet.finishTime} onChange={(e) => patchTs({ finishTime: e.target.value })} />}</Field>
                <Field label="Breaks taken">{(id) => <NumberInput id={id} step={5} suffix="min" value={form.timesheet.breakMinutes} onChange={(n) => patchTs({ breakMinutes: n })} />}</Field>
                <Field label="Call-out time">{(id) => <NumberInput id={id} step={0.25} suffix="hrs" value={form.timesheet.callOutHours} onChange={(n) => patchTs({ callOutHours: n })} />}</Field>
                <Field label="Minimum">{(id) => <NumberInput id={id} step={0.5} suffix="hrs" value={form.timesheet.minimumHours} onChange={(n) => patchTs({ minimumHours: n })} />}</Field>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Mini k="Clock on → off" v={`${t.elapsedHours} h`} />
                <Mini k="Breaks" v={`− ${t.breakHours} h`} />
                <Mini k="Worked" v={`${t.workedHours} h`} />
                <Mini k="Billable (rounded + call-out)" v={`${t.billableHours} h`} strong />
              </div>
              {!tsOk && <p className="m-0 mt-2 text-xs text-crm-amber-fg">Enter start and finish times to calculate the hours.</p>}
            </Panel>

            {/* Charges */}
            <Panel title="Charges">
              <div className="flex flex-col gap-3">
                <Segmented
                  value={form.pricingType}
                  onChange={(v) => patch({ pricingType: v })}
                  items={[
                    { id: "hourly", label: "Hourly" },
                    { id: "fixed", label: "Fixed price" },
                  ]}
                />
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {form.pricingType === "hourly" ? (
                    <Field label="Hourly rate">{(id) => <NumberInput id={id} prefix="$" value={form.hourlyRate} onChange={(n) => patch({ hourlyRate: n })} />}</Field>
                  ) : (
                    <Field label="Fixed price">{(id) => <NumberInput id={id} prefix="$" value={form.fixedPrice} onChange={(n) => patch({ fixedPrice: n })} />}</Field>
                  )}
                  {form.pricingType === "hourly" && (
                    <Field label="Call-out fee">{(id) => <NumberInput id={id} prefix="$" value={form.calloutFee} onChange={(n) => patch({ calloutFee: n })} />}</Field>
                  )}
                  <Field label="Fuel levy">{(id) => <NumberInput id={id} prefix="$" value={form.fuelLevy} onChange={(n) => patch({ fuelLevy: n })} />}</Field>
                  <Field label="Discount">{(id) => <NumberInput id={id} prefix="$" value={form.discount} onChange={(n) => patch({ discount: n })} />}</Field>
                </div>

                <LineEditor lines={form.lines} onChange={(lines) => patch({ lines })} />

                <div className="flex flex-wrap items-center gap-4">
                  <label className="flex items-center gap-2 text-sm text-crm-ink">
                    <input type="checkbox" className="accent-crm-accent" checked={form.includeGst} onChange={(e) => patch({ includeGst: e.target.checked })} /> Add GST (10%)
                  </label>
                  <div className="flex items-center gap-2 text-sm text-crm-ink">
                    Payment due in
                    <NumberInput className="w-24" suffix="days" value={form.dueDays} onChange={(n) => patch({ dueDays: n })} aria-label="Due days" />
                  </div>
                  <div className="flex min-w-60 flex-1 items-center gap-2 text-sm text-crm-ink">
                    Email
                    <TextInput type="email" value={form.customerEmail} onChange={(e) => patch({ customerEmail: e.target.value })} aria-label="Customer email" />
                  </div>
                </div>
              </div>
            </Panel>

            {/* Expenses */}
            <Panel title="Job expenses" sub="Tolls, parking, fuel… recharge to the customer, and reimburse whoever paid">
              <div className="flex flex-col gap-2">
                {form.expenses.map((e, i) => (
                  <div key={i} className="grid grid-cols-1 items-center gap-2 rounded-lg border border-crm-fill p-2 sm:grid-cols-[1fr_120px_180px_auto_32px]">
                    <TextInput value={e.name} list="expense-presets" placeholder="Expense" onChange={(ev) => patch({ expenses: form.expenses.map((x, j) => (j === i ? { ...x, name: ev.target.value } : x)) })} />
                    <NumberInput prefix="$" value={e.amount} onChange={(n) => patch({ expenses: form.expenses.map((x, j) => (j === i ? { ...x, amount: n } : x)) })} />
                    <SelectInput
                      value={e.paidByResourceId ?? ""}
                      aria-label="Paid by"
                      onChange={(ev) =>
                        patch({
                          expenses: form.expenses.map((x, j) => {
                            if (j !== i) return x;
                            const rest = { name: x.name, amount: x.amount, recharge: x.recharge };
                            return ev.target.value ? { ...rest, paidByResourceId: ev.target.value as Id<"resources"> } : rest;
                          }),
                        })
                      }
                    >
                      <option value="">Paid by Movera</option>
                      {quotes
                        .filter((q) => q.status !== "void")
                        .map((q) => (
                          <option key={q.resourceId} value={q.resourceId}>
                            Paid by {nameOf.get(q.resourceId)}
                          </option>
                        ))}
                    </SelectInput>
                    <label className="flex items-center gap-1.5 whitespace-nowrap text-[13px] text-crm-ink">
                      <input type="checkbox" className="accent-crm-accent" checked={e.recharge} onChange={(ev) => patch({ expenses: form.expenses.map((x, j) => (j === i ? { ...x, recharge: ev.target.checked } : x)) })} />
                      Charge customer
                    </label>
                    <button
                      type="button"
                      className="grid h-8 w-8 cursor-pointer place-items-center rounded-md text-crm-ink-400 hover:bg-crm-fill"
                      aria-label="Remove expense"
                      onClick={() => patch({ expenses: form.expenses.filter((_, j) => j !== i) })}
                    >
                      <Icon name="x" size={14} />
                    </button>
                  </div>
                ))}
                <datalist id="expense-presets">
                  {EXPENSE_PRESETS.map((d) => (
                    <option key={d} value={d} />
                  ))}
                </datalist>
                <div>
                  <Btn size="sm" variant="secondary" onClick={() => patch({ expenses: [...form.expenses, { name: "", amount: 0, recharge: true }] })}>
                    <Icon name="plus" size={13} /> Add expense
                  </Btn>
                </div>
              </div>
            </Panel>

            {/* Payments (draft only — issued invoices use Record payment) */}
            {!locked && (
              <Panel title="Payments received" sub="Deposit and anything paid on the day">
                <PaymentList
                  payments={form.payments}
                  onRemove={(i) => patch({ payments: form.payments.filter((_, j) => j !== i) })}
                />
                <div className="mt-2 flex flex-wrap gap-2">
                  <Btn size="sm" variant="secondary" onClick={() => setPayment({ date: today, amount: Math.max(0, t.balance), method: "Card", note: "" })}>
                    <Icon name="plus" size={13} /> Add payment
                  </Btn>
                  {sheet.estimate && sheet.estimate.deposit > 0 && !form.payments.some((p) => p.method === "Deposit") && (
                    <Btn size="sm" variant="ghost" onClick={() => patch({ payments: [...form.payments, { date: today, amount: sheet.estimate!.deposit, method: "Deposit", note: `Q-${sheet.estimate!.number} deposit` }] })}>
                      Deposit from quote ({money(sheet.estimate.deposit)})
                    </Btn>
                  )}
                </div>
              </Panel>
            )}

            <Panel title="Notes on invoice">
              <TextArea rows={3} value={form.notes} onChange={(e) => patch({ notes: e.target.value })} placeholder="Anything the customer should see — e.g. extra stop added on the day, damage waiver…" />
            </Panel>
          </fieldset>

          {locked && (
            <Panel
              title="Payments received"
              actions={
                editable &&
                invoice?.status === "issued" && (
                  <Btn size="sm" onClick={() => setPayment({ date: today, amount: Math.max(0, t.balance), method: "Bank transfer", note: "" })}>
                    <Icon name="plus" size={13} /> Record payment
                  </Btn>
                )
              }
            >
              <PaymentList payments={form.payments} />
            </Panel>
          )}
        </div>

        {/* Summary */}
        <aside className="flex flex-col gap-3 lg:sticky lg:top-4">
          <div className="rounded-xl bg-crm-hero bg-linear-to-br from-white/15 via-transparent to-black/10 p-5 text-white shadow-crm-sm">
            <div className="text-[13px] text-crm-hero-muted">Invoice total {form.includeGst ? "(inc. GST)" : ""}</div>
            <div className="mt-1 text-[32px] font-semibold leading-none tabular-nums">{money(t.total, true)}</div>
            <div className="mt-1 text-xs text-crm-hero-muted">
              Balance {money(Math.max(0, t.balance), true)} · {t.billableHours} billable h
            </div>
            <dl className="m-0 mt-4 flex flex-col gap-1.5 border-t border-white/15 pt-3 text-xs">
              <Row k={form.pricingType === "hourly" ? `Labour ${t.billableHours} h × ${money(form.hourlyRate)}` : "Fixed price"} v={money(t.labour, true)} />
              {t.calloutFee > 0 && <Row k="Call-out fee" v={money(t.calloutFee, true)} />}
              {t.fuelLevy > 0 && <Row k="Fuel levy" v={money(t.fuelLevy, true)} />}
              {t.linesTotal !== 0 && <Row k="Materials & fees" v={money(t.linesTotal, true)} />}
              {t.rechargedExpenses > 0 && <Row k="Recharged expenses" v={money(t.rechargedExpenses, true)} />}
              {t.discount > 0 && <Row k="Discount" v={`−${money(t.discount, true)}`} />}
              {t.gst > 0 && <Row k="GST" v={money(t.gst, true)} />}
              {t.paid !== 0 && <Row k="Paid" v={`−${money(t.paid, true)}`} />}
            </dl>
          </div>

          <div className="rounded-xl border border-crm-border bg-crm-surface p-4 shadow-crm-xs">
            <div className="mb-2 text-sm font-semibold text-crm-ink">Job profit</div>
            <dl className="m-0 flex flex-col gap-1.5 text-[13px]">
              <Row2 k="Revenue (ex GST)" v={money(t.net, true)} />
              <Row2 k="Sub-contractor & crew payouts" v={`−${money(payoutCost, true)}`} />
              <Row2 k="Expenses paid by Movera" v={`−${money(companyExpenses, true)}`} />
              <div className="flex justify-between gap-2 border-t border-crm-fill pt-1.5 font-semibold">
                <dt>Margin</dt>
                <dd className={`m-0 tabular-nums ${margin < 0 ? "text-crm-red-fg" : "text-crm-green-fg"}`}>
                  {money(margin, true)} {marginPct !== null && <span className="text-xs font-normal">({marginPct}%)</span>}
                </dd>
              </div>
            </dl>
          </div>

          <div className="flex flex-col gap-2 rounded-xl border border-crm-border bg-crm-surface p-4 shadow-crm-xs">
            {editable && (
              <Btn disabled={busy || (!dirty && !quotesDirty && !quotes.some((q) => q.status === "new") && !!invoice)} onClick={saveAll}>
                {busy ? "Saving…" : locked ? "Save quotes & deductions" : "Save draft"}
              </Btn>
            )}
            {editable && !locked && (
              <Btn
                variant="secondary"
                className="!border-crm-green/40 !text-crm-green-fg hover:!bg-crm-green-bg"
                disabled={busy || !tsOk || t.total <= 0}
                onClick={() => setConfirm("issue")}
              >
                <Icon name="check" size={14} />
                Issue invoice & approve payouts
              </Btn>
            )}
            <div className="grid grid-cols-2 gap-2">
              <Btn variant="secondary" onClick={() => setPreview(true)}>
                <Icon name="eye" size={14} /> Preview
              </Btn>
              <Btn variant="secondary" onClick={print}>
                <Icon name="printer" size={14} /> Print / PDF
              </Btn>
            </div>
            {editable && invoice && (
              <div className="grid grid-cols-2 gap-2 border-t border-crm-fill pt-3">
                <Btn size="sm" variant="ghost" disabled={busy || !locked} onClick={() => setConfirm("reopen")}>
                  Reopen
                </Btn>
                <Btn size="sm" variant="danger" disabled={busy} onClick={() => setConfirm("void")}>
                  Void invoice
                </Btn>
              </div>
            )}
            {notice && <Notice tone="success">{notice}</Notice>}
            {err && <Notice>{err}</Notice>}
          </div>
        </aside>
      </div>

      <Modal
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        title={confirm === "issue" ? "Issue invoice?" : confirm === "void" ? "Void this invoice?" : "Reopen invoice?"}
        footer={
          <>
            <Btn variant="secondary" onClick={() => setConfirm(null)}>
              Cancel
            </Btn>
            <Btn
              variant={confirm === "void" ? "danger" : "primary"}
              disabled={busy}
              onClick={async () => {
                const which = confirm;
                const ok = await run(async () => {
                  if (which === "issue") {
                    const invoiceId = await saveDraft();
                    await saveQuotes();
                    await issueInvoice({ token, invoiceId });
                  } else if (which === "void" && invoice) await voidInvoice({ token, invoiceId: invoice._id });
                  else if (which === "reopen" && invoice) await reopenInvoice({ token, invoiceId: invoice._id });
                });
                if (ok) setConfirm(null);
              }}
            >
              {confirm === "issue" ? "Issue invoice" : confirm === "void" ? "Void" : "Reopen"}
            </Btn>
          </>
        }
      >
        <p className="m-0 text-sm text-crm-ink-600">
          {confirm === "issue" &&
            `Locks INV with a total of ${money(t.total, true)} (${t.billableHours} billable hours), marks the job completed, and moves every sub-contractor quote on this job into Accounts as an approved payout.`}
          {confirm === "void" && "The invoice is cancelled and its payouts go back to quoted. You can then start a fresh invoice for this job."}
          {confirm === "reopen" && "The invoice goes back to draft so you can correct hours or charges. Approved payouts for this job go back to quoted until you issue again."}
        </p>
      </Modal>

      <Modal
        open={payment !== null}
        onClose={() => setPayment(null)}
        title="Record payment"
        footer={
          <>
            <Btn variant="secondary" onClick={() => setPayment(null)}>
              Cancel
            </Btn>
            <Btn
              disabled={busy || !payment?.amount}
              onClick={async () => {
                if (!payment) return;
                if (!locked) {
                  patch({ payments: [...form.payments, payment] });
                  setPayment(null);
                  return;
                }
                if (invoice && (await run(() => recordPayment({ token, invoiceId: invoice._id, payment }), "Payment recorded."))) setPayment(null);
              }}
            >
              Add payment
            </Btn>
          </>
        }
      >
        {payment && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date">{(id) => <TextInput id={id} type="date" value={payment.date} onChange={(e) => setPayment({ ...payment, date: e.target.value })} />}</Field>
            <Field label="Amount">{(id) => <NumberInput id={id} prefix="$" value={payment.amount} onChange={(n) => setPayment({ ...payment, amount: n })} />}</Field>
            <Field label="Method">
              {(id) => (
                <SelectInput id={id} value={payment.method} onChange={(e) => setPayment({ ...payment, method: e.target.value })}>
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </SelectInput>
              )}
            </Field>
            <Field label="Reference / note">{(id) => <TextInput id={id} value={payment.note} onChange={(e) => setPayment({ ...payment, note: e.target.value })} />}</Field>
          </div>
        )}
      </Modal>

      <Modal
        open={preview}
        onClose={() => setPreview(false)}
        title="Customer invoice"
        wide
        footer={
          <Btn onClick={print}>
            <Icon name="printer" size={14} />
            Print / save PDF
          </Btn>
        }
      >
        <InvoicePreview
          now={now}
          inv={{
            ...form,
            number: invoice?.number ?? null,
            customerName: job.customerName,
            customerPhone: job.customerPhone,
            pickupAddress: job.pickupAddress,
            dropoffAddress: job.dropoffAddress,
            jobDate: job.date,
            crewSize: job.crewSize,
            trucks: job.trucks,
            truckSize: job.truckSize ?? "",
            issuedAt: invoice?.issuedAt ?? null,
            reference: lead?.reference ?? null,
          }}
        />
      </Modal>
    </>
  );
}

function LineEditor({ lines, onChange }: { lines: InvoiceLine[]; onChange: (l: InvoiceLine[]) => void }) {
  const presets = [...MATERIAL_PRESETS, ...FEE_PRESETS];
  return (
    <div className="flex flex-col gap-2">
      <div className="text-sm font-medium text-crm-ink">Materials & extra fees</div>
      {lines.map((l, i) => (
        <div key={i} className="grid grid-cols-[1fr_80px_120px_90px_32px] items-center gap-2">
          <TextInput
            value={l.name}
            list="line-presets"
            placeholder="Item"
            onChange={(e) => {
              const preset = presets.find((p) => p.name === e.target.value);
              onChange(lines.map((x, j) => (j === i ? { ...x, name: e.target.value, ...(preset && !x.unitPrice ? { unitPrice: preset.unitPrice } : {}) } : x)));
            }}
          />
          <NumberInput value={l.qty} onChange={(n) => onChange(lines.map((x, j) => (j === i ? { ...x, qty: n } : x)))} aria-label="Quantity" />
          <NumberInput prefix="$" value={l.unitPrice} min={-100000} onChange={(n) => onChange(lines.map((x, j) => (j === i ? { ...x, unitPrice: n } : x)))} aria-label="Unit price" />
          <span className="text-right text-[13px] tabular-nums text-crm-ink">{money(l.qty * l.unitPrice, true)}</span>
          <button type="button" className="grid h-8 w-8 cursor-pointer place-items-center rounded-md text-crm-ink-400 hover:bg-crm-fill" aria-label="Remove line" onClick={() => onChange(lines.filter((_, j) => j !== i))}>
            <Icon name="x" size={14} />
          </button>
        </div>
      ))}
      <datalist id="line-presets">
        {presets.map((p) => (
          <option key={p.name} value={p.name} />
        ))}
      </datalist>
      <div>
        <Btn size="sm" variant="secondary" onClick={() => onChange([...lines, { name: "", qty: 1, unitPrice: 0 }])}>
          <Icon name="plus" size={13} /> Add line
        </Btn>
      </div>
    </div>
  );
}

function PaymentList({ payments, onRemove }: { payments: InvoicePayment[]; onRemove?: (i: number) => void }) {
  if (payments.length === 0) return <p className="m-0 text-[13px] text-crm-ink-600">No payments yet.</p>;
  return (
    <ul className="m-0 flex list-none flex-col divide-y divide-crm-fill p-0">
      {payments.map((p, i) => (
        <li key={i} className="flex items-center gap-3 py-2 text-[13px]">
          <span className="w-28 text-crm-ink-600">{shortDate(p.date)}</span>
          <span className="flex-1 text-crm-ink">
            {p.method}
            {p.note && <span className="text-crm-ink-400"> · {p.note}</span>}
          </span>
          <span className="font-semibold tabular-nums text-crm-ink">{money(p.amount, true)}</span>
          {onRemove && (
            <button type="button" className="grid h-7 w-7 cursor-pointer place-items-center rounded-md text-crm-ink-400 hover:bg-crm-fill" aria-label="Remove payment" onClick={() => onRemove(i)}>
              <Icon name="x" size={13} />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

function Info({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-crm-ink-600">{k}</dt>
      <dd className="m-0 text-crm-ink">{v}</dd>
    </div>
  );
}

function Mini({ k, v, strong = false }: { k: string; v: string; strong?: boolean }) {
  return (
    <div className={`rounded-lg px-3 py-2 ${strong ? "bg-crm-accent-tint text-crm-accent-deep" : "bg-crm-fill text-crm-ink"}`}>
      <div className="text-[11px] opacity-80">{k}</div>
      <div className="text-base font-semibold tabular-nums">{v}</div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-2">
      <dt className="text-crm-hero-muted">{k}</dt>
      <dd className="m-0 text-right tabular-nums">{v}</dd>
    </div>
  );
}

function Row2({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-2 text-crm-ink-600">
      <dt>{k}</dt>
      <dd className="m-0 tabular-nums text-crm-ink">{v}</dd>
    </div>
  );
}
