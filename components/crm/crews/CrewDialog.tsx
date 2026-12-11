"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { CREW_ROLES, EMPLOYMENT_TYPES, LICENCE_CLASSES } from "@/lib/crm/crews";
import { useSession } from "../session";
import { Btn, Dialog, Field, Notice, NumInput, Select, TextArea, TextInput } from "../ui";

export type CrewMember = FunctionReturnType<typeof api.crm.crews.list>[number];
export type CrewKind = CrewMember["kind"];
type Form = Omit<CrewMember, "_id" | "_creationTime" | "active" | "updatedAt">;

const blank = (kind: CrewKind): Form => ({
  kind,
  name: "",
  phone: "",
  email: "",
  role: CREW_ROLES[0],
  employment: EMPLOYMENT_TYPES[2],
  licence: LICENCE_CLASSES[0],
  businessName: "",
  abn: "",
  teamSize: 2,
  ownTruck: false,
  truckDetails: "",
  insuranceExpiry: "",
  hourlyRate: 0,
  notes: "",
});

/** Add or edit a crew member or sub-contractor. */
export function CrewDialog({ kind, existing, onClose, onSaved }: { kind: CrewKind; existing?: CrewMember; onClose: () => void; onSaved?: (id: Id<"crewMembers">) => void }) {
  const { token } = useSession();
  const create = useMutation(api.crm.crews.create);
  const update = useMutation(api.crm.crews.update);
  const [f, setF] = useState<Form>(() => {
    if (!existing) return blank(kind);
    const keys = Object.keys(blank(kind)) as (keyof Form)[];
    return Object.fromEntries(keys.map((k) => [k, existing[k]])) as Form;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<Form>) => setF((x) => ({ ...x, ...patch }));
  const crew = f.kind === "crew";

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (existing) {
        await update({ token, id: existing._id, ...f });
        onSaved?.(existing._id);
      } else {
        onSaved?.(await create({ token, ...f }));
      }
      onClose();
    } catch (err) {
      const data = (err as { data?: unknown }).data;
      setError(typeof data === "string" ? data : "Couldn't save. Try again.");
      setBusy(false);
    }
  }

  const title = `${existing ? "Edit" : "Add"} ${crew ? "crew member" : "sub-contractor"}`;

  return (
    <Dialog
      title={title}
      description={crew ? "Someone on your own team." : "An outside business that supplies movers (and maybe a truck)."}
      onClose={busy ? () => {} : onClose}
      footer={
        <>
          <Btn variant="ghost" disabled={busy} onClick={onClose}>
            Cancel
          </Btn>
          <Btn type="submit" form="crew-form" icon="check" disabled={busy}>
            {busy ? "Saving…" : existing ? "Save changes" : title}
          </Btn>
        </>
      }
    >
      <form id="crew-form" onSubmit={submit} className="flex flex-col gap-6">
        {!crew && (
          <Group title="Business">
            <Field label="Business name" required>
              {(id) => <TextInput id={id} autoFocus value={f.businessName} maxLength={120} onChange={(e) => set({ businessName: e.target.value })} placeholder="e.g. Northside Removals Pty Ltd" />}
            </Field>
            <Field label="ABN">{(id) => <TextInput id={id} inputMode="numeric" value={f.abn} maxLength={14} onChange={(e) => set({ abn: e.target.value })} placeholder="11 digits" />}</Field>
            <Field label="Movers they supply">{(id) => <NumInput id={id} step="1" suffix="people" value={f.teamSize} onChange={(n) => set({ teamSize: Math.round(n) })} />}</Field>
            <Field label="Public liability expiry">{(id) => <TextInput id={id} type="date" value={f.insuranceExpiry} onChange={(e) => set({ insuranceExpiry: e.target.value })} />}</Field>
          </Group>
        )}

        <Group title={crew ? "Person" : "Main contact"}>
          <Field label={crew ? "Full name" : "Contact name"} required={crew}>
            {(id) => <TextInput id={id} autoFocus={crew} value={f.name} maxLength={100} onChange={(e) => set({ name: e.target.value })} />}
          </Field>
          <Field label="Phone" required>
            {(id) => <TextInput id={id} type="tel" value={f.phone} maxLength={30} onChange={(e) => set({ phone: e.target.value })} placeholder="04xx xxx xxx" />}
          </Field>
          <Field label="Email">{(id) => <TextInput id={id} type="email" value={f.email} maxLength={200} onChange={(e) => set({ email: e.target.value })} />}</Field>
          {crew && (
            <Field label="Role">
              {(id) => (
                <Select id={id} value={f.role} onChange={(e) => set({ role: e.target.value })}>
                  {CREW_ROLES.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </Select>
              )}
            </Field>
          )}
        </Group>

        <Group title="Work">
          {crew && (
            <Field label="Employment">
              {(id) => (
                <Select id={id} value={f.employment} onChange={(e) => set({ employment: e.target.value })}>
                  {EMPLOYMENT_TYPES.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </Select>
              )}
            </Field>
          )}
          <Field label={crew ? "Driver licence" : "Drivers' licence class"}>
            {(id) => (
              <Select id={id} value={f.licence} onChange={(e) => set({ licence: e.target.value })}>
                {LICENCE_CLASSES.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={crew ? "Hourly pay rate" : "Hourly rate charged"}>
            {(id) => <NumInput id={id} prefix="$" suffix="/ hr" value={f.hourlyRate} onChange={(n) => set({ hourlyRate: n })} />}
          </Field>
          {!crew && (
            <label className="flex cursor-pointer items-center gap-2.5 self-end pb-2 text-[13.5px] text-crm-ink">
              <input type="checkbox" checked={f.ownTruck} onChange={(e) => set({ ownTruck: e.target.checked })} className="size-4 cursor-pointer accent-crm-ink" />
              Brings their own truck
            </label>
          )}
          {!crew && f.ownTruck && (
            <Field label="Truck details" className="sm:col-span-2">
              {(id) => <TextInput id={id} value={f.truckDetails} maxLength={200} onChange={(e) => set({ truckDetails: e.target.value })} placeholder="e.g. Large, 8 tonne, rego ABC123" />}
            </Field>
          )}
        </Group>

        <Field label="Notes">
          {(id) => <TextArea id={id} value={f.notes} maxLength={2000} onChange={(e) => set({ notes: e.target.value })} placeholder="Availability, skills, anything ops should know…" className="min-h-20" />}
        </Field>

        {error && <Notice>{error}</Notice>}
      </form>
    </Dialog>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="m-0 border-0 p-0">
      <legend className="mb-3 p-0 text-[12px] font-medium text-crm-ink-400">{title}</legend>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}
