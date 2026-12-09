"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { useCan, useSession } from "@/components/crm/session";
import { Icon } from "@/components/crm/icons";
import { Btn, Chip, Field, Loading, Modal, Notice, SelectInput, TextArea, errorText } from "@/components/crm/ui";
import {
  InventoryStep,
  LabourStep,
  MaterialsStep,
  MoveInfoStep,
  QuotationStep,
  STEPS,
  StorageStep,
  type Section,
  type StepProps,
} from "@/components/crm/quote/steps";
import { QuotePreview } from "@/components/crm/quote/QuotePreview";
import { computeQuote, type EstimateData } from "@/convex/crm/quoteMath";
import { LOST_REASONS, estimateStatusMeta } from "@/lib/crm/constants";
import { money } from "@/lib/crm/format";

const STEP_COMPONENTS: ((p: StepProps) => React.ReactNode)[] = [
  MoveInfoStep,
  InventoryStep,
  MaterialsStep,
  LabourStep,
  StorageStep,
  QuotationStep,
];

function pick(e: Doc<"estimates">): EstimateData {
  return {
    moveInfo: e.moveInfo,
    inventory: e.inventory,
    materials: e.materials,
    labour: e.labour,
    storage: e.storage,
    quotation: e.quotation,
  };
}

export default function QuoteBuilderPage() {
  const { id } = useParams<{ id: string }>();
  const { token } = useSession();
  const estimate = useQuery(api.crm.estimates.get, { token, estimateId: id as Id<"estimates"> });
  if (estimate === undefined) return <Loading />;
  if (estimate === null) return <div className="py-16 text-center text-sm text-crm-ink-600">Quotation not found.</div>;
  return <Builder key={estimate._id} estimate={estimate} />;
}

type Loaded = NonNullable<FunctionReturnType<typeof api.crm.estimates.get>>;

