"use client";

import { Suspense, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import type { Id } from "@/convex/_generated/dataModel";
import { PageHeader } from "@/components/crm/CrmShell";
import { LeadDrawer } from "@/components/crm/LeadDrawer";
import { useCan, useSession } from "@/components/crm/session";
import { Icon } from "@/components/crm/icons";
import {
  Btn,
  Chip,
  Empty,
  Field,
  FilterButton,
  Loading,
  Modal,
  Notice,
  SearchInput,
  Segmented,
  SelectInput,
  TextInput,
  errorText,
  initials,
  metaChip,
} from "@/components/crm/ui";
import { LEAD_SOURCES, LEAD_STATUSES, leadStatusMeta, type LeadStatus } from "@/lib/crm/constants";
import { money, shortDate, telHref, timeAgo } from "@/lib/crm/format";
import { useClock } from "@/lib/crm/useClock";
import { checkPhoneValidity } from "@/lib/phone";

export default function SalesPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Sales />
    </Suspense>
  );
}

type Row = FunctionReturnType<typeof api.crm.leads.list>[number];

function Sales() {
  const { token, me } = useSession();
  const can = useCan();
  const { now, today } = useClock();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const leads = useQuery(api.crm.leads.list, { token });
  const staff = useQuery(api.crm.auth.listStaff, { token });
  const updateStatus = useMutation(api.crm.leads.updateStatus);

  const [view, setView] = useState<"board" | "table">(params.get("view") === "table" ? "table" : "board");
  const [search, setSearch] = useState("");
  const [owner, setOwner] = useState<"all" | "mine" | "none">("all");
  const [source, setSource] = useState("all");
  const [quick, setQuick] = useState<"all" | "overdue" | "today" | "uncontacted">("all");
  const [newOpen, setNewOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [dragging, setDragging] = useState<Id<"quoteRequests"> | null>(null);

  const statusFilter = (params.get("status") as LeadStatus | null) ?? null;
  const openLead = params.get("lead") as Id<"quoteRequests"> | null;

  function setParam(key: string, value: string | null) {
    const p = new URLSearchParams(params.toString());
    if (value) p.set(key, value);
    else p.delete(key);
    router.replace(`${pathname}${p.size ? `?${p}` : ""}`, { scroll: false });
  }

  const ownerName = useMemo(() => new Map((staff ?? []).map((s) => [s._id, s.name])), [staff]);
  const sources = useMemo(() => [...new Set([...(leads ?? []).map((l) => l.source), ...LEAD_SOURCES])], [leads]);

  const unstaged = useMemo(() => {
    if (!leads) return [];
    const q = search.trim().toLowerCase();
    return leads.filter((l) => {
      if (owner === "mine" && l.ownerId !== me._id) return false;
      if (owner === "none" && l.ownerId) return false;
      if (source !== "all" && l.source !== source) return false;
      const open = l.status !== "booked" && l.status !== "lost";
      if (quick === "overdue" && !(open && l.nextFollowUp && l.nextFollowUp < today)) return false;
      if (quick === "today" && !(open && l.nextFollowUp === today)) return false;
      if (quick === "uncontacted" && l.status !== "new") return false;
      if (q) {
        const hay = `${l.name} ${l.phone} ${l.email} ${l.movingFrom} ${l.movingTo} ${l.reference ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [leads, search, owner, source, quick, me._id, today]);
  const filtered = useMemo(
    () => (statusFilter ? unstaged.filter((l) => l.status === statusFilter) : unstaged),
    [unstaged, statusFilter],
  );

  if (!leads) return <Loading />;

  const overdueCount = leads.filter((l) => l.status !== "booked" && l.status !== "lost" && l.nextFollowUp && l.nextFollowUp < today).length;

  async function move(leadId: Id<"quoteRequests">, status: LeadStatus) {
    if (status === "lost") {
      setParam("lead", leadId); // drawer asks for the lost reason
      return;
    }
    setErr(null);
    try {
      await updateStatus({ token, leadId, status });
    } catch (e) {
      setErr(errorText(e));
    }
  }

  // Stage totals ignore the stage filter itself, so the strip always shows the whole pipeline.
  const pipeline = { all: { count: 0, value: 0 } } as Record<LeadStatus | "all", { count: number; value: number }>;
  for (const s of LEAD_STATUSES) pipeline[s.id] = { count: 0, value: 0 };
  for (const l of unstaged) {
    pipeline[l.status].count++;
    pipeline[l.status].value += l.estimatedValue ?? 0;
    pipeline.all.count++;
    pipeline.all.value += l.estimatedValue ?? 0;
  }
  const groups = LEAD_STATUSES.map((stage) => ({ stage, items: filtered.filter((l) => l.status === stage.id) })).filter(
    (g) => g.items.length > 0,
  );

  return (
    <>
      <PageHeader
        title="Sales"
        sub={`${leads.length} leads · every website and landing-page enquiry lands here`}
        actions={
          can("sales") && (
            <Btn onClick={() => setNewOpen(true)}>
              <Icon name="plus" size={14} strokeWidth={2.5} />
              New lead
            </Btn>
          )
        }
      />

      {/* Pipeline strip: stage totals, click to focus, drop a card on a stage to move it. */}
      <div className="overflow-x-auto rounded-xl border border-crm-border bg-crm-surface shadow-crm-xs">
        <div className="flex min-w-max divide-x divide-crm-fill">
          <StageTile
            label="All stages"
            dot="bg-crm-ink-400"
            count={pipeline.all.count}
            value={pipeline.all.value}
            active={!statusFilter}
            onClick={() => setParam("status", null)}
          />
          {LEAD_STATUSES.map((s) => (
            <StageTile
              key={s.id}
              label={s.label}
              dot={s.dot}
              count={pipeline[s.id].count}
              value={pipeline[s.id].value}
              active={statusFilter === s.id}
              dropping={dragging !== null}
              onClick={() => setParam("status", statusFilter === s.id ? null : s.id)}
              onDrop={() => {
                if (dragging) void move(dragging, s.id);
                setDragging(null);
              }}
            />
          ))}
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          placeholder="Search name, phone, suburb, #ref…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full sm:w-72"
        />
        <SelectInput value={owner} onChange={(e) => setOwner(e.target.value as typeof owner)} className="w-full sm:w-40" aria-label="Owner">
          <option value="all">All owners</option>
          <option value="mine">My leads</option>
          <option value="none">Unassigned</option>
        </SelectInput>
        <SelectInput value={source} onChange={(e) => setSource(e.target.value)} className="w-full sm:w-40" aria-label="Source">
          <option value="all">All sources</option>
          {sources.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </SelectInput>
        <div className="flex flex-wrap gap-1.5">
          <FilterButton active={quick === "uncontacted"} onClick={() => setQuick(quick === "uncontacted" ? "all" : "uncontacted")}>
            Not contacted
          </FilterButton>
          <FilterButton active={quick === "today"} onClick={() => setQuick(quick === "today" ? "all" : "today")}>
            Follow up today
          </FilterButton>
          <FilterButton active={quick === "overdue"} onClick={() => setQuick(quick === "overdue" ? "all" : "overdue")}>
            Overdue
            {overdueCount > 0 && <span className="rounded-md bg-crm-red-bg px-1.5 text-[11px] font-semibold tabular-nums text-crm-red-fg">{overdueCount}</span>}
          </FilterButton>
        </div>
        <div className="ml-auto">
          <Segmented
            value={view}
            onChange={setView}
            items={[
              { id: "board", label: "Cards" },
              { id: "table", label: "Table" },
            ]}
          />
        </div>
      </div>

      {err && <Notice>{err}</Notice>}

      {filtered.length === 0 ? (
        <Empty>No leads match these filters.</Empty>
      ) : view === "board" ? (
        <div className="flex flex-col gap-6">
          {groups.map(({ stage, items }) => {
            const value = items.reduce((s, l) => s + (l.estimatedValue ?? 0), 0);
            return (
              <section key={stage.id} aria-labelledby={`stage-${stage.id}`}>
                <header className="mb-2.5 flex items-baseline gap-2">
                  <span className={`h-2 w-2 shrink-0 self-center rounded-[2px] ${stage.dot}`} />
                  <h2 id={`stage-${stage.id}`} className="m-0 text-[15px] font-semibold text-crm-ink">
                    {stage.label}
                  </h2>
                  <span className="text-xs tabular-nums text-crm-ink-600">{items.length}</span>
                  {value > 0 && <span className="text-xs text-crm-ink-400">· {money(value)}</span>}
                </header>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                  {items.map((l) => (
                    <LeadCard
                      key={l._id}
                      lead={l}
                      today={today}
                      now={now}
                      ownerName={l.ownerId ? ownerName.get(l.ownerId) : undefined}
                      onOpen={() => setParam("lead", l._id)}
                      onDragStart={() => setDragging(l._id)}
                      onDragEnd={() => setDragging(null)}
                      onMove={(st) => move(l._id, st)}
                      editable={can("sales")}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-crm-border bg-crm-surface shadow-crm-xs">
          <table className="w-full min-w-[960px] border-collapse text-[13px]">
            <thead className="text-left text-xs text-crm-ink-600">
              <tr className="border-b border-crm-border">
                {["Ref", "Customer", "Move date", "Route", "Source", "Stage", "Owner", "Follow-up", "Value", "Received"].map((h) => (
                  <th key={h} className="px-3 py-2.5 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((l) => (
                <tr key={l._id} className="border-t border-crm-fill first:border-t-0 hover:bg-crm-hover cursor-pointer" onClick={() => setParam("lead", l._id)}>
                  <td className="px-3 py-2.5 text-crm-ink-400 tabular-nums">{l.reference ? `#${l.reference}` : "—"}</td>
                  <td className="px-3 py-2.5">
                    <div className="font-medium text-crm-ink">{l.name}</div>
                    <a href={telHref(l.phone)} onClick={(e) => e.stopPropagation()} className="text-xs text-crm-accent-deep no-underline hover:underline">
                      {l.phone}
                    </a>
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap text-crm-ink">{shortDate(l.moveDate)}</td>
                  <td className="max-w-[260px] px-3 py-2.5">
                    <div className="truncate text-crm-ink">{l.movingFrom}</div>
                    <div className="truncate text-xs text-crm-ink-600">→ {l.movingTo || "—"}</div>
                  </td>
                  <td className="px-3 py-2.5 text-crm-ink-600">{l.source}</td>
                  <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                    <SelectInput
                      value={l.status}
                      disabled={!can("sales")}
                      onChange={(e) => move(l._id, e.target.value as LeadStatus)}
                      size="sm"
                      className="w-36"
                      fieldClassName={leadStatusMeta(l.status).chip}
                      aria-label="Stage"
                    >
                      {LEAD_STATUSES.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label}
                        </option>
                      ))}
                    </SelectInput>
                    {l.status === "lost" && (l.lostReason || l.lostNote) && (
                      <div className="mt-1 max-w-[220px] text-xs text-crm-red-fg" title={l.lostNote ?? undefined}>
                        <span className="font-medium">{l.lostReason ?? "Lost"}</span>
                        {l.lostNote && <span className="line-clamp-2 text-crm-ink-600">{l.lostNote}</span>}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-crm-ink-600">{l.ownerId ? ownerName.get(l.ownerId) : <span className="text-crm-ink-400">—</span>}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <FollowUp date={l.nextFollowUp} today={today} open={l.status !== "booked" && l.status !== "lost"} />
                  </td>
                  <td className="px-3 py-2.5 tabular-nums text-crm-ink">{l.estimatedValue ? money(l.estimatedValue) : "—"}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap text-crm-ink-400">{timeAgo(l._creationTime, now)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <LeadDrawer leadId={openLead} onClose={() => setParam("lead", null)} />
      <NewLeadModal open={newOpen} onClose={() => setNewOpen(false)} onCreated={(id) => setParam("lead", id)} />
    </>
  );
}

function StageTile({
  label,
  dot,
  count,
  value,
  active,
  dropping = false,
  onClick,
  onDrop,
}: {
  label: string;
  dot: string;
  count: number;
  value: number;
  active: boolean;
  dropping?: boolean;
  onClick: () => void;
  onDrop?: () => void;
}) {
  const [over, setOver] = useState(false);
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      onDragOver={
        onDrop
          ? (e) => {
              e.preventDefault();
              setOver(true);
            }
          : undefined
      }
      onDragLeave={() => setOver(false)}
      onDrop={
        onDrop
          ? (e) => {
              e.preventDefault();
              setOver(false);
              onDrop();
            }
          : undefined
      }
      className={`relative flex min-w-[132px] flex-1 flex-col gap-1 px-4 py-3 text-left transition-colors cursor-pointer ${
        over ? "bg-crm-accent-tint" : active ? "bg-crm-hover" : dropping && onDrop ? "bg-crm-hover/60" : "hover:bg-crm-hover"
      }`}
    >
      <span className="flex items-center gap-1.5 text-xs text-crm-ink-600">
        <span className={`h-2 w-2 shrink-0 rounded-[2px] ${dot}`} />
        <span className="truncate">{label}</span>
      </span>
      <span className="flex items-baseline gap-2">
        <span className="text-lg font-semibold leading-tight tabular-nums text-crm-ink">{count}</span>
        {value > 0 && <span className="truncate text-xs text-crm-ink-400">{money(value)}</span>}
      </span>
      {active && <span className="absolute inset-x-0 bottom-0 h-0.5 bg-crm-accent" aria-hidden />}
    </button>
  );
}

function FollowUp({ date, today, open }: { date: string | null; today: string; open: boolean }) {
  if (!date) return <span className="text-crm-ink-400">—</span>;
  if (open && date < today) return <span className="font-medium text-crm-red-fg">Overdue · {shortDate(date)}</span>;
  if (open && date === today) return <span className="font-medium text-crm-amber-fg">Today</span>;
  return <span className="text-crm-ink">{shortDate(date)}</span>;
}

function LeadCard({
  lead,
  today,
  now,
  ownerName,
  onOpen,
  onDragStart,
  onDragEnd,
  onMove,
  editable,
}: {
  lead: Row;
  today: string;
  now: number;
  ownerName?: string;
  onOpen: () => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  onMove: (s: LeadStatus) => void;
  editable: boolean;
}) {
  const open = lead.status !== "booked" && lead.status !== "lost";
  // Speed-to-lead: a New lead older than 15 minutes is flagged.
  const stale = lead.status === "new" && now - lead._creationTime > 15 * 60_000;
  const meta = leadStatusMeta(lead.status);
  return (
    <article
      draggable={editable}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={onOpen}
      className="group flex min-w-0 flex-col gap-3 rounded-xl border border-crm-border bg-crm-surface shadow-crm-xs p-4 transition-[border-color,box-shadow] hover:border-crm-line hover:shadow-crm-sm cursor-pointer"
    >
      <div className="flex items-start gap-3">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-crm-fill text-xs font-semibold text-crm-ink-600">{initials(lead.name)}</span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex items-baseline gap-2">
            <span className="truncate text-sm font-semibold text-crm-ink">{lead.name}</span>
            {lead.reference && <span className="shrink-0 text-xs tabular-nums text-crm-ink-400">#{lead.reference}</span>}
          </div>
          <a href={telHref(lead.phone)} onClick={(e) => e.stopPropagation()} className="w-fit text-[13px] text-crm-accent-deep no-underline hover:underline">
            {lead.phone}
          </a>
        </div>
        <span className="shrink-0 text-xs text-crm-ink-400">{timeAgo(lead._creationTime, now)}</span>
      </div>

      <div className="flex flex-col gap-1 text-[13px]">
        <div className="flex min-w-0 items-center gap-2 text-crm-ink">
          <span className="w-9 shrink-0 text-xs text-crm-ink-400">From</span>
          <span className="truncate">{lead.movingFrom || "—"}</span>
        </div>
        <div className="flex min-w-0 items-center gap-2 text-crm-ink">
          <span className="w-9 shrink-0 text-xs text-crm-ink-400">To</span>
          <span className="truncate">{lead.movingTo || "—"}</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <Chip className={metaChip}>{shortDate(lead.moveDate)}</Chip>
        {lead.bedrooms && <Chip className={metaChip}>{lead.bedrooms}</Chip>}
        {lead.estimatedValue ? <Chip className="border-crm-green-bg bg-crm-green-bg text-crm-green-fg">{money(lead.estimatedValue)}</Chip> : null}
        {open && lead.nextFollowUp && lead.nextFollowUp < today && <Chip className="border-crm-red-bg bg-crm-red-bg text-crm-red-fg">Follow-up overdue</Chip>}
        {open && lead.nextFollowUp === today && <Chip className="border-crm-amber-bg bg-crm-amber-bg text-crm-amber-fg">Follow up today</Chip>}
        {stale && <Chip className="border-crm-red-bg bg-crm-red-bg text-crm-red-fg">Waiting {timeAgo(lead._creationTime, now)}</Chip>}
      </div>

      {lead.status === "lost" && (lead.lostReason || lead.lostNote) && (
        <div className="rounded-lg border border-crm-red/20 bg-crm-red-bg px-2.5 py-1.5 text-xs text-crm-red-fg">
          <span className="font-semibold">{lead.lostReason ?? "Lost"}</span>
          {lead.lostNote && <p className="m-0 mt-0.5 line-clamp-3 whitespace-pre-wrap">{lead.lostNote}</p>}
        </div>
      )}

      <div className="mt-auto flex items-center justify-between gap-2 border-t border-crm-fill pt-3">
        <span className="min-w-0 truncate text-xs text-crm-ink-600">
          {ownerName ?? "Unassigned"} · {lead.source}
        </span>
        <div onClick={(e) => e.stopPropagation()}>
          <SelectInput
            size="sm"
            className="w-36"
            fieldClassName={meta.chip}
            value={lead.status}
            disabled={!editable}
            onChange={(e) => onMove(e.target.value as LeadStatus)}
            aria-label="Stage"
          >
            {LEAD_STATUSES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </SelectInput>
        </div>
      </div>
    </article>
  );
}

function NewLeadModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (id: Id<"quoteRequests">) => void;
}) {
  const { token } = useSession();
  const create = useMutation(api.crm.leads.create);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const get = (k: string) => String(f.get(k) ?? "");
    setBusy(true);
    setErr(null);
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
      });
      onClose();
      onCreated(id);
    } catch (e2) {
      setErr(errorText(e2));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="New lead">
      <form onSubmit={submit} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Customer name *">{(id) => <TextInput id={id} name="name" required />}</Field>
        <Field label="Phone *">{(id) => <TextInput id={id} name="phone" type="tel" required placeholder="04XX XXX XXX" onChange={(e) => checkPhoneValidity(e.currentTarget)} />}</Field>
        <Field label="Email">{(id) => <TextInput id={id} name="email" type="email" />}</Field>
        <Field label="Move date">{(id) => <TextInput id={id} name="moveDate" type="date" />}</Field>
        <Field label="Moving from" className="sm:col-span-2">{(id) => <TextInput id={id} name="movingFrom" placeholder="Suburb or address" />}</Field>
        <Field label="Moving to" className="sm:col-span-2">{(id) => <TextInput id={id} name="movingTo" placeholder="Suburb or address" />}</Field>
        <Field label="Source">
          {(id) => (
            <SelectInput id={id} name="source" defaultValue="phone">
              {LEAD_SOURCES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </SelectInput>
          )}
        </Field>
        {err && <Notice className="sm:col-span-2">{err}</Notice>}
        <div className="flex justify-end gap-2 border-t border-crm-fill pt-4 sm:col-span-2">
          <Btn variant="secondary" onClick={onClose}>
            Cancel
          </Btn>
          <Btn type="submit" disabled={busy}>
            {busy ? "Saving…" : "Create lead"}
          </Btn>
        </div>
      </form>
    </Modal>
  );
}
