"use client";

import { useState, type FormEvent } from "react";
import { useAction, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { ROLE_LABEL, type Role } from "@/lib/crm/roles";
import { Icon } from "../icons";
import { useSession } from "../session";
import { Btn, Dialog, Field, Notice, NumInput, TextInput, cx, focusRing } from "../ui";

export const ROLES: Role[] = ["sales", "operations", "accounts", "admin"];

export const ROLE_HELP: Record<Role, string> = {
  sales: "Leads, quotes and follow-ups.",
  operations: "Jobs, schedule, crews and job invoices.",
  accounts: "Invoices, payments, payouts and reports.",
  admin: "Everything, including this Team page.",
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MIN_PASSWORD = 10;

/** A readable random password (no look-alike characters). */
export function generatePassword(length = 14) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint32Array(length));
  const raw = Array.from(bytes, (b) => chars[b % chars.length]).join("");
  return `${raw.slice(0, 5)}-${raw.slice(5, 10)}-${raw.slice(10)}`;
}

function errorMessage(err: unknown, fallback: string) {
  const data = (err as { data?: unknown }).data;
  return typeof data === "string" ? data : fallback;
}

/** Password input with show/hide, generate and copy. */
export function PasswordInput({ id, value, onChange, autoFocus }: { id: string; value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  const [show, setShow] = useState(false);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex gap-2">
        <TextInput
          id={id}
          autoFocus={autoFocus}
          type={show ? "text" : "password"}
          autoComplete="new-password"
          value={value}
          maxLength={200}
          onChange={(e) => onChange(e.target.value)}
          className="min-w-0 flex-1 font-mono"
        />
        <Btn variant="outline" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"}>
          <Icon name={show ? "eye" : "eye"} size={15} className={show ? "" : "opacity-50"} />
        </Btn>
        <Btn
          variant="outline"
          onClick={() => {
            onChange(generatePassword());
            setShow(true);
          }}
        >
          Generate
        </Btn>
        <Btn variant="outline" icon={copied ? "check" : "copy"} disabled={!value} onClick={() => void copy()} aria-label="Copy password" />
      </div>
      <span className={cx("text-[12px]", value && value.length < MIN_PASSWORD ? "text-crm-amber-fg" : "text-crm-ink-400")}>At least {MIN_PASSWORD} characters.</span>
    </div>
  );
}

function RolePicker({ value, onChange, disabled }: { value: Role; onChange: (r: Role) => void; disabled?: boolean }) {
  return (
    <div role="radiogroup" aria-label="Role" className="grid gap-2 sm:grid-cols-2">
      {ROLES.map((r) => (
        <button
          key={r}
          type="button"
          role="radio"
          aria-checked={value === r}
          disabled={disabled}
          onClick={() => onChange(r)}
          className={cx(
            "cursor-pointer rounded-lg px-3 py-2 text-left ring-1 disabled:cursor-not-allowed disabled:opacity-60",
            value === r ? "bg-crm-fill ring-crm-ink" : "ring-crm-border hover:bg-crm-hover",
            focusRing,
          )}
        >
          <span className="block text-[13.5px] font-medium text-crm-ink">{ROLE_LABEL[r]}</span>
          <span className="block text-[12px] text-crm-ink-400">{ROLE_HELP[r]}</span>
        </button>
      ))}
    </div>
  );
}

export type Member = {
  _id: Id<"staff">;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  commissionRate: number | null;
  isMe: boolean;
};

