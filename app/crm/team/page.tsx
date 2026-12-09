"use client";

import { useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { PageHeader } from "@/components/crm/CrmShell";
import { useSession } from "@/components/crm/session";
import { Icon } from "@/components/crm/icons";
import { Btn, Chip, Field, Loading, Modal, Notice, Panel, SelectInput, Tabs, TextInput, errorText, initials } from "@/components/crm/ui";
import { TeamAnalytics } from "@/components/crm/TeamAnalytics";
import type { Role } from "@/lib/crm/constants";

const ROLES: { id: Role; label: string; desc: string }[] = [
  { id: "admin", label: "Admin", desc: "Business dashboard, every page, staff accounts" },
  { id: "sales", label: "Sales", desc: "Sales dashboard, leads, quotations" },
  { id: "operations", label: "Operations", desc: "Dispatch, scheduling, crew, job sheets & invoices, accounts" },
];

export default function TeamPage() {
  const { token, me } = useSession();
  const staff = useQuery(api.crm.auth.listStaff, { token });
  const updateStaff = useMutation(api.crm.auth.updateStaff);
  const createStaff = useAction(api.crm.authNode.createStaff);
  const resetPassword = useAction(api.crm.authNode.resetPassword);
  const removeStaff = useMutation(api.crm.auth.removeStaff);
  const [deleteFor, setDeleteFor] = useState<{ id: Id<"staff">; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [adding, setAdding] = useState(false);
  const [resetFor, setResetFor] = useState<{ id: Id<"staff">; name: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<"performance" | "staff">("performance");

  if (me.role !== "admin") return <div className="py-16 text-center text-sm text-crm-ink-600">Only admins can manage staff.</div>;
  if (!staff) return <Loading />;

  async function run(fn: () => Promise<unknown>, ok?: string) {
    setErr(null);
    setNotice(null);
    try {
      await fn();
      if (ok) setNotice(ok);
      return true;
    } catch (e) {
      setErr(errorText(e));
      return false;
    }
  }

  return (
    <>
      <PageHeader
        title="Team"
        sub={
          tab === "performance"
            ? "Who closed how many leads, what they booked, invoiced and earned."
            : "Staff who can sign in to the CRM. Each role opens its own dashboard and only the pages it needs."
        }
        actions={
          tab === "staff" && (
            <Btn onClick={() => setAdding(true)}>
              <Icon name="plus" size={14} strokeWidth={2.5} />
              Add staff
            </Btn>
          )
        }
      />
      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { id: "performance", label: "Performance" },
          { id: "staff", label: "Staff accounts", badge: staff.length },
        ]}
      />
      {tab === "performance" && <TeamAnalytics />}
      {tab === "staff" && (
      <>
      {err && <Notice>{err}</Notice>}
      {notice && <Notice tone="success">{notice}</Notice>}

      <div className="overflow-x-auto rounded-xl border border-crm-border bg-crm-surface shadow-crm-xs">
        <table className="w-full min-w-[640px] border-collapse text-[13px]">
          <thead className="text-left text-xs text-crm-ink-600">
            <tr className="border-b border-crm-border">
              {["Name", "Email", "Role", "Commission", "Status", ""].map((h) => (
                <th key={h} className="px-4 py-2.5 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {staff.map((s) => (
              <tr key={s._id} className="border-t border-crm-fill first:border-t-0">
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-crm-fill text-[11px] font-semibold text-crm-ink-600">{initials(s.name)}</span>
                    <span className="font-medium text-crm-ink">{s.name}</span>
                    {s._id === me._id && <span className="text-xs text-crm-ink-400">(you)</span>}
                  </div>
                </td>
                <td className="px-4 py-2.5 text-crm-ink-600">{s.email}</td>
                <td className="px-4 py-2.5">
                  <SelectInput
                    value={s.role}
                    disabled={s._id === me._id}
                    onChange={(e) => run(() => updateStaff({ token, staffId: s._id, role: e.target.value as Role, active: s.active }))}
                    size="sm"
                    className="!w-36"
                    aria-label="Role"
                  >
                    {ROLES.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label}
                      </option>
                    ))}
                  </SelectInput>
                </td>
                <td className="px-4 py-2.5">
                  <div className="flex w-24 items-center rounded-lg border border-crm-border bg-crm-surface shadow-crm-xs focus-within:border-crm-accent">
                    <input
                      key={s.commissionRate ?? 0}
                      type="number"
                      min={0}
                      max={100}
                      step={0.5}
                      defaultValue={s.commissionRate ?? 0}
                      aria-label={`Commission % for ${s.name}`}
                      className="h-8 w-full min-w-0 bg-transparent px-2.5 text-[13px] tabular-nums text-crm-ink outline-none"
                      onBlur={(e) => {
                        const n = Number(e.target.value);
                        if (Number.isFinite(n) && n !== (s.commissionRate ?? 0)) {
                          void run(() => updateStaff({ token, staffId: s._id, role: s.role, active: s.active, commissionRate: n }), `Commission for ${s.name} set to ${n}%.`);
                        }
                      }}
                    />
                    <span className="pr-2.5 text-xs text-crm-ink-400">%</span>
                  </div>
                </td>
                <td className="px-4 py-2.5">
                  <Chip className={s.active ? "border-crm-green-bg bg-crm-green-bg text-crm-green-fg" : "border-crm-fill bg-crm-fill text-crm-ink-600"}>
                    {s.active ? "Active" : "Disabled"}
                  </Chip>
                </td>
                <td className="px-4 py-2.5 text-right">
                  {s._id !== me._id && (
                    <div className="flex justify-end gap-2">
                      <Btn size="sm" variant="secondary" onClick={() => setResetFor({ id: s._id, name: s.name })}>
                        Reset password
                      </Btn>
                      <Btn
                        size="sm"
                        variant={s.active ? "danger" : "secondary"}
                        onClick={() => run(() => updateStaff({ token, staffId: s._id, role: s.role, active: !s.active }))}
                      >
                        {s.active ? "Disable" : "Enable"}
                      </Btn>
                      <Btn
                        size="sm"
                        variant="ghost"
                        className="!w-8 !px-0 text-crm-ink-600 hover:!bg-crm-red-bg hover:!text-crm-red-fg"
                        title={`Delete ${s.name}`}
                        aria-label={`Delete ${s.name}`}
                        onClick={() => setDeleteFor({ id: s._id, name: s.name })}
                      >
                        <Icon name="trash" size={14} />
                      </Btn>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Panel title="Roles">
        <dl className="m-0 grid gap-x-6 gap-y-3 sm:grid-cols-3">
          {ROLES.map((r) => (
            <div key={r.id} className="flex flex-col gap-0.5">
              <dt className="text-[13px] font-medium text-crm-ink">{r.label}</dt>
              <dd className="m-0 text-xs text-crm-ink-600">{r.desc}</dd>
            </div>
          ))}
        </dl>
      </Panel>
      </>
      )}

      <Modal open={adding} onClose={() => setAdding(false)} title="Add staff member">
        <form
          className="flex flex-col gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const ok = await run(
              () =>
                createStaff({
                  token,
                  name: String(f.get("name")),
                  email: String(f.get("email")),
                  role: String(f.get("role")) as Role,
                  password: String(f.get("password")),
                }),
              "Staff member added — share their password with them securely.",
            );
            if (ok) setAdding(false);
          }}
        >
          <Field label="Name">{(id) => <TextInput id={id} name="name" required />}</Field>
          <Field label="Email (used to sign in)">{(id) => <TextInput id={id} name="email" type="email" required />}</Field>
          <Field label="Role">
            {(id) => (
              <SelectInput id={id} name="role" defaultValue="sales">
                {ROLES.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label} — {r.desc}
                  </option>
                ))}
              </SelectInput>
            )}
          </Field>
          <Field label="Temporary password" hint="At least 10 characters.">
            {(id) => <TextInput id={id} name="password" type="text" minLength={10} required autoComplete="new-password" />}
          </Field>
          {err && <Notice>{err}</Notice>}
          <div className="flex justify-end gap-2 border-t border-crm-fill pt-4">
            <Btn variant="secondary" onClick={() => setAdding(false)}>
              Cancel
            </Btn>
            <Btn type="submit">Add</Btn>
          </div>
        </form>
      </Modal>

      <Modal
        open={deleteFor !== null}
        onClose={() => setDeleteFor(null)}
        title={`Delete ${deleteFor?.name ?? ""}?`}
        footer={
          <>
            <Btn variant="secondary" onClick={() => setDeleteFor(null)}>
              Cancel
            </Btn>
            <Btn
              variant="danger"
              disabled={deleting}
              onClick={async () => {
                if (!deleteFor) return;
                setDeleting(true);
                const ok = await run(() => removeStaff({ token, staffId: deleteFor.id }), `${deleteFor.name} was deleted.`);
                setDeleting(false);
                if (ok) setDeleteFor(null);
              }}
            >
              {deleting ? "Deleting…" : "Delete permanently"}
            </Btn>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <p className="m-0 text-sm text-crm-ink-600">
            This removes <strong className="text-crm-ink">{deleteFor?.name}</strong>&apos;s account and signs them out everywhere. Leads they own become
            unassigned; their notes and calls stay on each lead&apos;s timeline. This can&apos;t be undone — use <em>Disable</em> instead if they might come back.
          </p>
          {err && <Notice>{err}</Notice>}
        </div>
      </Modal>

      <Modal open={resetFor !== null} onClose={() => setResetFor(null)} title={`Reset password · ${resetFor?.name ?? ""}`}>
        <form
          className="flex flex-col gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!resetFor) return;
            const f = new FormData(e.currentTarget);
            const ok = await run(
              () => resetPassword({ token, staffId: resetFor.id, password: String(f.get("password")) }),
              `Password reset for ${resetFor.name}. They've been signed out everywhere.`,
            );
            if (ok) setResetFor(null);
          }}
        >
          <Field label="New password" hint="At least 10 characters.">
            {(id) => <TextInput id={id} name="password" type="text" minLength={10} required autoComplete="new-password" />}
          </Field>
          {err && <Notice>{err}</Notice>}
          <div className="flex justify-end gap-2 border-t border-crm-fill pt-4">
            <Btn variant="secondary" onClick={() => setResetFor(null)}>
              Cancel
            </Btn>
            <Btn type="submit">Reset</Btn>
          </div>
        </form>
      </Modal>
    </>
  );
}
