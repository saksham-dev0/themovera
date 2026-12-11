"use client";

import { useState, type FormEvent } from "react";
import { Btn, Dialog, Field, Notice, TextArea, TextInput } from "../ui";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Confirm the address, add an optional note, send the PDF. Used for quotes and job invoices. */
export function SendQuoteDialog({
  title = "Send the quote",
  noun = "quote",
  secondLabel = "deposit",
  number,
  customerName,
  defaultTo,
  total,
  deposit,
  lastSent,
  onSend,
  onClose,
}: {
  number: number | null;
  customerName: string;
  defaultTo: string;
  total: string;
  deposit: string | null;
  lastSent: string | null;
  onSend: (to: string, message: string) => Promise<void>;
  onClose: () => void;
  title?: string;
  /** "quote" or "invoice". */
  noun?: string;
  /** Label for the second amount shown (deposit for quotes, balance due for invoices). */
  secondLabel?: string;
}) {
  const [to, setTo] = useState(defaultTo);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valid = EMAIL_RE.test(to.trim());

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSend(to.trim(), message);
    } catch (err) {
      const data = (err as { data?: unknown }).data;
      setError(typeof data === "string" ? data : err instanceof Error && err.message.startsWith("Couldn't") ? err.message : `Couldn't send the ${noun}. Try again.`);
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={title}
      description={`Emails ${number ? `${noun} #${number}` : `this ${noun}`} as a PDF${customerName ? ` to ${customerName}` : ""}.`}
      onClose={busy ? () => {} : onClose}
      width="max-w-[520px]"
      footer={
        <>
          <Btn variant="ghost" disabled={busy} onClick={onClose}>
            Cancel
          </Btn>
          <Btn type="submit" form="send-quote" icon="send" disabled={!valid || busy}>
            {busy ? "Sending…" : title}
          </Btn>
        </>
      }
    >
      <form id="send-quote" onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Customer email" required>
          {(id) => <TextInput id={id} type="email" autoFocus value={to} onChange={(e) => setTo(e.target.value)} placeholder="name@example.com" maxLength={200} />}
        </Field>
        <Field label="Message (optional)">
          {(id) => <TextArea id={id} value={message} maxLength={2000} onChange={(e) => setMessage(e.target.value)} placeholder="Added above the quote in the email." className="min-h-24" />}
        </Field>
        <div className="rounded-xl bg-crm-hover px-4 py-3 text-[13px] text-crm-ink-600 ring-1 ring-crm-border">
          Total <span className="font-medium text-crm-ink tabular-nums">{total}</span>
          {deposit && (
            <>
              {" "}
              · {secondLabel} <span className="font-medium text-crm-ink tabular-nums">{deposit}</span>
            </>
          )}
          . The {noun} is saved first, then the PDF is built from the saved copy.
        </div>
        {lastSent && <p className="m-0 text-[12.5px] text-crm-ink-400">{lastSent}</p>}
        {error && <Notice>{error}</Notice>}
      </form>
    </Dialog>
  );
}
