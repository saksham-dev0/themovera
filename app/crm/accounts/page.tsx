"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import type { Id } from "@/convex/_generated/dataModel";
import { PageHeader } from "@/components/crm/CrmShell";
import { useCan, useSession } from "@/components/crm/session";
import { Icon } from "@/components/crm/icons";
import {
  Btn,
  Chip,
  CloseBtn,
  Drawer,
  Empty,
  Field,
  FilterButton,
  HeroStat,
  Loading,
  Modal,
  Notice,
  NumberInput,
  Panel,
  SelectInput,
  Stat,
  Tabs,
  TextInput,
  errorText,
  initials,
  linkBtn,
} from "@/components/crm/ui";
import { ADJUSTMENT_CATEGORIES, DEDUCTION_PRESETS, PAYMENT_METHODS, payoutStatusMeta } from "@/lib/crm/constants";
import { addDays, dateTime, melbourneYmd, money, shortDate } from "@/lib/crm/format";
import { useClock } from "@/lib/crm/useClock";
import { deductionsTotal, payoutNet, type Deduction } from "@/convex/crm/invoiceMath";

type Overview = FunctionReturnType<typeof api.crm.accounts.overview>;
type Payee = Overview["payees"][number];
type LedgerRow = FunctionReturnType<typeof api.crm.accounts.ledger>[number];
type KindFilter = "all" | "subcontractor" | "trucker" | "crew" | "staff";

const KIND_LABEL: Record<string, string> = { subcontractor: "Sub-contractor", trucker: "Trucker", crew: "In-house crew", staff: "Staff" };

