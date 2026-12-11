"use client";

import { useMelbourneToday } from "@/lib/dates";
import { useState, type ReactNode } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { MANUAL_LEAD_SOURCES, MOVE_DETAIL_SELECTS } from "@/lib/leadForm";
import { useSession } from "../session";
import { SuburbInput } from "../SuburbInput";
import { Btn, Dialog, Field, Notice, Select, TextArea, TextInput, errorText } from "../ui";

const FORM_ID = "new-lead-form";

function Group({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0 [&+&]:mt-6 [&+&]:border-t [&+&]:border-crm-border [&+&]:pt-6">
      <legend className="float-left mb-3 w-full p-0">
        <span className="block text-[13.5px] font-medium text-crm-ink">{title}</span>
        {hint && <span className="block text-[12.5px] text-crm-ink-400">{hint}</span>}
      </legend>
      <div className="clear-both grid gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

/**
 * Key in a lead by hand (phone call, walk-in…). Asks exactly what the website's
 * two-step quote form asks, plus how the lead reached us.
 */
export function NewLeadDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (id: Id<"quoteRequests">) => void }) {
  const { token } = useSession();
  const today = useMelbourneToday();
  const create = useMutation(api.crm.leads.create);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const get = (k: string) => String(f.get(k) ?? "");
    setBusy(true);
    setError(null);
    try {
      const id = await create({
        token,
        name: get("name"),
        phone: get("phone"),
        email: get("email"),
        moveDate: get("moveDate"),
        movingFrom: get("movingFrom"),
        movingTo: get("movingTo"),
        source: get("source"),
        details: {
          propertyType: get("propertyType"),
          bedrooms: get("bedrooms"),
          pickupAccess: get("pickupAccess"),
          dropoffAccess: get("dropoffAccess"),
          preferredTime: get("preferredTime"),
          packingHelp: get("packingHelp"),
          specialItems: get("specialItems"),
          notes: get("notes"),
        },
      });
      onCreated(id);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <Dialog
      title="New lead"
      description="Add an enquiry that didn't come through the website."
      onClose={onClose}
      footer={
        <>
          <Btn variant="outline" onClick={onClose}>
            Cancel
          </Btn>
          <Btn type="submit" form={FORM_ID} disabled={busy}>
            {busy ? "Saving…" : "Add lead"}
          </Btn>
        </>
      }
    >
      <form id={FORM_ID} onSubmit={submit}>
        <Group title="Customer">
          <Field label="Name" required className="sm:col-span-2">
            {(id) => <TextInput id={id} name="name" required maxLength={120} autoComplete="off" autoFocus placeholder="Full name" />}
          </Field>
          <Field label="Phone" required>
            {(id) => <TextInput id={id} name="phone" type="tel" required inputMode="tel" placeholder="0412 345 678" />}
          </Field>
          <Field label="Email" required>
            {(id) => <TextInput id={id} name="email" type="email" required placeholder="name@example.com" />}
          </Field>
        </Group>

        <Group title="Move">
          <Field label="Pickup location" required>
            {(id) => <SuburbInput id={id} name="movingFrom" required placeholder="Start typing a suburb…" />}
          </Field>
          <Field label="Drop-off location" required>
            {(id) => <SuburbInput id={id} name="movingTo" required placeholder="Start typing a suburb…" />}
          </Field>
          <Field label="Move date" required>
            {(id) => <TextInput id={id} name="moveDate" type="date" min={today || undefined} required />}
          </Field>
          <Field label="Lead source" required>
            {(id) => (
              <Select id={id} name="source" required defaultValue="Phone call">
                {MANUAL_LEAD_SOURCES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </Group>

        <Group title="Move details" hint="Optional, same questions as the website.">
          {MOVE_DETAIL_SELECTS.map((field) => (
            <Field key={field.name} label={field.label}>
              {(id) => (
                <Select id={id} name={field.name} defaultValue="">
                  <option value="">Not specified</option>
                  {field.options.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          ))}
          <Field label="Any large or fragile items?" className="sm:col-span-2">
            {(id) => <TextInput id={id} name="specialItems" maxLength={500} placeholder="Piano, pool table, fridge, artwork…" />}
          </Field>
          <Field label="Notes" className="sm:col-span-2">
            {(id) => <TextArea id={id} name="notes" maxLength={2000} placeholder="Anything else the customer mentioned" />}
          </Field>
        </Group>

        {error && (
          <div className="mt-5">
            <Notice>{error}</Notice>
          </div>
        )}
      </form>
    </Dialog>
  );
}