function Builder({ estimate }: { estimate: Loaded }) {
  const { token } = useSession();
  const can = useCan();
  const editable = can("sales");
  const save = useMutation(api.crm.estimates.save);
  const setStatus = useMutation(api.crm.estimates.setStatus);
  const emailQuote = useAction(api.crm.estimates.emailToCustomer);
  const removeQuote = useMutation(api.crm.estimates.remove);
  const duplicateQuote = useMutation(api.crm.estimates.duplicate);
  const router = useRouter();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [declineOpen, setDeclineOpen] = useState(false);
  const [declineReason, setDeclineReason] = useState("");
  const [declineDrop, setDeclineDrop] = useState(true);
  const [declineCategory, setDeclineCategory] = useState(LOST_REASONS[0]);

  const [data, setData] = useState<EstimateData>(() => pick(estimate));
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [err, setErr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const dirty = useRef(new Set<Section>());
  const timer = useRef<number | null>(null);
  const dataRef = useRef(data);

  const flush = useCallback(
    async (stepReached?: number) => {
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = null;
      const sections = [...dirty.current];
      if (!sections.length && stepReached === undefined) return;
      dirty.current.clear();
      const payload: Partial<EstimateData> = {};
      for (const s of sections) (payload as Record<string, unknown>)[s] = dataRef.current[s];
      setSaving("saving");
      try {
        await save({ token, estimateId: estimate._id, step: stepReached, ...payload });
        setSaving("saved");
      } catch (e) {
        sections.forEach((s) => dirty.current.add(s));
        setSaving("error");
        setErr(errorText(e));
      }
    },
    [save, token, estimate._id],
  );

  const change = useCallback(
    <K extends Section>(section: K, value: EstimateData[K]) => {
      const next = { ...dataRef.current, [section]: value };
      dataRef.current = next;
      setData(next);
      dirty.current.add(section);
      setSaving("idle");
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void flush(), 900);
    },
    [flush],
  );

  // Save on tab close / navigation.
  useEffect(() => {
    const pending = dirty.current;
    const onLeave = (e: BeforeUnloadEvent) => {
      if (pending.size) {
        void flush();
        e.preventDefault();
      }
    };
    window.addEventListener("beforeunload", onLeave);
    return () => {
      window.removeEventListener("beforeunload", onLeave);
      if (pending.size) void flush();
    };
  }, [flush]);

  function go(next: number) {
    const target = Math.max(0, Math.min(STEPS.length - 1, next));
    void flush(Math.max(estimate.step, target));
    setStep(target);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function act(fn: () => Promise<unknown>, ok?: string) {
    setBusy(true);
    setErr(null);
    setNotice(null);
    try {
      await flush();
      await fn();
      if (ok) setNotice(ok);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  function print() {
    setPreview(true);
    window.setTimeout(() => {
      document.body.classList.add("printing-quote");
      window.print();
      document.body.classList.remove("printing-quote");
    }, 50);
  }

  const t = computeQuote(data);
  const status = estimateStatusMeta(estimate.status);
  const StepView = STEP_COMPONENTS[step];

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <Link href="/crm/actions" className="inline-flex w-fit items-center gap-1 text-[13px] text-crm-ink-600 no-underline hover:text-crm-ink">
            <Icon name="arrowLeft" size={14} />
            All quotes
          </Link>
          <h1 className="m-0 flex flex-wrap items-center gap-2.5 text-[22px] font-semibold leading-tight tracking-[-0.01em] text-crm-ink">
            <span className="tabular-nums">Q-{estimate.number}</span>
            <span className="font-normal text-crm-ink-400">·</span>
            {data.moveInfo.customerName}
            <Chip className={status.chip}>{status.label}</Chip>
          </h1>
          {estimate.lead && (
            <Link href={`/crm/sales?lead=${estimate.lead._id}`} className="w-fit text-[13px] text-crm-ink-600 no-underline hover:text-crm-accent-deep">
              Lead {estimate.lead.reference ? `#${estimate.lead.reference}` : ""} · open in Sales →
            </Link>
          )}
        </div>
        <div className="flex items-center gap-1.5 text-xs text-crm-ink-600" aria-live="polite">
          {saving === "saving" && "Saving…"}
          {saving === "saved" && (
            <>
              <Icon name="check" size={13} className="text-crm-green" />
              All changes saved
            </>
          )}
          {saving === "error" && <span className="text-crm-red-fg">Not saved — retrying on next change</span>}
        </div>
      </header>

      {/* Stepper */}
      <ol className="m-0 grid list-none grid-cols-3 overflow-hidden rounded-xl border border-crm-border bg-crm-surface shadow-crm-xs p-0 sm:grid-cols-6">
        {STEPS.map((s, i) => {
          const done = i < step || i <= estimate.step;
          return (
            <li key={s.id} className="border-crm-fill [&:not(:first-child)]:border-l">
              <button
                type="button"
                onClick={() => go(i)}
                aria-current={i === step ? "step" : undefined}
                className={`relative flex w-full items-center gap-2.5 px-3 py-3 text-left text-[13px] font-medium transition-colors cursor-pointer ${
                  i === step ? "bg-crm-hover text-crm-ink" : done ? "text-crm-ink hover:bg-crm-hover" : "text-crm-ink-600 hover:bg-crm-hover"
                }`}
              >
                <span
                  className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-semibold ${
                    i === step ? "bg-crm-accent text-crm-on-accent" : done ? "bg-crm-accent-tint text-crm-accent-deep" : "border border-crm-border text-crm-ink-400"
                  }`}
                >
                  {done && i !== step ? <Icon name="check" size={12} strokeWidth={3} /> : i + 1}
                </span>
                <span className="truncate">{s.label}</span>
                {i === step && <span className="absolute inset-x-0 bottom-0 h-0.5 bg-crm-accent" aria-hidden />}
              </button>
            </li>
          );
        })}
      </ol>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 rounded-xl border border-crm-border bg-crm-surface shadow-crm-xs p-5">
          <fieldset disabled={!editable} className="m-0 min-w-0 border-0 p-0">
            <StepView data={data} change={change} readOnly={!editable} />
          </fieldset>
          <div className="mt-6 flex justify-between border-t border-crm-fill pt-4">
            <Btn variant="secondary" disabled={step === 0} onClick={() => go(step - 1)}>
              <Icon name="arrowLeft" size={14} />
              Back
            </Btn>
            {step < STEPS.length - 1 ? (
              <Btn onClick={() => go(step + 1)}>
                Next: {STEPS[step + 1].label}
                <Icon name="arrowRight" size={14} />
              </Btn>
            ) : (
              <Btn onClick={() => setPreview(true)}>
                <Icon name="eye" size={14} />
                Preview quote
              </Btn>
            )}
          </div>
        </div>

        {/* Live totals */}
        <aside className="flex flex-col gap-3 xl:sticky xl:top-6 xl:self-start">
          <div className="rounded-xl bg-crm-hero bg-linear-to-br from-white/15 via-transparent to-black/10 px-5 py-[18px] text-white shadow-crm-sm">
            <div className="text-[13px] text-crm-hero-muted">Quote total</div>
            <div className="mt-1 text-[30px] font-bold leading-tight tracking-[-0.02em] tabular-nums">{money(t.total)}</div>
            {t.low !== t.high && (
              <div className="mt-0.5 text-xs text-crm-hero-muted">
                Range {money(t.low)} – {money(t.high)}
              </div>
            )}
            <dl className="m-0 mt-4 flex flex-col gap-1.5 border-t border-white/15 pt-3 text-xs">
              <Row k="Inventory" v={`${t.itemCount} items · ${t.volume} m³`} />
              <Row k="Crew / trucks" v={`${data.labour.crewSize} × ${data.labour.trucks} ${data.labour.truckSize}`} />
              {data.quotation.pricingType === "hourly" ? (
                <Row k={`Labour ${t.movingHours} h + ${data.labour.travelHours} h call-out × ${money(data.labour.hourlyRate)}`} v={money(t.labourCost)} />
              ) : (
                <Row k="Fixed price" v={money(t.labourCost)} />
              )}
              {t.movingFee > 0 && <Row k="Moving fee" v={money(t.movingFee)} />}
              {t.packingCost > 0 && <Row k="Packing" v={money(t.packingCost)} />}
              {t.accessFees > 0 && <Row k="Stairs / heavy" v={money(t.accessFees)} />}
              {t.materialsTotal > 0 && <Row k="Materials" v={money(t.materialsTotal)} />}
              {t.storageTotal > 0 && <Row k="Storage" v={money(t.storageTotal)} />}
              {t.extraFeesTotal > 0 && <Row k="Extra fees" v={money(t.extraFeesTotal)} />}
              {t.fuelLevy > 0 && <Row k="Fuel levy" v={money(t.fuelLevy)} />}
              {t.discount > 0 && <Row k="Discount" v={`−${money(t.discount)}`} />}
              {t.gst > 0 && <Row k="GST" v={money(t.gst)} />}
              {t.deposit > 0 && <Row k={`Deposit ${data.quotation.depositPercent}%`} v={money(t.deposit)} />}
            </dl>
          </div>

          <div className="flex flex-col gap-2 rounded-xl border border-crm-border bg-crm-surface shadow-crm-xs p-4">
            <div className="grid grid-cols-2 gap-2">
              <Btn variant="secondary" onClick={() => setPreview(true)}>
                <Icon name="eye" size={14} />
                Preview
              </Btn>
              <Btn variant="secondary" onClick={print}>
                <Icon name="printer" size={14} />
                Print / PDF
              </Btn>
            </div>
            {editable && (
              <>
                <Btn
                  disabled={busy || !data.moveInfo.email}
                  onClick={() =>
                    act(async () => {
                      const r = await emailQuote({ token, estimateId: estimate._id });
                      if (!r.sent) throw new Error("Email service is not configured (RESEND_API_KEY).");
                      setNotice(`Quote emailed to ${r.to}`);
                    })
                  }
                  title={data.moveInfo.email ? undefined : "Add the customer's email in Move info"}
                >
                  <Icon name="send" size={14} />
                  Email quote to customer
                </Btn>
                <div className="grid grid-cols-2 gap-2">
                  <Btn
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => act(() => setStatus({ token, estimateId: estimate._id, status: "sent" }), "Marked as sent")}
                  >
                    Mark sent
                  </Btn>
                  <Btn
                    size="sm"
                    variant="danger"
                    disabled={busy}
                    onClick={() => {
                      setDeclineReason("");
                      setDeclineOpen(true);
                    }}
                  >
                    Declined
                  </Btn>
                </div>
                <Btn
                  variant="secondary"
                  className="!border-crm-green/40 !text-crm-green-fg hover:!bg-crm-green-bg"
                  disabled={busy || estimate.status === "accepted"}
                  onClick={() =>
                    act(
                      () => setStatus({ token, estimateId: estimate._id, status: "accepted" }),
                      "Accepted — lead is Closed – Booked and waiting in Operations › Ready to schedule.",
                    )
                  }
                >
                  <Icon name="check" size={14} />
                  Customer accepted · book job
                </Btn>
              </>
            )}
            {editable && (
              <div className="grid grid-cols-2 gap-2 border-t border-crm-fill pt-3">
                <Btn
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() =>
                    act(async () => {
                      await flush();
                      const id = await duplicateQuote({ token, estimateId: estimate._id });
                      router.push(`/crm/actions/${id}`);
                    })
                  }
                >
                  Duplicate
                </Btn>
                <Btn
                  size="sm"
                  variant="danger"
                  disabled={busy || estimate.status === "accepted"}
                  title={estimate.status === "accepted" ? "Accepted quotes can't be deleted" : undefined}
                  onClick={() => setConfirmDelete(true)}
                >
                  Delete quote
                </Btn>
              </div>
            )}
            {estimate.status === "declined" && estimate.declineReason && (
              <div className="rounded-lg border border-crm-red/20 bg-crm-red-bg px-3 py-2 text-[13px] text-crm-red-fg">
                <div className="font-semibold">Declined by customer</div>
                <p className="m-0 mt-0.5 whitespace-pre-wrap">{estimate.declineReason}</p>
              </div>
            )}
            {notice && <Notice tone="success">{notice}</Notice>}
            {err && <Notice>{err}</Notice>}
          </div>
        </aside>
      </div>

      <Modal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={`Delete Q-${estimate.number}?`}
        footer={
          <>
            <Btn variant="secondary" onClick={() => setConfirmDelete(false)}>
              Cancel
            </Btn>
            <Btn
              variant="danger"
              disabled={busy}
              onClick={() =>
                act(async () => {
                  // Drop pending autosaves so nothing writes to the deleted quote.
                  if (timer.current) window.clearTimeout(timer.current);
                  dirty.current.clear();
                  await removeQuote({ token, estimateId: estimate._id });
                  router.replace("/crm/actions");
                })
              }
            >
              Delete permanently
            </Btn>
          </>
        }
      >
        <p className="m-0 text-sm text-crm-ink-600">
          This permanently removes this {estimate.status} quotation. The lead and its history stay. This can&apos;t be undone.
        </p>
      </Modal>

      <Modal
        open={declineOpen}
        onClose={() => setDeclineOpen(false)}
        title={`Q-${estimate.number} declined`}
        footer={
          <>
            <Btn variant="secondary" onClick={() => setDeclineOpen(false)}>
              Cancel
            </Btn>
            <Btn
              variant="danger"
              disabled={busy || declineReason.trim().length < 5}
              onClick={() =>
                act(async () => {
                  await setStatus({
                    token,
                    estimateId: estimate._id,
                    status: "declined",
                    declineReason,
                    markLeadLost: declineDrop,
                    lostReason: declineCategory,
                  });
                  setDeclineOpen(false);
                }, declineDrop ? "Quote declined — lead moved to Closed – Lost." : "Quote marked declined.")
              }
            >
              Mark declined
            </Btn>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <Field label="Why did the customer reject the quote? (required)" hint="Saved on the quote and the lead timeline.">
            {(id) => (
              <TextArea
                id={id}
                rows={4}
                value={declineReason}
                onChange={(e) => setDeclineReason(e.target.value)}
                placeholder="E.g. Price too high — got $1,100 elsewhere; wants a fixed price…"
              />
            )}
          </Field>
          <label className="flex items-center gap-2 text-sm text-crm-ink">
            <input type="checkbox" className="accent-crm-accent" checked={declineDrop} onChange={(e) => setDeclineDrop(e.target.checked)} />
            The customer has dropped — close the lead as lost
          </label>
          {declineDrop && (
            <Field label="Lost reason">
              {(id) => (
                <SelectInput id={id} value={declineCategory} onChange={(e) => setDeclineCategory(e.target.value)}>
                  {LOST_REASONS.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </SelectInput>
              )}
            </Field>
          )}
          {err && <Notice>{err}</Notice>}
        </div>
      </Modal>

      <Modal open={preview} onClose={() => setPreview(false)} title="Customer quotation" wide footer={
          <Btn onClick={print}>
            <Icon name="printer" size={14} />
            Print / save PDF
          </Btn>
        }>
        <QuotePreview data={data} number={estimate.number} createdAt={estimate._creationTime} />
      </Modal>
    </>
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
