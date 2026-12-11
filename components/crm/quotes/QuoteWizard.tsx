"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAction, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { audCents, quoteTotals, type QuoteDraft } from "@/lib/quote";
import { clearLocal, localKey, normalize, readLocal, writeLocal } from "@/lib/crm/quoteLocal";
import { agoText } from "@/lib/crm/format";
import { Icon } from "../icons";
import { useSession } from "../session";
import { Btn, Chip, Notice, cx, focusRing, press } from "../ui";
import { FinalStep, InventoryStep, LabourStep, MoveStep, StorageStep } from "./steps";
import { SendQuoteDialog } from "./SendQuoteDialog";

const STEPS = ["Moving info", "Inventory", "Labour", "Storage", "Final"] as const;

const AUTOSAVE_MS = 1000;

type SaveState = { kind: "idle" } | { kind: "saving" } | { kind: "saved" } | { kind: "error"; message: string };

/**
 * The 5-step quote builder. Steps can be visited in any order. Every change
 * is kept in this browser at once and autosaved to the server about a second
 * later (keeping the quote's status); "Save quote" on the last step marks it
 * ready. A brand-new quote is created on its first change and the URL switches
 * to it in place, so a reload reopens that quote instead of starting another.
 */
export function QuoteWizard({
  leadId,
  leadReference,
  initial,
  quoteId,
  number: initialNumber,
  status: initialStatus,
  updatedAt,
  sentAt: initialSentAt = null,
  sentTo: initialSentTo = null,
  initialStep = 0,
}: {
  leadId: Id<"quoteRequests">;
  leadReference: number | null;
  initial: QuoteDraft;
  quoteId?: Id<"quotations">;
  number?: number;
  status?: "draft" | "ready";
  /** Server copy's last save; a browser copy older than this is dropped. */
  updatedAt?: number;
  /** Last time the PDF was emailed, and to whom. */
  sentAt?: number | null;
  sentTo?: string | null;
  initialStep?: number;
}) {
  const { token } = useSession();
  const save = useMutation(api.crm.quotations.save);
  const sendQuote = useAction(api.crm.quoteEmail.send);
  const [sendOpen, setSendOpen] = useState(false);
  const [sent, setSent] = useState<{ at: number; to: string } | null>(initialSentAt && initialSentTo ? { at: initialSentAt, to: initialSentTo } : null);

  // Unsaved work from this browser wins over an older server copy, so a reload loses nothing.
  const [restored] = useState(() => {
    const local = readLocal(localKey(quoteId, leadId));
    if (local && updatedAt !== undefined && local.at < updatedAt) {
      clearLocal(localKey(quoteId, leadId));
      return null;
    }
    return local;
  });
  const [id, setId] = useState(quoteId);
  const [number, setNumber] = useState(initialNumber);
  const [status, setStatus] = useState(initialStatus);
  const [draft, setDraft] = useState(() => restored?.draft ?? normalize(initial) ?? initial);
  const [step, setStep] = useState(Math.min(Math.max(0, initialStep), STEPS.length - 1));
  const [dirty, setDirty] = useState(restored !== null);
  const [showRestored, setShowRestored] = useState(restored !== null);
  const [saveState, setSaveState] = useState<SaveState>({ kind: "idle" });

  // Latest values for the async save loop (kept in refs, written outside render).
  const latest = useRef({ draft, id, status: initialStatus ?? ("draft" as "draft" | "ready"), version: 0 });
  const inFlight = useRef(false);
  const again = useRef(false);
  /** True while some change hasn't reached the server yet. */
  const pending = useRef(restored !== null);

  const key = localKey(id, leadId);
  const totals = useMemo(() => quoteTotals(draft), [draft]);

  const set = (fn: (d: QuoteDraft) => QuoteDraft) => {
    setDraft(fn);
    setDirty(true);
    pending.current = true;
  };

  useEffect(() => {
    latest.current.draft = draft;
    latest.current.version += 1;
  }, [draft]);

  /** Send the latest draft. One save at a time; changes made meanwhile go in the next one. */
  const flush = useCallback(async () => {
    if (inFlight.current) {
      again.current = true;
      return;
    }
    inFlight.current = true;
    try {
      do {
        again.current = false;
        const { draft: sent, version, id: currentId, status: sentStatus } = latest.current;
        setSaveState({ kind: "saving" });
        try {
          const res = await save({ token, quoteId: currentId, leadId, status: sentStatus, draft: normalize(sent) ?? sent });
          if (!currentId) {
            // First save of a new quote: switch to it without remounting (keeps focus and typing).
            latest.current.id = res.id;
            setId(res.id);
            setNumber(res.number);
            clearLocal(localKey(undefined, leadId));
            // `lead` stays in the query: the page still mounted (quotes/new) reads it.
            const params = new URL(window.location.href).searchParams;
            window.history.replaceState(window.history.state, "", `/crm/quotes/${res.id}?${params.toString()}`);
          }
          if (latest.current.version === version) {
            pending.current = false;
            clearLocal(localKey(res.id, leadId));
            setDirty(false);
            setShowRestored(false);
          }
          setStatus(sentStatus);
          setSaveState({ kind: "saved" });
        } catch (e) {
          const data = (e as { data?: unknown }).data;
          setSaveState({ kind: "error", message: typeof data === "string" ? data : "Couldn't save. Your changes are kept on this device." });
          return; // the next edit (or Retry) tries again
        }
      } while (again.current);
    } finally {
      inFlight.current = false;
    }
  }, [save, token, leadId]);

  // Keep every change in this browser at once, then autosave shortly after typing stops.
  useEffect(() => {
    if (!dirty) return;
    writeLocal(key, draft);
    const t = window.setTimeout(() => void flush(), AUTOSAVE_MS);
    return () => window.clearTimeout(t);
  }, [dirty, key, draft, flush]);

  // Leaving the tab or app: save straight away rather than waiting.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden" && dirty) void flush();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [dirty, flush]);

  /** Change step and keep it in the URL, so a reload reopens the same step. */
  const goTo = (i: number) => {
    const next = Math.min(Math.max(0, i), STEPS.length - 1);
    setStep(next);
    const url = new URL(window.location.href);
    url.searchParams.set("step", String(next));
    window.history.replaceState(window.history.state, "", url);
  };

  /** "Save quote": mark ready and save now. */
  function markReady() {
    latest.current.status = "ready";
    latest.current.version += 1;
    pending.current = true;
    setDirty(true);
    void flush();
  }

  /** Save anything outstanding, then email the PDF built from the saved quote. */
  async function sendTheQuote(to: string, message: string) {
    if (pending.current || !latest.current.id) void flush();
    const until = Date.now() + 15_000;
    while ((inFlight.current || pending.current) && Date.now() < until) {
      await new Promise((r) => setTimeout(r, 150));
      if (pending.current && !inFlight.current) void flush();
    }
    const quoteId = latest.current.id;
    if (pending.current || !quoteId) throw new Error("Couldn't save the latest changes, so the quote wasn't sent. Check the save status and try again.");
    const res = await sendQuote({ token, quoteId, to, message });
    latest.current.status = "ready";
    setStatus("ready");
    setSent({ at: res.sentAt, to: res.to });
    setSendOpen(false);
  }

  const statusText =
    saveState.kind === "saving"
      ? "Saving…"
      : saveState.kind === "error"
        ? null
        : dirty
          ? "Unsaved changes"
          : saveState.kind === "saved"
            ? "All changes saved"
            : "";

  const last = step === STEPS.length - 1;

  return (
    <div className="crm-content mx-auto w-full max-w-[1240px] px-4 pt-6 pb-10 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href="/crm/quotes" className={cx("inline-flex items-center gap-1 rounded text-[13px] text-crm-ink-400 hover:text-crm-ink", focusRing)}>
            <Icon name="arrowLeft" size={14} /> Quotes
          </Link>
          <h1 className="m-0 mt-2 flex flex-wrap items-center gap-2.5 text-[22px] leading-7 font-semibold tracking-tight text-crm-ink">
            {number ? `Quote #${number}` : "New quote"}
            {status && <Chip tone={status === "ready" ? "green" : "grey"}>{status === "ready" ? "Ready" : "Draft"}</Chip>}
          </h1>
          <p className="m-0 mt-1 text-[14px] text-crm-ink-600">
            {draft.move.customerName || "Customer"}
            {leadReference !== null && (
              <Link href={`/crm/leads?lead=${leadId}`} className="ms-2 font-mono text-[12.5px] text-crm-ink-400 hover:text-crm-ink">
                Lead #{leadReference}
              </Link>
            )}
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
              {statusText}
            </span>
          )}
        </div>
      </div>

      {showRestored && restored && (
        <div role="status" className="mt-5 flex flex-wrap items-center gap-3 rounded-xl bg-crm-blue-bg px-4 py-3 text-[13px] text-crm-blue-fg">
          <Icon name="clock" size={15} className="shrink-0" />
          <span className="min-w-0 flex-1">
            Restored changes from {agoText(restored.at)} that hadn&apos;t reached the server. They&apos;re being saved now.
          </span>
          <button type="button" aria-label="Dismiss" onClick={() => setShowRestored(false)} className={cx("grid size-6 cursor-pointer place-items-center rounded-md hover:bg-black/5", focusRing)}>
            <Icon name="x" size={14} />
          </button>
        </div>
      )}

      {/* Stepper */}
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

      <div className="mt-7 grid gap-8 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          {step === 0 && <MoveStep draft={draft} set={set} />}
          {step === 1 && <InventoryStep draft={draft} set={set} />}
          {step === 2 && <LabourStep draft={draft} set={set} />}
          {step === 3 && <StorageStep draft={draft} set={set} />}
          {step === 4 && <FinalStep draft={draft} set={set} totals={totals} number={number ?? null} />}

          {saveState.kind === "error" && (
            <div className="mt-5">
              <Notice>{saveState.message}</Notice>
            </div>
          )}

          <div className="mt-7 flex items-center justify-between gap-3 border-t border-crm-border pt-5">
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
                <Btn variant="outline" disabled={saveState.kind === "saving"} icon="check" onClick={markReady}>
                  {status === "ready" ? "Saved as ready" : "Save quote"}
                </Btn>
                <Btn icon="send" disabled={totals.total <= 0} title={totals.total <= 0 ? "Add prices before sending" : undefined} onClick={() => setSendOpen(true)}>
                  {sent ? "Send again" : "Send the quote"}
                </Btn>
              </div>
            ) : (
              <Btn onClick={() => goTo(step + 1)}>
                Next: {STEPS[step + 1]} <Icon name="arrowRight" size={15} />
              </Btn>
            )}
          </div>
        </div>

        {/* Live summary */}
        <aside className="h-fit rounded-xl p-4 ring-1 ring-crm-border xl:sticky xl:top-4">
          <div className="text-[13px] font-medium text-crm-ink">Quote total</div>
          <div className="mt-1 text-[26px] leading-8 font-semibold tracking-tight tabular-nums text-crm-ink">{audCents(totals.total)}</div>
          <div className="text-[12px] text-crm-ink-400">
            Deposit {audCents(totals.deposit)} · balance {audCents(totals.balance)}
          </div>
          <dl className="m-0 mt-4 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 border-t border-crm-border pt-4 text-[13px]">
            {(
              [
                ["Base price", totals.base],
                ["Labour charges", totals.labour],
                ["Extra stops", totals.extraStops],
                ["Special items", totals.specialItems],
                ["Other items", totals.otherItems],
                ["Storage", totals.storage],
              ] as const
            ).map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-crm-ink-400">{k}</dt>
                <dd className={cx("m-0 text-right tabular-nums", v ? "text-crm-ink" : "text-crm-ink-400")}>{audCents(v)}</dd>
              </div>
            ))}
            {totals.discount > 0 && (
              <>
                <dt className="text-crm-ink-400">Discount</dt>
                <dd className="m-0 text-right tabular-nums text-crm-ink">−{audCents(totals.discount)}</dd>
              </>
            )}
            <dt className="text-crm-ink-400">Platform fee ({draft.final.platformFeePercent}%)</dt>
            <dd className={cx("m-0 text-right tabular-nums", totals.platformFee ? "text-crm-ink" : "text-crm-ink-400")}>{audCents(totals.platformFee)}</dd>
          </dl>
          {!last && (
            <button type="button" onClick={() => goTo(STEPS.length - 1)} className={cx("mt-4 flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-crm-fill text-[13px] font-medium text-crm-ink hover:bg-crm-fill-2", press, focusRing)}>
              Review quotation <Icon name="arrowRight" size={14} />
            </button>
          )}
        </aside>
      </div>
      {sendOpen && (
        <SendQuoteDialog
          number={number ?? null}
          customerName={draft.move.customerName}
          defaultTo={sent?.to ?? draft.move.email}
          total={audCents(totals.total)}
          deposit={totals.deposit > 0 ? audCents(totals.deposit) : null}
          lastSent={sent ? `Last sent to ${sent.to} ${agoText(sent.at)}.` : null}
          onSend={sendTheQuote}
          onClose={() => setSendOpen(false)}
        />
      )}
    </div>
  );
}
