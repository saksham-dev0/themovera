"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { PageHeader } from "@/components/crm/CrmShell";
import { JobModal, draftFromJob, draftFromLead, type JobDraft } from "@/components/crm/JobModal";
import { AssignLeadModal } from "@/components/crm/AssignLeadModal";
import { ScheduleCalendar } from "@/components/crm/Calendar";
import { useCan, useSession } from "@/components/crm/session";
import { Icon } from "@/components/crm/icons";
import { Btn, Chip, Empty, Field, FilterButton, Loading, Modal, Notice, NumberInput, Panel, SelectInput, Tabs, TextArea, TextInput, errorText, linkBtn, metaChip } from "@/components/crm/ui";
import { RESOURCE_KINDS, TIME_SLOTS, jobStatusMeta, slotMeta, type ResourceKind } from "@/lib/crm/constants";
import { addDays, shortDate, telHref } from "@/lib/crm/format";
import { useClock } from "@/lib/crm/useClock";
import { TRUCKS } from "@/convex/crm/quoteMath";
import { BillingTab } from "@/components/crm/billing/BillingTab";
import Link from "next/link";

type Tab = "ready" | "week" | "day" | "crew" | "billing";
const TAB_IDS: Tab[] = ["ready", "week", "day", "crew", "billing"];

export default function OperationsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Operations />
    </Suspense>
  );
}

function Operations() {
  const { token } = useSession();
  const { today } = useClock(30);
  const params = useSearchParams();
  const ready = useQuery(api.crm.operations.readyToSchedule, { token });
  const tabParam = params.get("tab") as Tab | null;
  const [tab, setTab] = useState<Tab>(tabParam && TAB_IDS.includes(tabParam) ? tabParam : params.get("date") ? "day" : "ready");
  const [draft, setDraft] = useState<JobDraft | null>(null);
  const [assign, setAssign] = useState<{ date?: string; assigneeIds?: Id<"resources">[]; name?: string } | null>(null);

  const tabs: { id: Tab; label: string; badge?: number }[] = [
    { id: "ready", label: "Ready to schedule", badge: ready?.length },
    { id: "week", label: "Calendar" },
    { id: "day", label: "Dispatch board" },
    { id: "crew", label: "Crew & sub-contractors" },
    { id: "billing", label: "Job sheets & invoices" },
  ];

  return (
    <>
      <PageHeader title="Operations" sub="Schedule booked jobs, assign truckers and sub-contractors, run the day, then close jobs out with a job sheet and invoice." />

      <div className="flex flex-col gap-3">
        <Tabs value={tab} onChange={setTab} items={tabs} />
        {(tab === "ready" || tab === "day") && <SlotLegend />}
      </div>

      {tab === "ready" && <ReadyList rows={ready} onSchedule={setDraft} />}
      {tab === "week" && <ScheduleCalendar today={today} onOpen={setDraft} onAdd={(date) => setAssign({ date })} />}
      {tab === "day" && <DayBoard initialDate={params.get("date") ?? today} onOpen={setDraft} />}
      {tab === "crew" && <CrewList today={today} onAssign={(r) => setAssign({ assigneeIds: [r._id], name: r.name })} />}
      {tab === "billing" && <BillingTab today={today} />}

      <AssignLeadModal
        open={assign !== null}
        onClose={() => setAssign(null)}
        title={assign?.name ? `Assign ${assign.name} to a lead` : assign?.date ? `Assign a lead on ${shortDate(assign.date)}` : undefined}
        preset={assign ?? undefined}
        onPick={(d) => {
          setAssign(null);
          setDraft(d);
        }}
      />
      <JobModal draft={draft} onClose={() => setDraft(null)} />
    </>
  );
}

function SlotLegend() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5">
      {TIME_SLOTS.map((s) => (
        <span key={s.id} className="inline-flex items-center gap-1.5 text-xs text-crm-ink-600">
          <span className={`h-2 w-2 rounded-[2px] ${s.dot}`} />
          {s.label} <span className="text-crm-ink-400">{s.window}</span>
        </span>
      ))}
    </div>
  );
}

// ───────────────────────────── Ready to schedule ─────────────────────────────

type ReadyRow = FunctionReturnType<typeof api.crm.operations.readyToSchedule>[number];

