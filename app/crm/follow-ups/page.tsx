"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Icon } from "@/components/crm/icons";
import { useSession } from "@/components/crm/session";
import { Btn, Chip, Dialog, EmptyState, Face, Field, Notice, NumInput, Page, PageHeader, Segmented, Spinner, countSquare, cx, focusRing } from "@/components/crm/ui";
import { agoText, dateTimeLabel, moveDateLabel } from "@/lib/crm/format";
import { PAYMENT_METHODS } from "@/lib/crm/payments";
import { canSee, itemFor } from "@/lib/crm/roles";
import { audCents } from "@/lib/quote";
import { useNow } from "@/lib/crm/useNow";

const PAGE_SIZE = 50;
type View = "due" | "paid";

/** Saved/sent quotes still waiting on a deposit, plus the ones already paid. */
export default function FollowUpsPage() {
  const { me } = useSession();
  const item = itemFor("follow-ups");
  if (item && !canSee(item, me.role)) {
    return (
      <Page>
        <EmptyState icon="shield" title="You don't have access to this page" description="Follow-ups isn't part of your workspace. Ask an admin if you need it." />
      </Page>
    );
  }
  return <FollowUps />;
}

function FollowUps() {
  const { token } = useSession();
  const now = useNow();
  const [view, setView] = useState<View>("due");
  const counts = useQuery(api.crm.followUps.counts, { token });
  const { results, status, loadMore } = usePaginatedQuery(api.crm.followUps.list, { token, view }, { initialNumItems: PAGE_SIZE });
  const unpay = useMutation(api.crm.followUps.markUnpaid);
  const [paying, setPaying] = useState<(typeof results)[number] | null>(null);
  const more = status === "CanLoadMore" || status === "LoadingMore";

  return (
    <div className="crm-content mx-auto w-full max-w-[1240px] px-4 pt-7 pb-10 sm:px-6">
      <PageHeader title="Follow-ups" description="Saved and sent quotes still waiting on a deposit. Mark the deposit paid when it comes in." />

      <nav aria-label="Follow-up lists" className="mt-6 flex gap-4 border-b border-crm-border">
        {(["due", "paid"] as const).map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={view === v}
            onClick={() => setView(v)}
            className={cx(
              "-mb-px flex h-10 cursor-pointer items-center gap-1.5 border-b-2 text-[13.5px]",
              view === v ? "border-crm-ink font-medium text-crm-ink" : "border-transparent text-crm-ink-400 hover:text-crm-ink",
              focusRing,
            )}
          >
            {v === "due" ? "Awaiting deposit" : "Deposit paid"}
            <span className={cx(countSquare, "h-5 min-w-5 text-[11.5px]")}>
              {counts ? counts[v] : "–"}
              {counts?.capped ? "+" : ""}
            </span>
          </button>
        ))}
      </nav>

      {status === "LoadingFirstPage" ? (
        <div className="grid place-items-center py-20">
          <Spinner />
        </div>
      ) : results.length === 0 ? (
        <EmptyState
          icon={view === "due" ? "check" : "wallet"}
          title={view === "due" ? "No one to chase" : "No deposits yet"}
          description={view === "due" ? "Every saved or sent quote has its deposit paid." : "Deposits you mark as paid show here."}
        />
      ) : (
        <ul className="m-0 mt-1 list-none p-0">
          {results.map((q) => (
            <li key={q._id} className="flex min-h-[60px] flex-wrap items-center gap-x-3 gap-y-2 border-b border-crm-border px-2 py-2.5 last:border-b-0">
              <Face name={q.customerName || "?"} />
              <Link href={`/crm/quotes/${q._id}?step=4`} className={cx("min-w-0 flex-1 rounded", focusRing)}>
                <span className="flex items-center gap-2">
                  <span className="truncate text-[14px] text-crm-ink hover:underline">{q.customerName || "Unnamed customer"}</span>
                  <span className="font-mono text-[11.5px] text-crm-ink-400">Q#{q.number}</span>
                </span>
                <span className="block truncate text-[12.5px] text-crm-ink-400">
                  {q.moveDate ? moveDateLabel(q.moveDate, false) : "No date"} · {q.movingFrom || "—"} → {q.movingTo || "—"}
                </span>
              </Link>

              {view === "due" ? (
                <>
                  <span className="hidden w-40 shrink-0 text-[12.5px] md:block">
                    {q.sentAt ? (
                      <span className="text-crm-ink-600">Sent {agoText(q.sentAt, now)}</span>
                    ) : (
                      <Chip tone="amber">Saved, not sent</Chip>
                    )}
                  </span>
                  <span className="w-32 shrink-0 text-right">
                    <span className="block text-[13.5px] font-medium tabular-nums text-crm-ink">{q.deposit > 0 ? audCents(q.deposit) : "No deposit set"}</span>
                    <span className="block text-[12px] tabular-nums text-crm-ink-400">of {audCents(q.total)}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1">
                    {q.phone && (
                      <a href={`tel:${q.phone.replace(/\s+/g, "")}`} aria-label={`Call ${q.customerName}`} className={cx("grid size-8 place-items-center rounded-lg text-crm-ink-600 hover:bg-crm-fill hover:text-crm-ink", focusRing)}>
                        <Icon name="phone" size={15} />
                      </a>
                    )}
                    {q.email && (
                      <a href={`mailto:${q.email}`} aria-label={`Email ${q.customerName}`} className={cx("grid size-8 place-items-center rounded-lg text-crm-ink-600 hover:bg-crm-fill hover:text-crm-ink", focusRing)}>
                        <Icon name="mail" size={15} />
                      </a>
                    )}
                    <Btn icon="check" onClick={() => setPaying(q)}>
                      Paid
                    </Btn>
                  </span>
                </>
              ) : (
                q.paid && (
                  <>
                    <span className="hidden w-48 shrink-0 text-[12.5px] text-crm-ink-600 md:block">
                      {q.paid.method} · {dateTimeLabel(q.paid.at)}
                      <span className="block text-crm-ink-400">by {q.paid.by}</span>
                    </span>
                    <span className="w-32 shrink-0 text-right">
                      <span className="block text-[13.5px] font-medium tabular-nums text-crm-ink">{audCents(q.paid.amount)}</span>
                      <span className="block text-[12px] tabular-nums text-crm-ink-400">of {audCents(q.total)}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      {q.completed ? (
                        <Chip tone="green" dot>
                          Completed
                        </Chip>
                      ) : (
                        <>
                          <Chip tone="green">Paid</Chip>
                          <Btn variant="ghost" onClick={() => void unpay({ token, quoteId: q._id })}>
                            Undo
                          </Btn>
                        </>
                      )}
                    </span>
                  </>
                )
              )}
            </li>
          ))}
        </ul>
      )}

      {more && (
        <div className="mt-5 flex justify-center">
          <Btn variant="outline" disabled={status === "LoadingMore"} onClick={() => loadMore(PAGE_SIZE)}>
            {status === "LoadingMore" ? "Loading…" : "Load more"}
          </Btn>
        </div>
      )}

      {paying && <MarkPaidDialog quote={paying} onClose={() => setPaying(null)} />}
    </div>
  );
}

