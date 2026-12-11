"use client";

import { useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Icon } from "@/components/crm/icons";
import { CrewDialog, type CrewKind, type CrewMember } from "@/components/crm/crews/CrewDialog";
import { useSession } from "@/components/crm/session";
import { Btn, Chip, EmptyState, Face, IconBtn, Notice, Page, PageHeader, Spinner, countSquare, cx, focusRing } from "@/components/crm/ui";
import { moveDateLabel } from "@/lib/crm/format";
import { canSee, itemFor } from "@/lib/crm/roles";
import { audCents } from "@/lib/quote";

type View = "all" | CrewKind | "archived";

const display = (m: CrewMember) => (m.kind === "subcontractor" ? m.businessName || m.name : m.name);

function matches(m: CrewMember, q: string) {
  if (!q) return true;
  const hay = [m.name, m.businessName, m.phone, m.email, m.role, m.abn, m.truckDetails].join(" ").toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .every((w) => hay.includes(w));
}

/** YYYY-MM-DD → days from today (local). */
function daysUntil(ymd: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const t = new Date();
  t.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - t.getTime()) / 86_400_000);
}

/** Own crew and sub-contractors: who can be put on a job. */
export default function CrewsPage() {
  const { me } = useSession();
  const item = itemFor("crews");
  if (item && !canSee(item, me.role)) {
    return (
      <Page>
        <EmptyState icon="shield" title="You don't have access to this page" description="Crews isn't part of your workspace. Ask an admin if you need it." />
      </Page>
    );
  }
  return <Crews />;
}