function ReadyList({ rows, onSchedule }: { rows: ReadyRow[] | undefined; onSchedule: (d: JobDraft) => void }) {
  const can = useCan();
  if (!rows) return <Loading />;
  if (rows.length === 0) return <Empty>No booked leads waiting. Leads marked “Closed – Booked” in Sales appear here.</Empty>;
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {rows.map((r) => (
        <div key={r.leadId} className="flex min-w-0 flex-col gap-3 rounded-xl border border-crm-border bg-crm-surface shadow-crm-xs p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="truncate text-sm font-semibold text-crm-ink">{r.name}</span>
              <a href={telHref(r.phone)} className="w-fit text-[13px] text-crm-accent-deep no-underline hover:underline">
                {r.phone}
              </a>
            </div>
            {r.reference && <span className="text-xs tabular-nums text-crm-ink-400">#{r.reference}</span>}
          </div>
          <div className="flex flex-col gap-0.5 text-[13px]">
            <span className="truncate text-crm-ink">{r.movingFrom}</span>
            <span className="truncate text-crm-ink-600">→ {r.movingTo || "—"}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Chip className={metaChip}>{shortDate(r.moveDate)}</Chip>
            {r.bedrooms && <Chip className={metaChip}>{r.bedrooms}</Chip>}
            <Chip className={metaChip}>
              {r.crewSize} crew · {r.trucks} truck · {r.estimatedHours}h
            </Chip>
            {r.preferredTime && <Chip className={metaChip}>Prefers {r.preferredTime.split(" (")[0]}</Chip>}
          </div>
          {can("operations") && (
            <Btn className="mt-auto w-full" onClick={() => onSchedule(draftFromLead(r))}>
              Schedule & assign
            </Btn>
          )}
        </div>
      ))}
    </div>
  );
}

// ─────────────────────────────── Week board ───────────────────────────────

function useResourceNames(token: string) {
  const resources = useQuery(api.crm.operations.listResources, { token, includeInactive: true });
  return useMemo(() => new Map((resources ?? []).map((r) => [r._id, r])), [resources]);
}

function JobCard({ job, names, onOpen, compact = false }: { job: Doc<"jobs">; names: Map<Id<"resources">, Doc<"resources">>; onOpen: () => void; compact?: boolean }) {
  const slot = slotMeta(job.timeSlot);
  const st = jobStatusMeta(job.status);
  const who = job.assigneeIds.map((id) => names.get(id)?.name ?? "?");
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`w-full rounded-lg border border-l-[3px] px-2.5 py-2 text-left cursor-pointer transition-shadow hover:shadow-crm-sm ${slot.card} ${
        job.status === "cancelled" ? "opacity-50 line-through" : ""
      }`}
    >
      <div className={`flex items-center justify-between gap-1 text-[11px] font-semibold ${slot.text}`}>
        <span>
          {job.startTime ?? slot.window}
        </span>
        {!compact && <span className="font-semibold">{job.estimatedHours}h</span>}
      </div>
      <div className="truncate text-[13px] font-semibold text-crm-ink">{job.customerName}</div>
      {!compact && <div className="truncate text-[11px] text-crm-ink-600">{job.pickupAddress}</div>}
      <div className="mt-1 flex flex-wrap items-center gap-1">
        {who.length ? (
          <span className="truncate text-[11px] text-crm-ink-600">{who.join(", ")}</span>
        ) : (
          <Chip className="border-crm-red-bg bg-crm-red-bg text-crm-red-fg">Unassigned</Chip>
        )}
        {job.status !== "unassigned" && job.status !== "assigned" && <Chip className={st.chip}>{st.label}</Chip>}
      </div>
    </button>
  );
}

// ───────────────────────────── Dispatch (day) board ─────────────────────────────

