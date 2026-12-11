"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAction, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { clientTotals, crewTotals, type InvoiceDraft } from "@/lib/invoice";
import { audCents } from "@/lib/quote";
import { agoText, dateTimeLabel, moveDateLabel } from "@/lib/crm/format";
import { Icon } from "../icons";
import { useSession } from "../session";
import { Btn, Chip, Notice, cx, focusRing } from "../ui";
import { PaymentDialog } from "../accounts/PaymentDialog";
import { InvoicePreview } from "./InvoicePreview";
import { SendQuoteDialog } from "../quotes/SendQuoteDialog";
import { ClientChargesCard, CrewChargesCard, JobInfoStep, MarginCard, TimesheetCard, type JobInfo } from "./steps";

const STEPS = ["Job info", "Client charges", "Crew charges", "Final"] as const;
const AUTOSAVE_MS = 1000;

type SaveState = { kind: "idle" } | { kind: "saving" } | { kind: "saved" } | { kind: "error"; message: string };

/**
 * Invoice for one scheduled job. Every change autosaves to the server about a
 * second later; the invoice (and its number) is created on the first change.
 */
export function InvoiceWizard({
  quoteId,
  job,
  initial,
  number: initialNumber,
  status: initialStatus,
  sentAt = null,
  sentTo = null,
  paid = null,
  initialStep = 0,
}: {
  quoteId: Id<"quotations">;
  job: JobInfo;
  initial: InvoiceDraft;
  number: number | null;
  status: "draft" | "final" | null;
  sentAt?: number | null;
  sentTo?: string | null;
  /** Live from the server: set once the customer has paid (job completed). */
  paid?: { at: number; amount: number; method: string; by: string } | null;
  initialStep?: number;
}) {
  const { token } = useSession();
  const save = useMutation(api.crm.jobInvoices.save);
  const sendInvoice = useAction(api.crm.invoiceEmail.send);
  const [sendOpen, setSendOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const unpay = useMutation(api.crm.jobInvoices.markUnpaid);
  const markPaid = useMutation(api.crm.jobInvoices.markPaid);
  const [sent, setSent] = useState<{ at: number; to: string } | null>(sentAt && sentTo ? { at: sentAt, to: sentTo } : null);
  const [draft, setDraft] = useState(initial);
  const [number, setNumber] = useState(initialNumber);
  const [status, setStatus] = useState(initialStatus);
  const [step, setStep] = useState(Math.min(Math.max(0, initialStep), STEPS.length - 1));
  const [dirty, setDirty] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>({ kind: "idle" });
  const [issued] = useState(() => Date.now());

  const latest = useRef({ draft, status: initialStatus ?? ("draft" as "draft" | "final"), version: 0 });
  const inFlight = useRef(false);
  const again = useRef(false);
  /** True while a change hasn't reached the server, or the invoice doesn't exist there yet. */
  const pending = useRef(initialNumber === null);

  useEffect(() => {
    latest.current.draft = draft;
    latest.current.version += 1;
  }, [draft]);

  const set = (fn: (d: InvoiceDraft) => InvoiceDraft) => {
    setDraft(fn);
    setDirty(true);
    pending.current = true;
  };

  /** One save at a time; changes made meanwhile go in the next one. */
  const flush = useCallback(async () => {
    if (inFlight.current) {
      again.current = true;
      return;
    }
    inFlight.current = true;
    try {
      do {
        again.current = false;
        const { draft: sent, version, status: sentStatus } = latest.current;
        setSaveState({ kind: "saving" });
        try {
          const res = await save({ token, quoteId, status: sentStatus, draft: sent });
          setNumber(res.number);
          setStatus(sentStatus);
          if (latest.current.version === version) {
            setDirty(false);
            pending.current = false;
          }
          setSaveState({ kind: "saved" });
        } catch (e) {
          const data = (e as { data?: unknown }).data;
          setSaveState({ kind: "error", message: typeof data === "string" ? data : "Couldn't save the invoice. Check your connection and retry." });
          return;
        }
      } while (again.current);
    } finally {
      inFlight.current = false;
    }
  }, [save, token, quoteId]);

  useEffect(() => {
    if (!dirty) return;
    const t = window.setTimeout(() => void flush(), AUTOSAVE_MS);
    return () => window.clearTimeout(t);
  }, [dirty, draft, flush]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden" && dirty) void flush();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [dirty, flush]);

  // Warn before closing the tab with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const onLeave = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty]);

  const goTo = (i: number) => {
    const next = Math.min(Math.max(0, i), STEPS.length - 1);
    setStep(next);
    const url = new URL(window.location.href);
    url.searchParams.set("step", String(next));
    window.history.replaceState(window.history.state, "", url);
  };

  function setFinal(final: boolean) {
    latest.current.status = final ? "final" : "draft";
    latest.current.version += 1;
    pending.current = true;
    setDirty(true);
    void flush();
  }

  /** Save anything outstanding (creating the invoice if needed), then email the PDF of the saved copy. */
  async function sendTheInvoice(to: string, message: string) {
    if (pending.current) void flush();
    const until = Date.now() + 15_000;
    while ((inFlight.current || pending.current) && Date.now() < until) {
      await new Promise((r) => setTimeout(r, 150));
      if (pending.current && !inFlight.current) void flush();
    }
    if (pending.current) throw new Error("Couldn't save the latest changes, so the invoice wasn't sent. Check the save status and try again.");
    const res = await sendInvoice({ token, quoteId, to, message });
    latest.current.status = "final";
    setStatus("final");
    setSent({ at: res.sentAt, to: res.to });
    setSendOpen(false);
  }

  const client = clientTotals(draft);
  const crew = crewTotals(draft);
  const last = step === STEPS.length - 1;
  const missingReason = [...draft.client.additions, ...draft.client.deductions, ...draft.crew.additions, ...draft.crew.deductions].some((a) => a.kind === "Other" && !a.note.trim());

  return (
    <div className="crm-content mx-auto w-full max-w-[1320px] px-4 pt-6 pb-10 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href="/crm/job-invoices" className={cx("inline-flex items-center gap-1 rounded text-[13px] text-crm-ink-400 hover:text-crm-ink", focusRing)}>
            <Icon name="arrowLeft" size={14} /> Invoices
          </Link>
          <h1 className="m-0 mt-2 flex flex-wrap items-center gap-2.5 text-[22px] leading-7 font-semibold tracking-tight text-crm-ink">
            {number ? `Invoice #${number}` : "New invoice"}
            {status && <Chip tone={status === "final" ? "green" : "grey"}>{status === "final" ? "Final" : "Draft"}</Chip>}
          </h1>
          <p className="m-0 mt-1 text-[14px] text-crm-ink-600">
            {job.quote.move.customerName || "Customer"} · {moveDateLabel(job.schedule.date)}
            <Link href={`/crm/quotes/${quoteId}?step=4`} className="ms-2 font-mono text-[12.5px] text-crm-ink-400 hover:text-crm-ink">
              Quote #{job.quoteNumber}
            </Link>
          </p>
        </div>
        <div className="flex items-center gap-2 text-[12.5px]" aria-live="polite">
          {saveState.kind === "error" ? (
            <>
              <span className="flex items-center gap-1.5 text-crm-red-fg">
                <Icon name="alert" size={14} /> Not saved
              </span>
              <Btn variant="outline" onClick={() => void flush()}>
                Retry
              </Btn>
            </>
          ) : (
            <span className="flex items-center gap-1.5 text-crm-ink-400">
              {saveState.kind === "saved" && !dirty && <Icon name="check" size={14} className="text-crm-green-fg" />}
              {saveState.kind === "saving" ? "Saving…" : dirty ? "Unsaved changes" : saveState.kind === "saved" ? "All changes saved" : number ? "" : "Created when you make a change"}
            </span>
          )}
        </div>
      </div>

      {paid && (
        <div role="status" className="mt-5 flex flex-wrap items-center gap-3 rounded-xl bg-crm-green-bg px-4 py-3 text-[13px] text-crm-green-fg">
          <Icon name="check" size={16} className="shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="font-medium">Paid · job completed.</span> {audCents(paid.amount)} by {paid.method}, {dateTimeLabel(paid.at)} (recorded by {paid.by}).
          </span>
          <button
            type="button"
            onClick={() => void unpay({ token, quoteId })}
            className={cx("cursor-pointer rounded font-medium underline underline-offset-2 hover:no-underline", focusRing)}
          >
            Undo
          </button>
        </div>
      )}

      <ol className="m-0 mt-6 flex list-none gap-1 overflow-x-auto border-b border-crm-border p-0">
        {STEPS.map((label, i) => {
          const on = i === step;
          const done = i < step;
          return (
            <li key={label} className="shrink-0">
              <button
                type="button"
                onClick={() => goTo(i)}
                aria-current={on ? "step" : undefined}
                className={cx(
                  "-mb-px flex h-11 cursor-pointer items-center gap-2 border-b-2 px-2 text-[13.5px]",
                  on ? "border-crm-ink font-medium text-crm-ink" : "border-transparent text-crm-ink-400 hover:text-crm-ink",
                  focusRing,
                )}
              >
                <span
                  className={cx(
                    "grid size-5 place-items-center rounded-full text-[11px] font-semibold tabular-nums",
                    on ? "bg-crm-ink text-crm-surface" : done ? "bg-crm-green-bg text-crm-green-fg" : "bg-crm-fill text-crm-ink-400",
                  )}
                >
                  {done ? <Icon name="check" size={11} strokeWidth={3} /> : i + 1}
                </span>
                {label}
              </button>
            </li>
          );
        })}
      </ol>

      <div className={cx("mt-7 grid gap-8", last ? "xl:grid-cols-[minmax(0,1fr)_440px]" : "xl:grid-cols-[minmax(0,1fr)_280px]")}>
        <div className="flex min-w-0 flex-col gap-5">
          {step === 0 && <JobInfoStep job={job} />}
          {step === 1 && (
            <>
              <TimesheetCard draft={draft} set={set} />
              <ClientChargesCard draft={draft} set={set} />
            </>
          )}
          {step === 2 && (
            <>
              <TimesheetCard draft={draft} set={set} />
              <CrewChargesCard draft={draft} set={set} />
            </>
          )}
          {step === 3 && (
            <>
              <TimesheetCard draft={draft} set={set} />
              <ClientChargesCard draft={draft} set={set} />
              <CrewChargesCard draft={draft} set={set} />
              <MarginCard draft={draft} />
            </>
          )}

          {saveState.kind === "error" && <Notice>{saveState.message}</Notice>}
          {missingReason && step > 0 && <p className="m-0 text-[12.5px] text-crm-amber-fg">An “Other” charge or deduction has no reason yet. Add one so it reads clearly.</p>}

          <div className="mt-2 flex items-center justify-between gap-3 border-t border-crm-border pt-5">
            <Btn variant="ghost" icon="arrowLeft" disabled={step === 0} onClick={() => goTo(step - 1)}>
              Back
            </Btn>
            {last ? (
              <div className="flex flex-wrap items-center justify-end gap-2">
                {sent && (
                  <span className="text-[12.5px] text-crm-ink-400">
                    Sent to {sent.to} {agoText(sent.at)}
                  </span>
                )}
                {paid ? null : status === "final" ? (
                  <Btn variant="outline" onClick={() => setFinal(false)}>
                    Reopen as draft
                  </Btn>
                ) : (
                  <Btn variant="outline" icon="check" disabled={saveState.kind === "saving"} onClick={() => setFinal(true)}>
                    Mark invoice final
                  </Btn>
                )}
                {!paid && (
                  <Btn variant="outline" icon="wallet" disabled={client.total <= 0} onClick={() => setPayOpen(true)}>
                    Mark as paid
                  </Btn>
                )}
                <Btn icon="send" disabled={client.total <= 0} title={client.total <= 0 ? "Add charges before sending" : undefined} onClick={() => setSendOpen(true)}>
                  {sent ? "Send again" : "Send invoice"}
                </Btn>
              </div>
            ) : (
              <Btn onClick={() => goTo(step + 1)}>
                Next: {STEPS[step + 1]} <Icon name="arrowRight" size={15} />
              </Btn>
            )}
          </div>
        </div>

        <aside className="h-fit xl:sticky xl:top-4">
          {last ? (
            <>
              <div className="mb-2 text-[13px] font-medium text-crm-ink">Invoice preview</div>
              <InvoicePreview draft={draft} job={job} number={number} issued={issued} />
              <p className="m-0 mt-2 text-[12px] text-crm-ink-400">What the customer sees. Crew charges aren&apos;t on it.</p>
            </>
          ) : (
            <div className="rounded-xl p-4 ring-1 ring-crm-border">
              <div className="text-[13px] font-medium text-crm-ink">Client total</div>
              <div className="mt-1 text-[26px] leading-8 font-semibold tracking-tight tabular-nums text-crm-ink">{audCents(client.total)}</div>
              <div className="text-[12px] text-crm-ink-400">Balance due {audCents(client.balance)}</div>
              <dl className="m-0 mt-4 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 border-t border-crm-border pt-4 text-[13px]">
                <dt className="text-crm-ink-400">Labour</dt>
                <dd className="m-0 text-right tabular-nums text-crm-ink">{audCents(client.labour)}</dd>
                <dt className="text-crm-ink-400">Quote charges</dt>
                <dd className="m-0 text-right tabular-nums text-crm-ink">{audCents(client.items)}</dd>
                <dt className="text-crm-ink-400">Additional</dt>
                <dd className="m-0 text-right tabular-nums text-crm-ink">{audCents(client.additions)}</dd>
                <dt className="text-crm-ink-400">Deductions</dt>
                <dd className="m-0 text-right tabular-nums text-crm-ink">−{audCents(client.deductions)}</dd>
                <dt className="text-crm-ink-400">Platform fee</dt>
                <dd className="m-0 text-right tabular-nums text-crm-ink">{audCents(client.platformFee)}</dd>
              </dl>
              <div className="mt-4 border-t border-crm-border pt-4 text-[13px]">
                <div className="flex justify-between">
                  <span className="text-crm-ink-400">Crew cost</span>
                  <span className="tabular-nums text-crm-ink">{audCents(crew.total)}</span>
                </div>
              </div>
              <button type="button" onClick={() => goTo(STEPS.length - 1)} className={cx("mt-4 flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-crm-fill text-[13px] font-medium text-crm-ink hover:bg-crm-fill-2", focusRing)}>
                Review & preview <Icon name="arrowRight" size={14} />
              </button>
            </div>
          )}
        </aside>
      </div>
      {sendOpen && (
        <SendQuoteDialog
          title="Send invoice"
          noun="invoice"
          secondLabel="balance due"
          number={number}
          customerName={job.quote.move.customerName}
          defaultTo={sent?.to ?? job.quote.move.email}
          total={audCents(client.total)}
          deposit={audCents(client.balance)}
          lastSent={sent ? `Last sent to ${sent.to} ${agoText(sent.at)}.` : null}
          onSend={sendTheInvoice}
          onClose={() => setSendOpen(false)}
        />
      )}
      {payOpen && (
        <PaymentDialog
          title="Mark invoice as paid"
          description="Confirms the customer has paid. The job then shows as completed everywhere."
          amountLabel="Amount received"
          defaultAmount={client.balance}
          hint={`Balance due ${audCents(client.balance)} · invoice total ${audCents(client.total)}`}
          confirmLabel="Mark as paid"
          onClose={() => setPayOpen(false)}
          onConfirm={async (amount, method) => {
            // Make sure the invoice exists and is saved before recording payment.
            if (pending.current) void flush();
            const until = Date.now() + 15_000;
            while ((inFlight.current || pending.current) && Date.now() < until) {
              await new Promise((r) => setTimeout(r, 150));
              if (pending.current && !inFlight.current) void flush();
            }
            if (pending.current) throw new Error("Couldn't save the latest changes. Check the save status and try again.");
            await markPaid({ token, quoteId, amount, method });
            latest.current.status = "final";
            setStatus("final");
            setPayOpen(false);
          }}
        />
      )}
    </div>
  );
}