export default function AccountsPage() {
  const { token } = useSession();
  const { today } = useClock(30);
  const data = useQuery(api.crm.accounts.overview, { token, today });
  const [tab, setTab] = useState<"payouts" | "receivables">("payouts");
  const [kind, setKind] = useState<KindFilter>("all");
  const [onlyOpen, setOnlyOpen] = useState(true);
  const [open, setOpen] = useState<Payee | null>(null);
  const [adjust, setAdjust] = useState<{ key?: string } | null>(null);
  const can = useCan();

  const payees = useMemo(
    () => (data?.payees ?? []).filter((p) => (kind === "all" || p.kind === kind) && (!onlyOpen || p.owed !== 0 || p.quotedCount > 0)),
    [data, kind, onlyOpen],
  );

  if (!data) return <Loading />;
  const owedCount = data.payees.filter((p) => p.owed !== 0).length;

  return (
    <>
      <PageHeader
        title="Accounts"
        sub="What every sub-contractor, trucker, crew member and staff member is owed, deductions to recover, and what customers still owe us."
        actions={
          can("operations") && (
            <Btn onClick={() => setAdjust({})}>
              <Icon name="plus" size={14} strokeWidth={2.5} />
              Adjustment / deduction
            </Btn>
          )
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="col-span-2 lg:col-span-1">
          <HeroStat label="Payouts to close" value={money(data.owedTotal)} sub={`${owedCount} payee${owedCount === 1 ? "" : "s"} · net of deductions`} />
        </div>
        <Stat label="Deductions applied" value={money(data.deductionsOpen)} sub="On unpaid payouts" icon="alert" tone={data.deductionsOpen ? "warn" : "default"} />
        <Stat label="Quoted, job not done" value={money(data.quotedTotal)} sub="Becomes owed when invoiced" icon="clock" />
        <Stat label="Paid out this month" value={money(data.paidMonth)} icon="check" />
        <Stat label="Customers owe us" value={money(data.receivables)} sub={data.overdueCount ? `${money(data.overdue)} overdue (${data.overdueCount})` : `${data.receivableCount} invoices`} icon="dollar" tone={data.overdueCount ? "warn" : "default"} />
        <Stat label="Collected this month" value={money(data.collectedMonth)} icon="trend" />
        <Stat label="Revenue this month" value={money(data.revenueMonth)} sub={`${data.invoicedMonth} jobs invoiced (ex GST)`} icon="file" />
        <Stat
          label="Margin this month"
          value={money(data.marginMonth)}
          sub={data.revenueMonth ? `${Math.round((data.marginMonth / data.revenueMonth) * 100)}% after payouts & expenses` : "No invoiced jobs yet"}
          icon="star"
          tone={data.marginMonth < 0 ? "warn" : "good"}
        />
      </div>

      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { id: "payouts", label: "Payouts & deductions", badge: owedCount },
          { id: "receivables", label: "Customer receivables", badge: data.receivableCount },
        ]}
      />

      {tab === "payouts" && (
        <>
          <div className="flex flex-wrap items-center gap-1.5">
            {(["all", "subcontractor", "trucker", "crew", "staff"] as const).map((k) => (
              <FilterButton key={k} active={kind === k} onClick={() => setKind(k)}>
                {k === "all" ? "Everyone" : `${KIND_LABEL[k]}s`}
                <span className="tabular-nums text-crm-ink-400">{k === "all" ? data.payees.length : data.payees.filter((p) => p.kind === k).length}</span>
              </FilterButton>
            ))}
            <label className="ml-auto flex items-center gap-2 text-[13px] text-crm-ink-600">
              <input type="checkbox" className="accent-crm-accent" checked={onlyOpen} onChange={(e) => setOnlyOpen(e.target.checked)} />
              Only payees with something open
            </label>
          </div>
          {payees.length === 0 ? (
            <Empty>
              Nothing to settle. Payouts appear here when operations issues an invoice from a job sheet, or when you add an adjustment.
            </Empty>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-crm-border bg-crm-surface shadow-crm-xs">
              <table className="w-full min-w-[980px] border-collapse text-[13px]">
                <thead className="text-left text-xs text-crm-ink-600">
                  <tr className="border-b border-crm-border">
                    {["Payee", "Quoted (upcoming)", "Owed items", "Earned", "Deductions", "Net to pay", "Paid this month", "Last paid", ""].map((h) => (
                      <th key={h} className="px-3 py-2.5 font-medium first:pl-5">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {payees.map((p) => (
                    <tr key={p.key} className="cursor-pointer border-t border-crm-fill first:border-t-0 hover:bg-crm-hover" onClick={() => setOpen(p)}>
                      <td className="px-3 py-2.5 pl-5">
                        <div className="flex items-center gap-2.5">
                          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-crm-fill text-[11px] font-semibold text-crm-ink-600">{initials(p.name)}</span>
                          <div className="min-w-0">
                            <div className="truncate font-medium text-crm-ink">{p.name}</div>
                            <div className="text-xs text-crm-ink-400">
                              {KIND_LABEL[p.kind]}
                              {p.abn ? ` · ABN ${p.abn}` : ""}
                              {!p.active ? " · inactive" : ""}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 tabular-nums text-crm-ink-600">{p.quotedCount ? `${money(p.quotedTotal)} (${p.quotedCount})` : "—"}</td>
                      <td className="px-3 py-2.5 tabular-nums">{p.owedCount || "—"}</td>
                      <td className="px-3 py-2.5 tabular-nums">{p.owedGross ? money(p.owedGross, true) : "—"}</td>
                      <td className="px-3 py-2.5 tabular-nums text-crm-red-fg">{p.owedDeductions ? `−${money(p.owedDeductions, true)}` : "—"}</td>
                      <td className={`px-3 py-2.5 font-semibold tabular-nums ${p.owed < 0 ? "text-crm-red-fg" : "text-crm-ink"}`}>{p.owed ? money(p.owed, true) : "—"}</td>
                      <td className="px-3 py-2.5 tabular-nums text-crm-ink-600">{p.paidMonth ? money(p.paidMonth, true) : "—"}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-crm-ink-400">{p.lastPaidAt ? dateTime(p.lastPaidAt) : "—"}</td>
                      <td className="px-3 py-2.5 text-right">
                        <span className={linkBtn}>{p.owed !== 0 ? "Settle" : "Ledger"}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {tab === "receivables" && <Receivables today={today} />}

      <Drawer open={open !== null} onClose={() => setOpen(null)}>
        {open && <PayeeLedger payee={open} onClose={() => setOpen(null)} onAdjust={() => setAdjust({ key: open.key })} />}
      </Drawer>
      <AdjustmentModal open={adjust !== null} presetKey={adjust?.key} today={today} onClose={() => setAdjust(null)} />
    </>
  );
}

// ─────────────────────────────── Ledger drawer ───────────────────────────────

function PayeeLedger({ payee, onClose, onAdjust }: { payee: Payee; onClose: () => void; onAdjust: () => void }) {
  const { token } = useSession();
  const can = useCan();
  const rows = useQuery(api.crm.accounts.ledger, {
    token,
    ...(payee.resourceId ? { resourceId: payee.resourceId } : {}),
    ...(payee.staffId ? { staffId: payee.staffId } : {}),
  });
  const settle = useMutation(api.crm.accounts.settle);
  const unsettle = useMutation(api.crm.accounts.unsettle);
  const setStatus = useMutation(api.crm.accounts.setPayoutStatus);
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [method, setMethod] = useState("Bank transfer");
  const [ref, setRef] = useState("");
  const [edit, setEdit] = useState<LedgerRow | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const approved = (rows ?? []).filter((r) => r.status === "approved");
  const selected = picked ?? new Set(approved.map((r) => r._id as string));
  const selectedTotal = approved.filter((r) => selected.has(r._id)).reduce((s, r) => s + r.net, 0);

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
    <div className="flex min-h-full flex-col">
      <div className="sticky top-0 z-10 border-b border-crm-border bg-crm-surface px-5 py-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-crm-ink-400">
              {KIND_LABEL[payee.kind]}
              {payee.phone ? ` · ${payee.phone}` : ""}
              {payee.abn ? ` · ABN ${payee.abn}` : ""}
            </div>
            <h2 className="m-0 mt-0.5 truncate text-lg font-semibold text-crm-ink">{payee.name}</h2>
          </div>
          <CloseBtn onClick={onClose} />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-sm text-crm-ink-600">
            Selected to pay: <b className="tabular-nums text-crm-ink">{money(selectedTotal, true)}</b>
          </span>
          {can("operations") && (
            <>
              <Btn size="sm" className="ml-auto" disabled={selected.size === 0} onClick={() => setPayOpen(true)}>
                <Icon name="check" size={14} /> Mark selected paid
              </Btn>
              <Btn size="sm" variant="secondary" onClick={onAdjust}>
                <Icon name="plus" size={14} /> Adjustment
              </Btn>
            </>
          )}
        </div>
        {notice && <Notice tone="success" className="mt-2">{notice}</Notice>}
        {err && <Notice className="mt-2">{err}</Notice>}
      </div>

      <div className="p-5">
        {!rows ? (
          <Loading />
        ) : rows.length === 0 ? (
          <Empty>No payouts or adjustments yet.</Empty>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {rows.map((r) => {
              const st = payoutStatusMeta(r.status);
              const ded = deductionsTotal(r.deductions);
              return (
                <li key={r._id} className="rounded-xl border border-crm-border bg-crm-surface p-3 shadow-crm-xs">
                  <div className="flex items-start gap-3">
                    {r.status === "approved" && can("operations") ? (
                      <input
                        type="checkbox"
                        className="mt-1 accent-crm-accent"
                        aria-label="Select to pay"
                        checked={selected.has(r._id)}
                        onChange={(e) => {
                          const next = new Set(selected);
                          if (e.target.checked) next.add(r._id);
                          else next.delete(r._id);
                          setPicked(next);
                        }}
                      />
                    ) : (
                      <span className="w-[13px]" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-crm-ink">{r.description || r.category}</span>
                        <Chip className={st.chip}>{st.label}</Chip>
                        <span className="text-xs text-crm-ink-400">
                          {r.category} · {shortDate(r.date)}
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-crm-ink-600">
                        {r.type === "job" ? (
                          <>
                            {r.rateType === "hourly"
                              ? `${r.actualHours ?? r.quotedHours} h${r.actualHours === undefined ? " (quoted)" : ""} × ${money(r.rate, true)}`
                              : `Fixed ${money(r.rate, true)}`}
                            {r.reimbursements > 0 && ` · reimbursed ${money(r.reimbursements, true)}`}
                            {r.deductions.map((d, i) => (
                              <span key={i} className="text-crm-red-fg">
                                {" "}
                                · −{money(d.amount, true)} {d.reason}
                              </span>
                            ))}
                            {r.jobId && (
                              <>
                                {" · "}
                                <Link href={`/crm/operations/jobs/${r.jobId}`} className="text-crm-accent-deep no-underline hover:underline">
                                  job sheet
                                </Link>
                              </>
                            )}
                          </>
                        ) : (
                          "Manual adjustment"
                        )}
                        {r.status === "paid" && r.paidAt && ` · paid ${dateTime(r.paidAt)}${r.paidMethod ? ` by ${r.paidMethod}` : ""}${r.paidRef ? ` (${r.paidRef})` : ""}`}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className={`text-sm font-semibold tabular-nums ${r.net < 0 ? "text-crm-red-fg" : "text-crm-ink"}`}>{money(r.net, true)}</div>
                      {ded > 0 && <div className="text-[11px] tabular-nums text-crm-ink-400">of {money(r.gross + r.reimbursements, true)}</div>}
                    </div>
                  </div>
                  {can("operations") && (
                    <div className="mt-2 flex flex-wrap justify-end gap-1.5">
                      {r.status !== "paid" && (
                        <Btn size="sm" variant="ghost" onClick={() => setEdit(r)}>
                          Edit / deduct
                        </Btn>
                      )}
                      {r.status === "quoted" && (
                        <Btn size="sm" variant="secondary" onClick={() => run(() => setStatus({ token, payoutId: r._id, status: "approved" }), "Approved — now owed.")}>
                          Approve
                        </Btn>
                      )}
                      {r.status !== "paid" && (
                        <Btn size="sm" variant="ghost" className="text-crm-red-fg" onClick={() => run(() => setStatus({ token, payoutId: r._id, status: "void" }))}>
                          Void
                        </Btn>
                      )}
                      {r.status === "paid" && (
                        <Btn size="sm" variant="ghost" onClick={() => run(() => unsettle({ token, payoutId: r._id }), "Payment undone — back to owed.")}>
                          Undo paid
                        </Btn>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <Modal
        open={payOpen}
        onClose={() => setPayOpen(false)}
        title={`Pay ${payee.name} ${money(selectedTotal, true)}`}
        footer={
          <>
            <Btn variant="secondary" onClick={() => setPayOpen(false)}>
              Cancel
            </Btn>
            <Btn
              onClick={async () => {
                const ids = approved.filter((r) => selected.has(r._id)).map((r) => r._id);
                if (await run(() => settle({ token, payoutIds: ids, method, reference: ref }), `Marked ${ids.length} item${ids.length === 1 ? "" : "s"} paid.`)) {
                  setPayOpen(false);
                  setPicked(null);
                  setRef("");
                }
              }}
            >
              Confirm paid
            </Btn>
          </>
        }
      >
        <div className="grid grid-cols-2 gap-3">
          <Field label="Paid by">
            {(id) => (
              <SelectInput id={id} value={method} onChange={(e) => setMethod(e.target.value)}>
                {PAYMENT_METHODS.filter((m) => m !== "Deposit").map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </SelectInput>
            )}
          </Field>
          <Field label="Reference">{(id) => <TextInput id={id} value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Bank ref / RCTI no." />}</Field>
          <p className="col-span-2 m-0 text-xs text-crm-ink-600">
            Settles {selected.size} item{selected.size === 1 ? "" : "s"}, including any deductions, so the balance closes to $0.
          </p>
        </div>
      </Modal>

      <EditPayoutModal row={edit} onClose={() => setEdit(null)} />
    </div>
  );
}

function EditPayoutModal({ row, onClose }: { row: LedgerRow | null; onClose: () => void }) {
  return row ? <EditPayoutForm key={row._id} row={row} onClose={onClose} /> : null;
}

function EditPayoutForm({ row, onClose }: { row: LedgerRow; onClose: () => void }) {
  const { token } = useSession();
  const update = useMutation(api.crm.accounts.updatePayout);
  const [f, setF] = useState({
    rateType: row.rateType,
    rate: row.rate,
    quotedHours: row.quotedHours,
    actualHours: row.actualHours,
    deductions: row.deductions.map((d) => ({ ...d })) as Deduction[],
    description: row.description,
  });
  const [err, setErr] = useState<string | null>(null);
  const isJob = row.type === "job";
  const net = isJob ? payoutNet({ ...f, reimbursements: row.reimbursements }) : f.rate;

  return (
    <Modal
      open
      onClose={onClose}
      title={isJob ? "Edit job payout" : "Edit adjustment"}
      footer={
        <>
          <span className="mr-auto self-center text-sm text-crm-ink-600">
            Net <b className="tabular-nums text-crm-ink">{money(net, true)}</b>
          </span>
          <Btn variant="secondary" onClick={onClose}>
            Cancel
          </Btn>
          <Btn
            onClick={async () => {
              setErr(null);
              try {
                await update({
                  token,
                  payoutId: row._id,
                  rateType: f.rateType,
                  rate: f.rate,
                  quotedHours: f.quotedHours,
                  ...(f.actualHours !== undefined ? { actualHours: f.actualHours } : {}),
                  deductions: f.deductions,
                  description: f.description,
                });
                onClose();
              } catch (e) {
                setErr(errorText(e));
              }
            }}
          >
            Save
          </Btn>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label="Description">{(id) => <TextInput id={id} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />}</Field>
        {isJob ? (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Field label="Type">
                {(id) => (
                  <SelectInput id={id} value={f.rateType} onChange={(e) => setF({ ...f, rateType: e.target.value as "hourly" | "fixed" })}>
                    <option value="hourly">Hourly</option>
                    <option value="fixed">Fixed</option>
                  </SelectInput>
                )}
              </Field>
              <Field label={f.rateType === "hourly" ? "Rate / hr" : "Price"}>{(id) => <NumberInput id={id} prefix="$" value={f.rate} onChange={(n) => setF({ ...f, rate: n })} />}</Field>
              {f.rateType === "hourly" && (
                <>
                  <Field label="Quoted hrs">{(id) => <NumberInput id={id} step={0.5} value={f.quotedHours} onChange={(n) => setF({ ...f, quotedHours: n })} />}</Field>
                  <Field label="Actual hrs">
                    {(id) => (
                      <TextInput
                        id={id}
                        type="number"
                        step={0.25}
                        value={f.actualHours ?? ""}
                        onChange={(e) => setF({ ...f, actualHours: e.target.value === "" ? undefined : Number(e.target.value) })}
                      />
                    )}
                  </Field>
                </>
              )}
            </div>
            <div className="flex flex-col gap-2">
              <div className="text-sm font-medium text-crm-ink">Deductions</div>
              {f.deductions.map((d, i) => (
                <div key={i} className="grid grid-cols-[1fr_120px_32px] gap-2">
                  <TextInput list="acct-deductions" value={d.reason} placeholder="Reason" onChange={(e) => setF({ ...f, deductions: f.deductions.map((x, j) => (j === i ? { ...x, reason: e.target.value } : x)) })} />
                  <NumberInput prefix="−$" value={d.amount} onChange={(n) => setF({ ...f, deductions: f.deductions.map((x, j) => (j === i ? { ...x, amount: n } : x)) })} />
                  <button type="button" className="grid h-8 w-8 cursor-pointer place-items-center rounded-md text-crm-ink-400 hover:bg-crm-fill" aria-label="Remove" onClick={() => setF({ ...f, deductions: f.deductions.filter((_, j) => j !== i) })}>
                    <Icon name="x" size={14} />
                  </button>
                </div>
              ))}
              <datalist id="acct-deductions">
                {DEDUCTION_PRESETS.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
              <div>
                <Btn size="sm" variant="secondary" onClick={() => setF({ ...f, deductions: [...f.deductions, { reason: "", amount: 0 }] })}>
                  <Icon name="plus" size={13} /> Add deduction
                </Btn>
              </div>
            </div>
          </>
        ) : (
          <Field label="Amount" hint="Positive pays out, negative is a deduction.">
            {(id) => <NumberInput id={id} prefix="$" min={-1_000_000} value={f.rate} onChange={(n) => setF({ ...f, rate: n })} />}
          </Field>
        )}
        {err && <Notice>{err}</Notice>}
      </div>
    </Modal>
  );
}

// ─────────────────────────────── Adjustments ───────────────────────────────

function AdjustmentModal({ open, presetKey, today, onClose }: { open: boolean; presetKey?: string; today: string; onClose: () => void }) {
  return open ? <AdjustmentForm key={presetKey ?? "new"} presetKey={presetKey} today={today} onClose={onClose} /> : null;
}

function AdjustmentForm({ presetKey, today, onClose }: { presetKey?: string; today: string; onClose: () => void }) {
  const { token } = useSession();
  const options = useQuery(api.crm.accounts.payeeOptions, { token });
  const add = useMutation(api.crm.accounts.addAdjustment);
  const [key, setKey] = useState(presetKey ?? "");
  const [category, setCategory] = useState(ADJUSTMENT_CATEGORIES[0].label);
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(today);
  const [description, setDescription] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const sign = ADJUSTMENT_CATEGORIES.find((c) => c.label === category)?.sign ?? 1;
  const payee = options?.find((o) => o.key === key);

  return (
    <Modal
      open
      onClose={onClose}
      title="Add adjustment or deduction"
      footer={
        <>
          <Btn variant="secondary" onClick={onClose}>
            Cancel
          </Btn>
          <Btn
            disabled={!payee || !amount}
            onClick={async () => {
              if (!payee) return;
              setErr(null);
              try {
                await add({
                  token,
                  ...(payee.resourceId ? { resourceId: payee.resourceId as Id<"resources"> } : {}),
                  ...(payee.staffId ? { staffId: payee.staffId as Id<"staff"> } : {}),
                  date,
                  category,
                  description,
                  amount: sign * Math.abs(amount),
                });
                onClose();
              } catch (e) {
                setErr(errorText(e));
              }
            }}
          >
            {sign < 0 ? `Deduct ${money(Math.abs(amount), true)}` : `Add ${money(Math.abs(amount), true)}`}
          </Btn>
        </>
      }
    >
      {!options ? (
        <Loading />
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <Field label="For" className="col-span-2">
            {(id) => (
              <SelectInput id={id} value={key} onChange={(e) => setKey(e.target.value)}>
                <option value="">Pick a person…</option>
                {(["subcontractor", "trucker", "crew", "staff"] as const).map((k) => (
                  <optgroup key={k} label={`${KIND_LABEL[k]}s`}>
                    {options
                      .filter((o) => o.kind === k && (o.active || o.key === key))
                      .map((o) => (
                        <option key={o.key} value={o.key}>
                          {o.name}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </SelectInput>
            )}
          </Field>
          <Field label="Type">
            {(id) => (
              <SelectInput id={id} value={category} onChange={(e) => setCategory(e.target.value)}>
                {ADJUSTMENT_CATEGORIES.map((c) => (
                  <option key={c.label} value={c.label}>
                    {c.sign < 0 ? "− " : "+ "}
                    {c.label}
                  </option>
                ))}
              </SelectInput>
            )}
          </Field>
          <Field label="Amount">{(id) => <NumberInput id={id} prefix={sign < 0 ? "−$" : "$"} value={amount} onChange={setAmount} />}</Field>
          <Field label="Date">{(id) => <TextInput id={id} type="date" value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
          <Field label="Note">{(id) => <TextInput id={id} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="E.g. scratched fridge at Smith job" />}</Field>
          {err && <Notice className="col-span-2">{err}</Notice>}
        </div>
      )}
    </Modal>
  );
}

// ─────────────────────────────── Receivables ───────────────────────────────

function Receivables({ today }: { today: string }) {
  const { token } = useSession();
  const invoices = useQuery(api.crm.billing.listInvoices, { token });
  if (!invoices) return <Loading />;
  const open = invoices
    .filter((i) => i.status === "issued" && i.balance > 0)
    .map((i) => ({ ...i, due: addDays(melbourneYmd(i.issuedAt ?? 0), i.dueDays) }))
    .sort((a, b) => a.due.localeCompare(b.due));
  if (open.length === 0) return <Empty>No customer balances outstanding.</Empty>;
  return (
    <Panel title="Unpaid invoices" sub="Oldest due first — record payments from the job sheet" pad={false}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-[13px]">
          <thead className="text-left text-xs text-crm-ink-600">
            <tr className="border-b border-crm-border">
              {["Invoice", "Customer", "Job date", "Due", "Total", "Paid", "Balance", ""].map((h) => (
                <th key={h} className="px-3 py-2.5 font-medium first:pl-5">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {open.map((i) => (
              <tr key={i._id} className="border-t border-crm-fill first:border-t-0">
                <td className="px-3 py-2.5 pl-5 font-medium tabular-nums">INV-{i.number}</td>
                <td className="px-3 py-2.5">{i.customerName}</td>
                <td className="px-3 py-2.5 text-crm-ink-600">{shortDate(i.jobDate)}</td>
                <td className={`px-3 py-2.5 whitespace-nowrap ${i.due < today ? "font-semibold text-crm-red-fg" : "text-crm-ink-600"}`}>
                  {shortDate(i.due)}
                  {i.due < today && " · overdue"}
                </td>
                <td className="px-3 py-2.5 tabular-nums">{money(i.total, true)}</td>
                <td className="px-3 py-2.5 tabular-nums text-crm-ink-600">{money(i.paid, true)}</td>
                <td className="px-3 py-2.5 font-semibold tabular-nums">{money(i.balance, true)}</td>
                <td className="px-3 py-2.5 text-right">
                  <Link href={`/crm/operations/jobs/${i.jobId}`} className={linkBtn}>
                    Open
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

