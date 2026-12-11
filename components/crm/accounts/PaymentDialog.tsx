"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { PAYMENT_METHODS } from "@/lib/crm/payments";
import { Btn, Dialog, Field, Notice, NumInput, Segmented, TextInput } from "../ui";

/** Record money in or out: amount, method and (optionally) a reference note. */
export function PaymentDialog({
  title,
  description,
  amountLabel,
  defaultAmount,
  hint,
  methodLabel = "Paid by",
  withNote = false,
  lockAmount = false,
  confirmLabel,
  onClose,
  onConfirm,
}: {
  title: string;
  description: string;
  amountLabel: string;
  defaultAmount: number;
  hint?: ReactNode;
  methodLabel?: string;
  withNote?: boolean;
  /** Show the amount without letting it change (e.g. a pay run across several jobs). */
  lockAmount?: boolean;
  confirmLabel: string;
  onClose: () => void;
  onConfirm: (amount: number, method: string, note: string) => Promise<void>;
}) {
  const [amount, setAmount] = useState(defaultAmount);
  const [method, setMethod] = useState<(typeof PAYMENT_METHODS)[number]>("Bank transfer");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (amount <= 0 || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onConfirm(amount, method, note.trim());
    } catch (err) {
      const data = (err as { data?: unknown }).data;
      setError(typeof data === "string" ? data : err instanceof Error && err.message.startsWith("Couldn't") ? err.message : "Couldn't record the payment. Try again.");
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={title}
      description={description}
      onClose={busy ? () => {} : onClose}
      width="max-w-[460px]"
      footer={
        <>
          <Btn variant="ghost" disabled={busy} onClick={onClose}>
            Cancel
          </Btn>
          <Btn type="submit" form="payment-dialog" icon="check" disabled={amount <= 0 || busy}>
            {busy ? "Saving…" : confirmLabel}
          </Btn>
        </>
      }
    >
      <form id="payment-dialog" onSubmit={submit} className="flex flex-col gap-4">
        <Field label={amountLabel} required>
          {(id) => <NumInput id={id} autoFocus={!lockAmount} readOnly={lockAmount} prefix="$" value={amount} onChange={setAmount} className={lockAmount ? "bg-crm-fill" : undefined} />}
        </Field>
        {hint && <p className="-mt-2 m-0 text-[12.5px] text-crm-ink-400">{hint}</p>}
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-crm-ink">{methodLabel}</span>
          <Segmented label="Payment method" value={method} onChange={setMethod} items={PAYMENT_METHODS.map((m) => ({ id: m, label: m }))} />
        </div>
        {withNote && (
          <Field label="Reference (optional)">
            {(id) => <TextInput id={id} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="e.g. bank reference or pay run" />}
          </Field>
        )}
        {error && <Notice>{error}</Notice>}
      </form>
    </Dialog>
  );
}