function DayBoard({ initialDate, onOpen }: { initialDate: string; onOpen: (d: JobDraft) => void }) {
  const { token } = useSession();
  const [date, setDate] = useState(initialDate);
  const jobs = useQuery(api.crm.operations.listJobs, { token, from: date, to: date });
  const resources = useQuery(api.crm.operations.listResources, { token });
  const names = useResourceNames(token);
  const setJobStatus = useMutation(api.crm.operations.setJobStatus);

  if (!jobs || !resources) return <Loading />;
  const live = jobs.filter((j) => j.status !== "cancelled");
  const unassigned = live.filter((j) => j.assigneeIds.length === 0);
  const busy = new Set(live.flatMap((j) => j.assigneeIds));

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Btn variant="secondary" className="!w-[38px] !px-0" onClick={() => setDate(addDays(date, -1))} aria-label="Previous day">
          <Icon name="chevronLeft" size={16} />
        </Btn>
        <TextInput type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="!w-auto" aria-label="Date" />
        <Btn variant="secondary" className="!w-[38px] !px-0" onClick={() => setDate(addDays(date, 1))} aria-label="Next day">
          <Icon name="chevronRight" size={16} />
        </Btn>
        <span className="ml-1 text-sm font-semibold text-crm-ink">{shortDate(date)}</span>
        <span className="ml-auto text-xs text-crm-ink-600">
          {live.length} jobs · {resources.filter((r) => !busy.has(r._id)).length} crew free
        </span>
      </div>

      <div className="overflow-x-auto rounded-xl border border-crm-border bg-crm-surface shadow-crm-xs p-2">
        <table className="w-full min-w-[1000px] border-separate border-spacing-1 text-sm">
          <thead>
            <tr>
              <th className="w-48 px-2 text-left text-xs font-medium text-crm-ink-600">Crew / truck</th>
              {TIME_SLOTS.map((s) => (
                <th key={s.id} className="px-2 py-1.5 text-left text-xs font-medium text-crm-ink-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className={`h-2 w-2 rounded-[2px] ${s.dot}`} />
                    {s.label} <span className="font-normal text-crm-ink-400">{s.window}</span>
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {unassigned.length > 0 && (
              <tr>
                <td className="rounded-lg bg-crm-red-bg px-2.5 py-2 align-top text-xs font-semibold text-crm-red-fg">
                  <span className="inline-flex items-center gap-1.5">
                    <Icon name="alert" size={13} />
                    Unassigned ({unassigned.length})
                  </span>
                </td>
                {TIME_SLOTS.map((s) => (
                  <td key={s.id} className="align-top">
                    <div className="flex flex-col gap-1">
                      {unassigned.filter((j) => j.timeSlot === s.id).map((j) => (
                        <JobCard key={j._id} job={j} names={names} compact onOpen={() => onOpen(draftFromJob(j))} />
                      ))}
                    </div>
                  </td>
                ))}
              </tr>
            )}
            {resources.map((r) => {
              const mine = live.filter((j) => j.assigneeIds.includes(r._id));
              const kind = RESOURCE_KINDS.find((k) => k.id === r.kind);
              return (
                <tr key={r._id}>
                  <td className="rounded-lg px-2.5 py-2 align-top">
                    <div className="flex items-center gap-1.5 text-[13px] font-semibold text-crm-ink">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${mine.length ? "bg-crm-amber" : "bg-crm-green"}`} title={mine.length ? "Booked" : "Free"} />
                      {kind && <Icon name={kind.icon} size={14} className="shrink-0 text-crm-ink-400" />}
                      <span className="truncate">{r.name}</span>
                    </div>
                    <div className="text-xs text-crm-ink-600">{[r.truckSize, r.crewSize && `${r.crewSize} crew`].filter(Boolean).join(" · ") || kind?.label}</div>
                  </td>
                  {TIME_SLOTS.map((s) => (
                    <td key={s.id} className="rounded-lg bg-crm-fill/70 p-1 align-top">
                      <div className="flex flex-col gap-1">
                        {mine.filter((j) => j.timeSlot === s.id).map((j) => (
                          <JobCard key={j._id} job={j} names={names} compact onOpen={() => onOpen(draftFromJob(j))} />
                        ))}
                      </div>
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {live.length > 0 && (
        <Panel title="Run sheet" sub="Update status as the day goes">
          <div className="flex flex-col divide-y divide-crm-fill">
            {live
              .sort((a, b) => TIME_SLOTS.findIndex((s) => s.id === a.timeSlot) - TIME_SLOTS.findIndex((s) => s.id === b.timeSlot))
              .map((j) => {
                const slot = slotMeta(j.timeSlot);
                return (
                  <div key={j._id} className="flex flex-wrap items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                    <span className={`h-2 w-2 rounded-[2px] ${slot.dot}`} />
                    <span className="w-24 text-xs tabular-nums text-crm-ink-600">{j.startTime ?? slot.window}</span>
                    <span className="min-w-40 flex-1 text-sm font-medium text-crm-ink">{j.customerName}</span>
                    <div className="flex gap-1">
                      {(["confirmed", "in_progress", "completed"] as const).map((s) => (
                        <Btn
                          key={s}
                          size="sm"
                          variant={j.status === s ? "primary" : "secondary"}
                          onClick={() => void setJobStatus({ token, jobId: j._id, status: s })}
                        >
                          {jobStatusMeta(s).label}
                        </Btn>
                      ))}
                      <Link href={`/crm/operations/jobs/${j._id}`} className={linkBtn}>
                        <Icon name="file" size={14} />
                        Job sheet & invoice
                      </Link>
                    </div>
                  </div>
                );
              })}
          </div>
        </Panel>
      )}
    </>
  );
}

// ─────────────────────────── Crew & sub-contractors ───────────────────────────

type ResourceForm = {
  resourceId?: Id<"resources">;
  name: string;
  kind: ResourceKind;
  phone: string;
  email: string;
  abn: string;
  truckSize: string;
  crewSize: number;
  hourlyCost: number;
  notes: string;
  active: boolean;
};

const blankResource: ResourceForm = {
  name: "",
  kind: "trucker",
  phone: "",
  email: "",
  abn: "",
  truckSize: "",
  crewSize: 2,
  hourlyCost: 0,
  notes: "",
  active: true,
};

function CrewList({ today, onAssign }: { today: string; onAssign: (r: Doc<"resources">) => void }) {
  const { token } = useSession();
  const can = useCan();
  const resources = useQuery(api.crm.operations.listResources, { token, includeInactive: true });
  const upcoming = useQuery(api.crm.operations.resourceJobs, { token, from: today });
  const [kind, setKind] = useState<ResourceKind | "all">("all");
  const save = useMutation(api.crm.operations.saveResource);
  const [form, setForm] = useState<ResourceForm | null>(null);
  const [err, setErr] = useState<string | null>(null);

  if (!resources) return <Loading />;

  async function submit() {
    if (!form) return;
    setErr(null);
    try {
      await save({
        token,
        resourceId: form.resourceId,
        name: form.name,
        kind: form.kind,
        phone: form.phone,
        email: form.email || undefined,
        abn: form.abn || undefined,
        truckSize: form.truckSize || undefined,
        crewSize: form.crewSize,
        hourlyCost: form.hourlyCost || undefined,
        notes: form.notes || undefined,
        active: form.active,
      });
      setForm(null);
    } catch (e) {
      setErr(errorText(e));
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        {[{ id: "all" as const, label: "All", icon: null }, ...RESOURCE_KINDS].map((k) => (
          <FilterButton key={k.id} active={kind === k.id} onClick={() => setKind(k.id)}>
            {k.icon && <Icon name={k.icon} size={14} />}
            {k.id === "all" ? "All" : `${k.label}s`}
            <span className="tabular-nums text-crm-ink-400">{k.id === "all" ? resources.length : resources.filter((r) => r.kind === k.id).length}</span>
          </FilterButton>
        ))}
        {can("operations") && (
          <Btn className="ml-auto" onClick={() => setForm({ ...blankResource })}>
            <Icon name="plus" size={14} strokeWidth={2.5} />
            Add trucker / sub-contractor
          </Btn>
        )}
      </div>
      {resources.length === 0 ? (
        <Empty>No crew yet. Add your truckers, sub-contractors and in-house crews so jobs can be assigned.</Empty>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {resources
            .filter((r) => kind === "all" || r.kind === kind)
            .map((r) => {
              const k = RESOURCE_KINDS.find((x) => x.id === r.kind);
              const mine = (upcoming ?? []).filter((j) => j.assigneeIds.includes(r._id)).sort((a, b) => a.date.localeCompare(b.date));
              const busyToday = mine.some((j) => j.date === today);
              return (
                <div key={r._id} className={`flex min-w-0 flex-col rounded-xl border border-crm-border bg-crm-surface shadow-crm-xs p-4 ${r.active ? "" : "opacity-60"}`}>
                  <div className="flex items-start gap-3">
                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-crm-fill text-crm-ink-600">{k && <Icon name={k.icon} size={17} />}</div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-crm-ink">{r.name}</div>
                      <div className="text-xs text-crm-ink-600">
                        {k?.label}
                        {!r.active && " · inactive"}
                      </div>
                    </div>
                    <Chip className={busyToday ? "border-crm-amber-bg bg-crm-amber-bg text-crm-amber-fg" : "border-crm-green-bg bg-crm-green-bg text-crm-green-fg"}>
                      {busyToday ? "On a job today" : "Free today"}
                    </Chip>
                  </div>
                  <div className="mt-3 grid grid-cols-3 divide-x divide-crm-border rounded-lg border border-crm-border text-xs [&>div]:px-3 [&>div]:py-2">
                    <div>
                      <div className="text-crm-ink-600">Truck</div>
                      <div className="font-semibold text-crm-ink">{r.truckSize ?? "—"}</div>
                    </div>
                    <div>
                      <div className="text-crm-ink-600">Crew</div>
                      <div className="font-semibold text-crm-ink">{r.crewSize ?? "—"}</div>
                    </div>
                    <div>
                      <div className="text-crm-ink-600">Cost/hr</div>
                      <div className="font-semibold text-crm-ink">{r.hourlyCost ? `$${r.hourlyCost}` : "—"}</div>
                    </div>
                  </div>
                  <div className="mt-3 mb-4 text-xs">
                    <div className="mb-1.5 font-medium text-crm-ink">Upcoming jobs <span className="text-crm-ink-400">({mine.length})</span></div>
                    {mine.length === 0 ? (
                      <div className="text-crm-ink-400">Nothing booked.</div>
                    ) : (
                      <div className="flex flex-col gap-1">
                        {mine.slice(0, 3).map((j) => (
                          <div key={j._id} className="flex items-center gap-2 truncate text-crm-ink-600">
                            <span className={`h-2 w-2 shrink-0 rounded-[2px] ${slotMeta(j.timeSlot).dot}`} />
                            <span className="w-24 shrink-0">{shortDate(j.date)}</span>
                            <span className="truncate font-semibold text-crm-ink">{j.customerName}</span>
                          </div>
                        ))}
                        {mine.length > 3 && <div className="text-crm-ink-400">+{mine.length - 3} more</div>}
                      </div>
                    )}
                  </div>
                  <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-crm-fill pt-3">
                    <a href={telHref(r.phone)} className="text-[13px] text-crm-accent-deep no-underline hover:underline">
                      {r.phone}
                    </a>
                    {can("operations") && (
                      <div className="ml-auto flex gap-1.5">
                        <Btn
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            setForm({
                              resourceId: r._id,
                              name: r.name,
                              kind: r.kind,
                              phone: r.phone,
                              email: r.email ?? "",
                              abn: r.abn ?? "",
                              truckSize: r.truckSize ?? "",
                              crewSize: r.crewSize ?? 2,
                              hourlyCost: r.hourlyCost ?? 0,
                              notes: r.notes ?? "",
                              active: r.active,
                            })
                          }
                        >
                          Edit
                        </Btn>
                        {r.active && (
                          <Btn size="sm" onClick={() => onAssign(r)}>
                            Assign to lead
                          </Btn>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
        </div>
      )}

      <Modal
        open={form !== null}
        onClose={() => setForm(null)}
        title={form?.resourceId ? "Edit crew member" : "Add trucker / sub-contractor"}
        footer={
          <>
            <Btn variant="secondary" onClick={() => setForm(null)}>
              Cancel
            </Btn>
            <Btn onClick={submit}>Save</Btn>
          </>
        }
      >
        {form && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Name / business">{(id) => <TextInput id={id} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />}</Field>
            <Field label="Type">
              {(id) => (
                <SelectInput id={id} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as ResourceKind })}>
                  {RESOURCE_KINDS.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.label}
                    </option>
                  ))}
                </SelectInput>
              )}
            </Field>
            <Field label="Phone">{(id) => <TextInput id={id} type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />}</Field>
            <Field label="Email">{(id) => <TextInput id={id} type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />}</Field>
            <Field label="Truck size">
              {(id) => (
                <SelectInput id={id} value={form.truckSize} onChange={(e) => setForm({ ...form, truckSize: e.target.value })}>
                  <option value="">No truck</option>
                  {TRUCKS.map((t) => (
                    <option key={t.size}>{t.size}</option>
                  ))}
                </SelectInput>
              )}
            </Field>
            <Field label="Crew size">{(id) => <NumberInput id={id} value={form.crewSize} onChange={(n) => setForm({ ...form, crewSize: n })} />}</Field>
            <Field label="Cost to us per hour" hint="For margin tracking">
              {(id) => <NumberInput id={id} prefix="$" value={form.hourlyCost} onChange={(n) => setForm({ ...form, hourlyCost: n })} />}
            </Field>
            <Field label="ABN">{(id) => <TextInput id={id} value={form.abn} onChange={(e) => setForm({ ...form, abn: e.target.value })} />}</Field>
            <Field label="Notes" className="sm:col-span-2">
              {(id) => <TextArea id={id} rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Insurance expiry, availability, rating…" />}
            </Field>
            <label className="flex items-center gap-2 text-sm text-crm-ink sm:col-span-2">
              <input type="checkbox" className="accent-crm-accent" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} /> Active (can be assigned)
            </label>
            {err && <Notice className="sm:col-span-2">{err}</Notice>}
          </div>
        )}
      </Modal>
    </>
  );
}