function MarkPaidDialog({ quote, onClose }: { quote: { _id: Id<"quotations">; number: number; customerName: string; deposit: number; total: number }; onClose: () => void }) {
  const { token } = useSession();
  const markPaid = useMutation(api.crm.followUps.markPaid);
  const [amount, setAmount] = useState(quote.deposit);
  const [method, setMethod] = useState<(typeof PAYMENT_METHODS)[number]>("Bank transfer");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (amount <= 0 || busy) return;
    setBusy(true);
    setError(null);
    try {
      await markPaid({ token, quoteId: quote._id, amount, method });
      onClose();
    } catch (err) {
      const data = (err as { data?: unknown }).data;
      setError(typeof data === "string" ? data : "Couldn't save the payment. Try again.");
      setBusy(false);
    }
  }

  return (
    <Dialog
      title="Mark deposit as paid"
      description={`${quote.customerName || "Customer"} · quote #${quote.number}. The lead moves to Booked.`}
      onClose={busy ? () => {} : onClose}
      width="max-w-[460px]"
      footer={
        <>
          <Btn variant="ghost" disabled={busy} onClick={onClose}>
            Cancel
          </Btn>
          <Btn type="submit" form="mark-paid" icon="check" disabled={amount <= 0 || busy}>
            {busy ? "Saving…" : "Mark as paid"}
          </Btn>
        </>
      }
    >
      <form id="mark-paid" onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Amount received" required>
          {(id) => <NumInput id={id} autoFocus prefix="$" value={amount} onChange={setAmount} />}
        </Field>
        <p className="-mt-2 m-0 text-[12.5px] text-crm-ink-400">
          Quoted deposit {quote.deposit > 0 ? audCents(quote.deposit) : "not set"} · total {audCents(quote.total)}
        </p>
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-crm-ink">Paid by</span>
          <Segmented label="Payment method" value={method} onChange={setMethod} items={PAYMENT_METHODS.map((m) => ({ id: m, label: m }))} />
        </div>
        {error && <Notice>{error}</Notice>}
      </form>
    </Dialog>
  );
}
