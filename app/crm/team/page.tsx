"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAction, useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import { Facts, SearchBox, Section, SidePanel, Tabs } from "@/components/crm/accounts/shared";
import { Icon } from "@/components/crm/icons";
import { useSession } from "@/components/crm/session";
import { CreatedDialog, DeleteDialog, MemberDialog, PasswordDialog, ROLE_HELP, type Member } from "@/components/crm/team/dialogs";
import { Btn, Chip, EmptyState, Face, Notice, Page, PageHeader, Spinner, cx, focusRing, type Tone } from "@/components/crm/ui";
import { agoText, dateTimeLabel } from "@/lib/crm/format";
import { ROLE_LABEL, canSee, itemFor, type Role } from "@/lib/crm/roles";
import { useNow } from "@/lib/crm/useNow";

type Row = FunctionReturnType<typeof api.crm.auth.team>[number];
type View = "all" | Role | "inactive";

const ROLE_TONE: Record<Role, Tone> = { admin: "grey", sales: "blue", operations: "violet", accounts: "green" };

function status(r: Row, now: number): { label: string; tone: Tone } {
  if (!r.active) return { label: "Deactivated", tone: "grey" };
  if ((r.lockedUntil ?? 0) > now) return { label: "Locked out", tone: "red" };
  if (r.lastLoginAt === null) return { label: "Not signed in yet", tone: "amber" };
  return { label: "Active", tone: "green" };
}

/** Admin: who can use the CRM, their role, and their sign-in. */
export default function TeamPage() {
  const { me } = useSession();
  const item = itemFor("team");
  if (item && !canSee(item, me.role)) {
    return (
      <Page>
        <EmptyState icon="shield" title="Only admins can manage the team" description="Ask an admin to add people or change roles." />
      </Page>
    );
  }
  return <Team />;
}

