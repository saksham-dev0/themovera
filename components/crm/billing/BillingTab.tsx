"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useSession } from "../session";
import { Icon } from "../icons";
import { Chip, Empty, FilterButton, Loading, Panel, SearchInput, Stat, linkBtn, metaChip } from "../ui";
import { INVOICE_STATUSES, invoiceStatusMeta, jobStatusMeta, slotMeta, type InvoiceStatus } from "@/lib/crm/constants";
import { addDays, melbourneYmd, money, shortDate } from "@/lib/crm/format";

/** Operations › Job sheets & invoices: jobs to close out, and every invoice. */
export function BillingTab({ today }: { today: string }) {
  const { token } = useSession();
  const pending = useQuery(api.crm.billing.jobsToInvoice, { token, today });
  const invoices = useQuery(api.crm.billing.listInvoices, { token });
  const [filter, setFilter] = useState<InvoiceStatus | "all" | "overdue">("all");
  const [search, setSearch] = useState("");

  const overdue = (i: NonNullable<typeof invoices>[number]) =>
    i.status === "issued" && i.balance > 0 && addDays(melbourneYmd(i.issuedAt ?? 0), i.dueDays) < today;

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (invoices ?? []).filter((i) => {
      if (filter === "overdue" ? !overdue(i) : filter !== "all" && i.status !== filter) return false;
      return !q || `${i.customerName} inv-${i.number} ${i.number}`.toLowerCase().includes(q);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoices, filter, search, today]);

  if (!pending || !invoices) return <Loading />;
  const outstanding = invoices.filter((i) => i.status === "issued");
  const month = today.slice(0, 7);
  const issuedMonth = invoices.filter((i) => i.status !== "void" && i.status !== "draft" && i.jobDate.slice(0, 7) === month);

  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Jobs to invoice" value={pending.filter((p) => !p.draftNumber).length} sub={`${pending.filter((p) => p.draftNumber).length} drafts in progress`} icon="file" tone={pending.length ? "warn" : "default"} />
        <Stat label="Awaiting payment" value={money(outstanding.reduce((s, i) => s + i.balance, 0))} sub={`${outstanding.length} invoices`} icon="clock" />
        <Stat label="Overdue" value={money(invoices.filter(overdue).reduce((s, i) => s + i.balance, 0))} sub={`${invoices.filter(overdue).length} invoices`} icon="alert" tone={invoices.some(overdue) ? "warn" : "default"} />
        <Stat label="Invoiced this month" value={money(issuedMonth.reduce((s, i) => s + i.total, 0))} sub={`${issuedMonth.length} jobs`} icon="dollar" />
      </div>

      <Panel title="Close out jobs" sub="Fill in the timesheet, sub-contractor quotes and expenses, then issue the invoice">
        {pending.length === 0 ? (
          <p className="m-0 text-[13px] text-crm-ink-600">Every past job has an invoice. Nice.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {pending.map((j) => {
              const slot = slotMeta(j.timeSlot);
              return (
                <li key={j._id} className="flex flex-wrap items-center gap-3 border-t border-crm-fill py-2.5 first:border-t-0">
                  <span className={`h-2 w-2 rounded-[2px] ${slot.dot}`} />
                  <span className="w-28 text-[13px] text-crm-ink-600">{shortDate(j.date)}</span>
                  <div className="min-w-40 flex-1">
                    <div className="text-sm font-medium text-crm-ink">{j.customerName}</div>
                    <div className="truncate text-xs text-crm-ink-600">{j.pickupAddress}</div>
                  </div>
                  <Chip className={jobStatusMeta(j.status).chip}>{jobStatusMeta(j.status).label}</Chip>
                  {j.draftNumber && <Chip className={metaChip}>Draft INV-{j.draftNumber}</Chip>}
                  <Link href={`/crm/operations/jobs/${j._id}`} className={linkBtn}>
                    <Icon name="file" size={14} />
                    {j.draftNumber ? "Continue" : "Job sheet"}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput placeholder="Search customer or INV-…" value={search} onChange={(e) => setSearch(e.target.value)} className="w-full sm:w-64" />
        <FilterButton active={filter === "all"} onClick={() => setFilter("all")}>
          All <span className="tabular-nums text-crm-ink-400">{invoices.length}</span>
        </FilterButton>
        {INVOICE_STATUSES.map((s) => (
          <FilterButton key={s.id} active={filter === s.id} onClick={() => setFilter(s.id)}>
            {s.label} <span className="tabular-nums text-crm-ink-400">{invoices.filter((i) => i.status === s.id).length}</span>
          </FilterButton>
        ))}
        <FilterButton active={filter === "overdue"} onClick={() => setFilter("overdue")}>
          Overdue <span className="tabular-nums text-crm-ink-400">{invoices.filter(overdue).length}</span>
        </FilterButton>
      </div>

      {rows.length === 0 ? (
        <Empty>No invoices here yet. Issue one from a job sheet above.</Empty>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-crm-border bg-crm-surface shadow-crm-xs">
          <table className="w-full min-w-[820px] border-collapse text-[13px]">
            <thead className="text-left text-xs text-crm-ink-600">
              <tr className="border-b border-crm-border">
                {["Invoice", "Customer", "Job date", "Hours", "Total", "Paid", "Balance", "Status", ""].map((h) => (
                  <th key={h} className="px-3 py-2.5 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((i) => {
                const st = invoiceStatusMeta(i.status);
                return (
                  <tr key={i._id} className="border-t border-crm-fill first:border-t-0 hover:bg-crm-hover">
                    <td className="px-3 py-2.5 font-medium tabular-nums text-crm-ink">INV-{i.number}</td>
                    <td className="px-3 py-2.5 text-crm-ink">{i.customerName}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap text-crm-ink-600">{shortDate(i.jobDate)}</td>
                    <td className="px-3 py-2.5 tabular-nums text-crm-ink-600">{i.billableHours} h</td>
                    <td className="px-3 py-2.5 tabular-nums text-crm-ink">{money(i.total, true)}</td>
                    <td className="px-3 py-2.5 tabular-nums text-crm-ink-600">{money(i.paid, true)}</td>
                    <td className="px-3 py-2.5 font-semibold tabular-nums text-crm-ink">{i.status === "void" ? "—" : money(Math.max(0, i.balance), true)}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        <Chip className={st.chip}>{st.label}</Chip>
                        {overdue(i) && <Chip className="border-crm-red-bg bg-crm-red-bg text-crm-red-fg">Overdue</Chip>}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <Link href={`/crm/operations/jobs/${i.jobId}`} className={linkBtn}>
                        Open
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