/** Add a team member (with password), or edit one (without). */
export function MemberDialog({ member, onClose, onCreated }: { member: Member | null; onClose: () => void; onCreated?: (r: { name: string; email: string; password: string; emailed: boolean }) => void }) {
  const { token } = useSession();
  const create = useAction(api.crm.authNode.createStaff);
  const edit = useMutation(api.crm.auth.editStaff);
  const [name, setName] = useState(member?.name ?? "");
  const [email, setEmail] = useState(member?.email ?? "");
  const [role, setRole] = useState<Role>(member?.role ?? "sales");
  const [commission, setCommission] = useState(member?.commissionRate ?? 0);
  const [password, setPassword] = useState(() => (member ? "" : generatePassword()));
  const [sendWelcome, setSendWelcome] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const valid = name.trim() && EMAIL_RE.test(email.trim()) && (member || password.length >= MIN_PASSWORD);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (member) {
        await edit({ token, staffId: member._id, name, email, role, active: member.active, commissionRate: role === "sales" ? commission : null });
        onClose();
      } else {
        const res = await create({
          token,
          name,
          email,
          role,
          password,
          ...(role === "sales" ? { commissionRate: commission } : {}),
          ...(sendWelcome ? { welcomeUrl: `${window.location.origin}/crm/login` } : {}),
        });
        onCreated?.({ name: name.trim(), email: email.trim().toLowerCase(), password, emailed: res.emailed });
      }
    } catch (err) {
      setError(errorMessage(err, member ? "Couldn't save the changes. Try again." : "Couldn't add them. Try again."));
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={member ? `Edit ${member.name}` : "Add team member"}
      description={member ? "Changing the role or email signs them out so the new access applies straight away." : "They sign in at /crm/login with this email and password, and land on their role's desk."}
      onClose={busy ? () => {} : onClose}
      footer={
        <>
          <Btn variant="ghost" disabled={busy} onClick={onClose}>
            Cancel
          </Btn>
          <Btn type="submit" form="member-dialog" icon={member ? "check" : "plus"} disabled={!valid || busy}>
            {busy ? "Saving…" : member ? "Save changes" : "Add to team"}
          </Btn>
        </>
      }
    >
      <form id="member-dialog" onSubmit={submit} className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" required>
            {(id) => <TextInput id={id} autoFocus value={name} maxLength={100} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sam Taylor" />}
          </Field>
          <Field label="Work email" required>
            {(id) => <TextInput id={id} type="email" autoComplete="off" value={email} maxLength={200} onChange={(e) => setEmail(e.target.value)} placeholder="sam@themovera.com.au" />}
          </Field>
        </div>
        <Field label="Role" required>
          {() => <RolePicker value={role} onChange={setRole} disabled={member?.isMe} />}
        </Field>
        {member?.isMe && <p className="-mt-2 m-0 text-[12px] text-crm-ink-400">You can&apos;t change your own role.</p>}
        {role === "sales" && (
          <Field label="Commission (% of booked value)">
            {(id) => <NumInput id={id} suffix="%" step="0.5" value={commission} onChange={(n) => setCommission(Math.min(100, n))} className="w-32" />}
          </Field>
        )}
        {!member && (
          <>
            <Field label="Password" required>
              {(id) => <PasswordInput id={id} value={password} onChange={setPassword} />}
            </Field>
            <label className="flex cursor-pointer items-start gap-2.5 text-[13px] text-crm-ink">
              <input type="checkbox" checked={sendWelcome} onChange={(e) => setSendWelcome(e.target.checked)} className="mt-0.5 size-4 accent-[var(--color-crm-ink)]" />
              <span>
                Email them the sign-in link
                <span className="block text-[12px] text-crm-ink-400">The email never includes the password. Share that with them yourself.</span>
              </span>
            </label>
          </>
        )}
        {error && <Notice>{error}</Notice>}
      </form>
    </Dialog>
  );
}