function Team() {
  const { token } = useSession();
  const now = useNow();
  const router = useRouter();
  const pathname = usePathname();
  const selected = useSearchParams().get("member");
  const rows = useQuery(api.crm.auth.team, { token });
  const [view, setView] = useState<View>("all");
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [created, setCreated] = useState<{ name: string; email: string; password: string; emailed: boolean } | null>(null);

  const all = rows ?? [];
  const inView = (r: Row, v: View) => (v === "all" ? r.active : v === "inactive" ? !r.active : r.active && r.role === v);
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = all
    .filter((r) => inView(r, view) && words.every((w) => `${r.name} ${r.email} ${ROLE_LABEL[r.role]}`.toLowerCase().includes(w)))
    .sort((a, b) => Number(b.isMe) - Number(a.isMe) || a.name.localeCompare(b.name));
  const open = (id: string | null) => router.replace(id ? `${pathname}?member=${id}` : pathname, { scroll: false });
  const openRow = all.find((r) => r._id === selected) ?? null;

  return (
    <div className="relative flex h-full min-h-0">
      <div className="min-w-0 flex-1 overflow-y-auto">
        <div className="crm-content mx-auto w-full max-w-[1240px] px-4 pt-7 pb-10 sm:px-6">
          <PageHeader
            title="Team"
            description="Everyone who can sign in to the CRM. Each person sees the desk for their role; admins see everything."
            actions={
              <Btn icon="plus" onClick={() => setAdding(true)}>
                Add team member
              </Btn>
            }
          />

          <div className="mt-6 flex flex-wrap items-end justify-between gap-3 border-b border-crm-border">
            <Tabs
              label="Team filters"
              value={view}
              onChange={setView}
              tabs={(["all", "sales", "operations", "accounts", "admin", "inactive"] as const).map((v) => ({
                id: v,
                label: v === "all" ? "All" : v === "inactive" ? "Deactivated" : ROLE_LABEL[v],
                count: rows ? all.filter((r) => inView(r, v)).length : null,
              }))}
            />
            <SearchBox value={q} onChange={setQ} placeholder="Search name or email…" label="Search team" />
          </div>

          {rows === undefined ? (
            <div className="grid place-items-center py-20">
              <Spinner />
            </div>
          ) : shown.length === 0 ? (
            <EmptyState
              icon={q.trim() ? "search" : "users"}
              title={q.trim() ? "No matches" : view === "inactive" ? "Nobody is deactivated" : "Nobody here yet"}
              description={q.trim() ? "Try a different name or email." : "Add a team member to give them access."}
            />
          ) : (
            <ul className="m-0 mt-1 list-none p-0">
              {shown.map((r) => {
                const st = status(r, now);
                return (
                  <li key={r._id} className="border-b border-crm-border last:border-b-0">
                    <button
                      type="button"
                      onClick={() => open(r._id)}
                      aria-current={selected === r._id ? "true" : undefined}
                      className={cx(
                        "flex min-h-[52px] w-full cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-crm-hover",
                        selected === r._id && "bg-crm-hover",
                        !r.active && "opacity-70",
                        focusRing,
                      )}
                    >
                      <Face name={r.name} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-[14px] text-crm-ink">{r.name}</span>
                          {r.isMe && <span className="text-[12px] text-crm-ink-400">(you)</span>}
                        </span>
                        <span className="block truncate text-[12.5px] text-crm-ink-400">{r.email}</span>
                      </span>
                      <span className="hidden w-28 shrink-0 md:block">
                        <Chip tone={ROLE_TONE[r.role]}>{ROLE_LABEL[r.role]}</Chip>
                      </span>
                      <span className="hidden w-40 shrink-0 text-[12.5px] text-crm-ink-400 lg:block">{r.lastLoginAt ? `Signed in ${agoText(r.lastLoginAt, now)}` : "Never signed in"}</span>
                      <span className="w-[130px] shrink-0 text-right">
                        <Chip tone={st.tone} dot>
                          {st.label}
                        </Chip>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {selected && (
        <SidePanel label="Team member" heading="Team member" onClose={() => open(null)}>
          {rows === undefined ? (
            <div className="grid place-items-center py-16">
              <Spinner />
            </div>
          ) : openRow === null ? (
            <p className="m-0 py-10 text-center text-[13px] text-crm-ink-400">This person isn&apos;t on the team any more.</p>
          ) : (
            <MemberPanel key={openRow._id} r={openRow} now={now} onDeleted={() => open(null)} />
          )}
        </SidePanel>
      )}

      {adding && (
        <MemberDialog
          member={null}
          onClose={() => setAdding(false)}
          onCreated={(info) => {
            setAdding(false);
            setCreated(info);
          }}
        />
      )}
      {created && <CreatedDialog info={created} onClose={() => setCreated(null)} />}
    </div>
  );
}

function MemberPanel({ r, now, onDeleted }: { r: Row; now: number; onDeleted: () => void }) {
  const { token } = useSession();
  const edit = useMutation(api.crm.auth.editStaff);
  const signOut = useMutation(api.crm.auth.signOutEverywhere);
  const welcome = useAction(api.crm.authNode.sendWelcome);
  const [dialog, setDialog] = useState<"edit" | "password" | "delete" | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const member: Member = { _id: r._id, name: r.name, email: r.email, role: r.role, active: r.active, commissionRate: r.commissionRate, isMe: r.isMe };
  const st = status(r, now);

  async function run(fn: () => Promise<unknown>, ok: string) {
    setBusy(true);
    setNote(null);
    try {
      await fn();
      setNote({ ok: true, text: ok });
    } catch (err) {
      const data = (err as { data?: unknown }).data;
      setNote({ ok: false, text: typeof data === "string" ? data : "That didn't work. Try again." });
    }
    setBusy(false);
  }

  return (
    <>
      <div className="flex items-center gap-3">
        <Face name={r.name} size="size-10" className="rounded-[10px] text-[13px]" />
        <div className="min-w-0">
          <h2 className="m-0 truncate text-[17px] font-semibold tracking-tight text-crm-ink">
            {r.name}
            {r.isMe && <span className="ms-1.5 text-[13px] font-normal text-crm-ink-400">(you)</span>}
          </h2>
          <div className="mt-0.5 flex gap-1.5">
            <Chip tone={ROLE_TONE[r.role]}>{ROLE_LABEL[r.role]}</Chip>
            <Chip tone={st.tone} dot>
              {st.label}
            </Chip>
          </div>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <Btn variant="outline" icon="note" onClick={() => setDialog("edit")}>
          Edit
        </Btn>
        <Btn variant="outline" icon="shield" onClick={() => setDialog("password")}>
          {r.isMe ? "Change password" : "Set password"}
        </Btn>
      </div>

      {note && (
        <div className="mt-3">
          {note.ok ? (
            <p role="status" className="m-0 flex items-center gap-1.5 text-[12.5px] text-crm-green-fg">
              <Icon name="check" size={14} /> {note.text}
            </p>
          ) : (
            <Notice>{note.text}</Notice>
          )}
        </div>
      )}

      <div className="mt-5">
        <Section title="Access">
          <Facts
            rows={[
              ["Email", r.email],
              ["Role", `${ROLE_LABEL[r.role]}: ${ROLE_HELP[r.role]}`],
              ["Commission", r.role === "sales" && r.commissionRate !== null ? `${r.commissionRate}% of booked value` : ""],
              ["Last sign-in", r.lastLoginAt ? `${dateTimeLabel(r.lastLoginAt)} (${agoText(r.lastLoginAt, now)})` : "Never"],
              ["Signed in now", r.signedIn ? "Yes" : "No"],
              ["Welcome email", r.welcomedAt ? `Sent ${agoText(r.welcomedAt, now)}` : "Not sent"],
              ["Added", dateTimeLabel(r.createdAt)],
            ]}
          />
        </Section>

        {!r.isMe && (
          <Section title="Actions">
            <div className="flex flex-col gap-2">
              {r.active && (
                <Btn
                  variant="outline"
                  icon="mail"
                  disabled={busy}
                  onClick={() => void run(() => welcome({ token, staffId: r._id, welcomeUrl: `${window.location.origin}/crm/login` }), `Sign-in link emailed to ${r.email}.`)}
                >
                  {r.welcomedAt ? "Resend sign-in email" : "Email sign-in link"}
                </Btn>
              )}
              {r.signedIn && (
                <Btn variant="outline" icon="logout" disabled={busy} onClick={() => void run(() => signOut({ token, staffId: r._id }), "Signed out on every device.")}>
                  Sign out everywhere
                </Btn>
              )}
              <Btn
                variant="outline"
                icon={r.active ? "x" : "check"}
                disabled={busy}
                onClick={() =>
                  void run(
                    () => edit({ token, staffId: r._id, name: r.name, email: r.email, role: r.role, active: !r.active, commissionRate: r.commissionRate }),
                    r.active ? "Deactivated. They can't sign in until you turn them back on." : "Reactivated. They can sign in again.",
                  )
                }
              >
                {r.active ? "Deactivate" : "Reactivate"}
              </Btn>
              <Btn variant="ghost" icon="trash" disabled={busy} onClick={() => setDialog("delete")} className="text-crm-red-fg hover:bg-crm-red-bg hover:text-crm-red-fg">
                Remove from team
              </Btn>
            </div>
          </Section>
        )}
      </div>

      {dialog === "edit" && <MemberDialog member={member} onClose={() => setDialog(null)} />}
      {dialog === "password" && <PasswordDialog member={member} onClose={() => setDialog(null)} />}
      {dialog === "delete" && (
        <DeleteDialog
          member={member}
          onClose={() => setDialog(null)}
          onDeleted={() => {
            setDialog(null);
            onDeleted();
          }}
        />
      )}
    </>
  );
}