function Crews() {
  const { token } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const selected = useSearchParams().get("member");
  const roster = useQuery(api.crm.crews.list, { token });
  const [view, setView] = useState<View>("all");
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState<CrewKind | null>(null);
  const [editing, setEditing] = useState<CrewMember | null>(null);

  const list = roster ?? [];
  const inView = (m: CrewMember, v: View) => (v === "archived" ? !m.active : m.active && (v === "all" || m.kind === v));
  const shown = list.filter((m) => inView(m, view) && matches(m, q.trim()));
  const openMember = list.find((m) => m._id === selected) ?? null;
  const open = (id: string | null) => router.replace(id ? `${pathname}?member=${id}` : pathname, { scroll: false });

  return (
    <div className="relative flex h-full min-h-0">
      <div className="min-w-0 flex-1 overflow-y-auto">
        <div className="crm-content mx-auto w-full max-w-[1240px] px-4 pt-7 pb-10 sm:px-6">
          <PageHeader
            title="Crews"
            description="Your own crew and the sub-contractors you use. Active people show up when you schedule a job."
            actions={
              <div className="flex gap-2">
                <Btn variant="outline" icon="plus" onClick={() => setAdding("subcontractor")}>
                  Sub-contractor
                </Btn>
                <Btn icon="plus" onClick={() => setAdding("crew")}>
                  Crew member
                </Btn>
              </div>
            }
          />

          <div className="mt-6 flex flex-wrap items-end justify-between gap-3 border-b border-crm-border">
            <nav aria-label="Filter roster" className="-mb-px flex min-w-0 gap-4 overflow-x-auto">
              {(["all", "crew", "subcontractor", "archived"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={view === v}
                  onClick={() => setView(v)}
                  className={cx(
                    "flex h-10 shrink-0 cursor-pointer items-center gap-1.5 border-b-2 text-[13.5px] transition-colors",
                    view === v ? "border-crm-ink font-medium text-crm-ink" : "border-transparent text-crm-ink-400 hover:text-crm-ink",
                    focusRing,
                  )}
                >
                  {{ all: "All", crew: "Crew", subcontractor: "Sub-contractors", archived: "Archived" }[v]}
                  <span className={cx(countSquare, "h-5 min-w-5 text-[11.5px]")}>{roster ? list.filter((m) => inView(m, v)).length : "–"}</span>
                </button>
              ))}
            </nav>
            <label className="mb-2 flex h-8 w-full items-center gap-2 rounded-lg border border-crm-border bg-crm-surface px-2.5 focus-within:border-crm-accent sm:w-64">
              <Icon name="search" size={14} className="text-crm-ink-400" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search name, phone, ABN…"
                aria-label="Search crews"
                className="min-w-0 flex-1 bg-transparent text-[13px] text-crm-ink placeholder:text-crm-ink-400 focus:outline-none"
              />
            </label>
          </div>

          {roster === undefined ? (
            <div className="grid place-items-center py-20">
              <Spinner />
            </div>
          ) : list.length === 0 ? (
            <EmptyState
              icon="users"
              title="No crew yet"
              description="Add your crew members and sub-contractors so you can put them on jobs."
              action={
                <Btn icon="plus" onClick={() => setAdding("crew")}>
                  Add crew member
                </Btn>
              }
            />
          ) : shown.length === 0 ? (
            <EmptyState icon="search" title="No one here" description={q.trim() ? "Try a different name or phone." : "No one matches this filter."} />
          ) : (
            <ul className="m-0 mt-1 list-none p-0">
              {shown.map((m) => (
                <MemberRow key={m._id} m={m} active={m._id === selected} onOpen={() => open(m._id)} />
              ))}
            </ul>
          )}
        </div>
      </div>

      {selected && <MemberPanel key={selected} m={openMember} loading={roster === undefined} onClose={() => open(null)} onEdit={setEditing} />}
      {adding && <CrewDialog kind={adding} onClose={() => setAdding(null)} onSaved={(id) => open(id)} />}
      {editing && <CrewDialog kind={editing.kind} existing={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function InsuranceChip({ ymd }: { ymd: string }) {
  const d = daysUntil(ymd);
  if (d === null) return null;
  if (d < 0) return <Chip tone="red">Insurance expired</Chip>;
  if (d <= 30) return <Chip tone="amber">Insurance due in {d}d</Chip>;
  return null;
}

function MemberRow({ m, active, onOpen }: { m: CrewMember; active: boolean; onOpen: () => void }) {
  const sub = m.kind === "subcontractor";
  return (
    <li className="border-b border-crm-border last:border-b-0">
      <button
        type="button"
        onClick={onOpen}
        aria-current={active || undefined}
        className={cx(
          "flex min-h-[52px] w-full cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-left transition-colors hover:bg-crm-hover",
          active && "bg-crm-fill hover:bg-crm-fill",
          !m.active && "opacity-60",
          focusRing,
        )}
      >
        <Face name={display(m) || "?"} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-[14px] text-crm-ink">{display(m)}</span>
            {sub && m.insuranceExpiry && <InsuranceChip ymd={m.insuranceExpiry} />}
          </span>
          <span className="block truncate text-[12.5px] text-crm-ink-400">
            {sub ? [m.name, `${m.teamSize} movers`, m.ownTruck ? "own truck" : ""].filter(Boolean).join(" · ") : [m.role, m.employment].join(" · ")}
          </span>
        </span>
        <span className="hidden w-36 shrink-0 text-[12.5px] text-crm-ink-600 md:block">{m.phone}</span>
        <span className="hidden w-28 shrink-0 text-[12.5px] text-crm-ink-600 lg:block">{m.licence !== "None" ? `Licence ${m.licence}` : "No licence"}</span>
        <span className="w-20 shrink-0 text-right text-[12.5px] tabular-nums text-crm-ink-600">{m.hourlyRate ? `${audCents(m.hourlyRate)}/hr` : "—"}</span>
        <span className="hidden w-[118px] shrink-0 text-right sm:block">
          {!m.active ? (
            <Chip tone="grey">Archived</Chip>
          ) : sub ? (
            <Chip tone="violet" dot>
              Sub-contractor
            </Chip>
          ) : (
            <Chip tone="cyan" dot>
              Crew
            </Chip>
          )}
        </span>
      </button>
    </li>
  );
}

const prop = "grid min-h-8 grid-cols-[8rem_minmax(0,1fr)] items-start gap-2 py-1 text-[13px]";
function Prop({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={prop}>
      <dt className="pt-px text-crm-ink-400">{label}</dt>
      <dd className="m-0 min-w-0 break-words text-crm-ink">{children || <span className="text-crm-ink-400">—</span>}</dd>
    </div>
  );
}

const panelAction = "inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-crm-border text-[13px] font-medium text-crm-ink hover:bg-crm-fill";

function MemberPanel({ m, loading, onClose, onEdit }: { m: CrewMember | null; loading: boolean; onClose: () => void; onEdit: (m: CrewMember) => void }) {
  const { token } = useSession();
  const setActive = useMutation(api.crm.crews.setActive);
  const [error, setError] = useState<string | null>(null);
  const sub = m?.kind === "subcontractor";

  return (
    <aside
      aria-label="Crew details"
      className="animate-crm-fade absolute inset-y-0 right-0 z-20 flex w-[min(24rem,100%)] flex-col border-l border-crm-border bg-crm-surface shadow-crm-dialog xl:static xl:z-auto xl:shadow-none"
    >
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-crm-border px-3">
        <span className="text-[13px] font-medium text-crm-ink-600">{sub ? "Sub-contractor" : "Crew member"}</span>
        <IconBtn icon="x" label="Close" onClick={onClose} />
      </div>

      {loading ? (
        <div className="grid flex-1 place-items-center">
          <Spinner />
        </div>
      ) : m === null ? (
        <p className="m-0 px-4 py-10 text-center text-[13px] text-crm-ink-400">This entry no longer exists.</p>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5">
          <div className="flex items-center gap-3">
            <Face name={display(m) || "?"} size="size-10" className="rounded-[10px] text-[13px]" />
            <div className="min-w-0">
              <h2 className="m-0 truncate text-[17px] font-semibold tracking-tight text-crm-ink">{display(m)}</h2>
              <div className="mt-0.5 flex gap-1.5">
                {!m.active ? <Chip tone="grey">Archived</Chip> : sub ? <Chip tone="violet" dot>Sub-contractor</Chip> : <Chip tone="cyan" dot>Crew</Chip>}
                {sub && m.insuranceExpiry && <InsuranceChip ymd={m.insuranceExpiry} />}
              </div>
            </div>
          </div>

          <div className="mt-4 flex gap-2">
            {m.phone && (
              <a href={`tel:${m.phone.replace(/\s+/g, "")}`} className={cx(panelAction, focusRing)}>
                <Icon name="phone" size={14} /> Call
              </a>
            )}
            {m.email && (
              <a href={`mailto:${m.email}`} className={cx(panelAction, focusRing)}>
                <Icon name="mail" size={14} /> Email
              </a>
            )}
          </div>
          <Btn variant="outline" icon="note" onClick={() => onEdit(m)} className="mt-2 h-9 w-full">
            Edit details
          </Btn>

          {sub && (
            <>
              <h3 className="m-0 mt-6 mb-1 text-[12px] font-medium text-crm-ink-400">Business</h3>
              <dl className="m-0">
                <Prop label="Business">{m.businessName}</Prop>
                <Prop label="ABN">{m.abn && m.abn.replace(/^(\d{2})(\d{3})(\d{3})(\d{3})$/, "$1 $2 $3 $4")}</Prop>
                <Prop label="Movers supplied">{String(m.teamSize)}</Prop>
                <Prop label="Own truck">{m.ownTruck ? m.truckDetails || "Yes" : "No"}</Prop>
                <Prop label="Insurance expiry">{m.insuranceExpiry && moveDateLabel(m.insuranceExpiry)}</Prop>
              </dl>
            </>
          )}

          <h3 className="m-0 mt-5 mb-1 text-[12px] font-medium text-crm-ink-400">{sub ? "Main contact" : "Contact"}</h3>
          <dl className="m-0">
            <Prop label="Name">{m.name}</Prop>
            <Prop label="Phone">{m.phone}</Prop>
            <Prop label="Email">{m.email}</Prop>
          </dl>

          <h3 className="m-0 mt-5 mb-1 text-[12px] font-medium text-crm-ink-400">Work</h3>
          <dl className="m-0">
            {!sub && <Prop label="Role">{m.role}</Prop>}
            {!sub && <Prop label="Employment">{m.employment}</Prop>}
            <Prop label="Licence">{m.licence}</Prop>
            <Prop label={sub ? "Rate charged" : "Pay rate"}>{m.hourlyRate ? `${audCents(m.hourlyRate)}/hr` : ""}</Prop>
            <Prop label="Notes">{m.notes}</Prop>
          </dl>

          <div className="mt-6 border-t border-crm-border pt-4">
            <Btn
              variant="ghost"
              icon={m.active ? undefined : "swap"}
              onClick={() => {
                setError(null);
                setActive({ token, id: m._id, active: !m.active }).catch(() => setError("Couldn't update. Try again."));
              }}
            >
              {m.active ? "Archive" : "Restore"}
            </Btn>
            <p className="m-0 mt-1 text-[12px] text-crm-ink-400">
              {m.active ? "Archived people are hidden when scheduling. Past schedules keep their name." : "Restore to offer them when scheduling again."}
            </p>
            {error && (
              <div className="mt-2">
                <Notice>{error}</Notice>
              </div>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