/** Shown once after adding someone: the password to hand over. */
export function CreatedDialog({ info, onClose }: { info: { name: string; email: string; password: string; emailed: boolean }; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = `Movera CRM\nSign in: ${typeof window === "undefined" ? "" : window.location.origin}/crm/login\nEmail: ${info.email}\nPassword: ${info.password}`;
  return (
    <Dialog
      title={`${info.name} is on the team`}
      description={info.emailed ? `We emailed ${info.email} the sign-in link. Give them the password yourself.` : "Give them these sign-in details."}
      onClose={onClose}
      width="max-w-[460px]"
      footer={<Btn onClick={onClose}>Done</Btn>}
    >
      <div className="rounded-xl bg-crm-fill p-4 font-mono text-[13px] whitespace-pre-wrap text-crm-ink">{text}</div>
      <Btn
        variant="outline"
        icon={copied ? "check" : "copy"}
        className="mt-3"
        onClick={() => {
          void navigator.clipboard.writeText(text);
          setCopied(true);
        }}
      >
        {copied ? "Copied" : "Copy sign-in details"}
      </Btn>
      <p className="m-0 mt-3 text-[12.5px] text-crm-ink-400">This password isn&apos;t shown again. If it&apos;s lost, set a new one from their profile.</p>
    </Dialog>
  );
}

/** Admin sets a new password; the person is signed out everywhere. */
export function PasswordDialog({ member, onClose }: { member: Member; onClose: () => void }) {
  const { token } = useSession();
  const reset = useAction(api.crm.authNode.resetPassword);
  const [password, setPassword] = useState(generatePassword);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password.length < MIN_PASSWORD || busy) return;
    setBusy(true);
    setError(null);
    try {
      await reset({ token, staffId: member._id, password });
      setDone(true);
    } catch (err) {
      setError(errorMessage(err, "Couldn't set the password. Try again."));
    }
    setBusy(false);
  }

  if (done) {
    return (
      <Dialog title="Password set" description={`${member.name} has been signed out everywhere. Give them the new password.`} onClose={onClose} width="max-w-[440px]" footer={<Btn onClick={onClose}>Done</Btn>}>
        <div className="rounded-xl bg-crm-fill p-4 font-mono text-[14px] text-crm-ink">{password}</div>
        <Btn
          variant="outline"
          icon={copied ? "check" : "copy"}
          className="mt-3"
          onClick={() => {
            void navigator.clipboard.writeText(password);
            setCopied(true);
          }}
        >
          {copied ? "Copied" : "Copy password"}
        </Btn>
      </Dialog>
    );
  }
  return (
    <Dialog
      title={member.isMe ? "Change your password" : `Set a new password for ${member.name}`}
      description={member.isMe ? "You'll be signed out and need to sign in again." : "Their old password stops working and they're signed out everywhere. This also unlocks a locked account."}
      onClose={busy ? () => {} : onClose}
      width="max-w-[480px]"
      footer={
        <>
          <Btn variant="ghost" disabled={busy} onClick={onClose}>
            Cancel
          </Btn>
          <Btn type="submit" form="password-dialog" icon="check" disabled={password.length < MIN_PASSWORD || busy}>
            {busy ? "Saving…" : "Set password"}
          </Btn>
        </>
      }
    >
      <form id="password-dialog" onSubmit={submit} className="flex flex-col gap-4">
        <Field label="New password" required>
          {(id) => <PasswordInput id={id} autoFocus value={password} onChange={setPassword} />}
        </Field>
        {error && <Notice>{error}</Notice>}
      </form>
    </Dialog>
  );
}

/** Permanent delete, confirmed by typing the person's first name. */
export function DeleteDialog({ member, onClose, onDeleted }: { member: Member; onClose: () => void; onDeleted: () => void }) {
  const { token } = useSession();
  const remove = useMutation(api.crm.auth.removeStaff);
  const first = member.name.split(/\s+/)[0] || member.name;
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ok = typed.trim().toLowerCase() === first.toLowerCase();

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ok || busy) return;
    setBusy(true);
    try {
      await remove({ token, staffId: member._id });
      onDeleted();
    } catch (err) {
      setError(errorMessage(err, "Couldn't remove them. Try again."));
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={`Remove ${member.name}?`}
      description="This deletes their account for good and signs them out. Their leads become unassigned. Quotes, jobs and payments they recorded stay, shown as “Former staff”."
      onClose={busy ? () => {} : onClose}
      width="max-w-[460px]"
      footer={
        <>
          <Btn variant="ghost" disabled={busy} onClick={onClose}>
            Cancel
          </Btn>
          <Btn type="submit" form="delete-dialog" icon="trash" disabled={!ok || busy} className="bg-crm-red-fg text-white hover:opacity-90">
            {busy ? "Removing…" : "Remove for good"}
          </Btn>
        </>
      }
    >
      <form id="delete-dialog" onSubmit={submit} className="flex flex-col gap-3">
        <p className="m-0 text-[13px] text-crm-ink-600">Only need to stop them signing in for now? Use Deactivate instead; you can turn it back on later.</p>
        <Field label={`Type “${first}” to confirm`}>{(id) => <TextInput id={id} autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />}</Field>
        {error && <Notice>{error}</Notice>}
      </form>
    </Dialog>
  );
}
