"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { PaymentDialog } from "@/components/crm/accounts/PaymentDialog";
import { Facts, MoneyRow, SearchBox, Section, SidePanel, Tabs } from "@/components/crm/accounts/shared";
import { Icon } from "@/components/crm/icons";
import { InvoicePreview } from "@/components/crm/invoices/InvoicePreview";
import { useSession } from "@/components/crm/session";
import { Btn, Chip, EmptyState, Face, Page, PageHeader, Spinner, StatCards, cx, focusRing } from "@/components/crm/ui";
import { dateTimeLabel, moveDateLabel } from "@/lib/crm/format";
import { canSee, itemFor } from "@/lib/crm/roles";
import { useNow } from "@/lib/crm/useNow";
import { clientTotals, crewTotals } from "@/lib/invoice";
import { melbourneToday } from "@/lib/melbourne";
import { audCents } from "@/lib/quote";

type Row = FunctionReturnType<typeof api.crm.accounts.invoices>["rows"][number];
type View = "paid" | "outstanding";

function matches(r: Row, q: string) {
  if (!q) return true;
  const hay = [r.customerName, `#${r.number}`, String(r.number), `q#${r.quoteNumber}`, r.paid?.method ?? ""].join(" ").toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .every((w) => hay.includes(w));
}

/** Accounts: customer invoices that are paid, and final ones still waiting on payment. */
export default function InvoicesPage() {
  const { me } = useSession();
  const item = itemFor("invoices");
  if (item && !canSee(item, me.role)) {
    return (
      <Page>
        <EmptyState icon="shield" title="You don't have access to this page" description="Invoices aren't part of your workspace. Ask an admin if you need them." />
      </Page>
    );
  }
  return <Invoices />;
}

function Invoices() {
  const { token } = useSession();
  const now = useNow();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const selected = params.get("invoice");
  const paid = useQuery(api.crm.accounts.invoices, { token, view: "paid" });
  const outstanding = useQuery(api.crm.accounts.invoices, { token, view: "outstanding" });
  const [view, setView] = useState<View>(() => (params.get("view") === "outstanding" ? "outstanding" : "paid"));
  const [q, setQ] = useState("");
  const [paying, setPaying] = useState<Row | null>(null);
  const markPaid = useMutation(api.crm.jobInvoices.markPaid);

  const data = view === "paid" ? paid : outstanding;
  const rows = (data?.rows ?? []).filter((r) => matches(r, q.trim()));
  const open = (id: string | null) => router.replace(id ? `${pathname}?invoice=${id}` : pathname, { scroll: false });

  const month = melbourneToday(now).slice(0, 7);
  const paidRows = paid?.rows ?? [];
  const thisMonth = paidRows.filter((r) => r.paid && melbourneToday(r.paid.at).slice(0, 7) === month);
  const owed = (outstanding?.rows ?? []).reduce((a, r) => a + r.balance, 0);
  const loaded = paid !== undefined && outstanding !== undefined;

  return (
    <div className="relative flex h-full min-h-0">
      <div className="min-w-0 flex-1 overflow-y-auto">
        <div className="crm-content mx-auto w-full max-w-[1240px] px-4 pt-7 pb-10 sm:px-6">
          <PageHeader title="Invoices" description="Customer invoices from operations. Paid ones complete the job; outstanding ones are final and waiting on the customer." />

          <div className="mt-6">
            <StatCards
              stats={[
                { label: "Received this month", value: loaded ? audCents(thisMonth.reduce((a, r) => a + (r.paid?.amount ?? 0), 0)) : "–", icon: "wallet", since: `${thisMonth.length} ${thisMonth.length === 1 ? "invoice" : "invoices"}` },
                { label: "Paid invoices", value: loaded ? String(paidRows.length) : "–", icon: "check", since: "All time" },
                { label: "Outstanding", value: loaded ? audCents(owed) : "–", icon: "alert", since: "Balance still due" },
                { label: "Awaiting payment", value: loaded ? String(outstanding.rows.length) : "–", icon: "clock", since: "Final, not paid" },
              ]}
            />
          </div>

          <div className="mt-6 flex flex-wrap items-end justify-between gap-3 border-b border-crm-border">
            <Tabs
              label="Invoice lists"
              value={view}
              onChange={setView}
              tabs={[
                { id: "paid", label: "Paid", count: paid ? paid.rows.length : null },
                { id: "outstanding", label: "Outstanding", count: outstanding ? outstanding.rows.length : null },
              ]}
            />
            <SearchBox value={q} onChange={setQ} placeholder="Search name or invoice #…" label="Search invoices" />
          </div>

          {data === undefined ? (
            <div className="grid place-items-center py-20">
              <Spinner />
            </div>
          ) : data.rows.length === 0 ? (
            <EmptyState
              icon="receipt"
              title={view === "paid" ? "No paid invoices yet" : "Nothing outstanding"}
              description={view === "paid" ? "Invoices show here once the customer's payment is recorded." : "Final invoices that haven't been paid show here."}
            />
          ) : rows.length === 0 ? (
            <EmptyState icon="search" title="No matching invoices" description="Try a different name or invoice number." />
          ) : (
            <ul className="m-0 mt-1 list-none p-0">
              {rows.map((r) => (
                <li key={r.quoteId} className="border-b border-crm-border last:border-b-0">
                  <button
                    type="button"
                    onClick={() => open(r.quoteId)}
                    aria-current={selected === r.quoteId ? "true" : undefined}
                    className={cx("flex min-h-[52px] w-full cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-crm-hover", selected === r.quoteId && "bg-crm-hover", focusRing)}
                  >
                    <Face name={r.customerName || "?"} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-[14px] text-crm-ink">{r.customerName || "Unnamed customer"}</span>
                        <span className="font-mono text-[11.5px] text-crm-ink-400">INV#{r.number}</span>
                      </span>
                      <span className="block truncate text-[12.5px] text-crm-ink-400">Job {moveDateLabel(r.jobDate, false)}</span>
                    </span>
                    <span className="hidden w-48 shrink-0 text-[12.5px] md:block">
                      {r.paid ? (
                        <>
                          <span className="block text-crm-ink-600">
                            {r.paid.method} · {dateTimeLabel(r.paid.at)}
                          </span>
                          <span className="block text-crm-ink-400">by {r.paid.by}</span>
                        </>
                      ) : (
                        <span className="text-crm-ink-400">{r.sentAt ? `Sent ${dateTimeLabel(r.sentAt)}` : "Not emailed yet"}</span>
                      )}
                    </span>
                    <span className="w-28 shrink-0 text-right">
                      <span className="block text-[13.5px] font-medium tabular-nums text-crm-ink">{audCents(r.paid ? r.paid.amount : r.balance)}</span>
                      <span className="block text-[12px] tabular-nums text-crm-ink-400">{r.paid ? `of ${audCents(r.clientTotal)}` : "due"}</span>
                    </span>
                    <span className="hidden w-[100px] shrink-0 text-right sm:block">
                      {r.paid ? (
                        <Chip tone="green" dot>
                          Paid
                        </Chip>
                      ) : (
                        <Chip tone="amber" dot>
                          Unpaid
                        </Chip>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {data?.capped && <p className="m-0 mt-4 text-[12.5px] text-crm-ink-400">Showing the latest 500.</p>}
        </div>
      </div>

      {selected && <InvoicePanel key={selected} quoteId={selected} now={now} onClose={() => open(null)} onPay={(r) => setPaying(r)} rows={[...paidRows, ...(outstanding?.rows ?? [])]} />}

      {paying && (
        <PaymentDialog
          title="Mark invoice as paid"
          description={`Records ${paying.customerName || "the customer"}'s payment for invoice #${paying.number}. The job then shows as completed everywhere.`}
          amountLabel="Amount received"
          defaultAmount={paying.balance}
          hint={`Balance due ${audCents(paying.balance)} · invoice total ${audCents(paying.clientTotal)}`}
          confirmLabel="Mark as paid"
          onClose={() => setPaying(null)}
          onConfirm={async (amount, method) => {
            await markPaid({ token, quoteId: paying.quoteId, amount, method });
            setPaying(null);
          }}
        />
      )}
    </div>
  );
}

function InvoicePanel({ quoteId, now, rows, onClose, onPay }: { quoteId: string; now: number; rows: Row[]; onClose: () => void; onPay: (r: Row) => void }) {
  const { token } = useSession();
  const inv = useQuery(api.crm.accounts.invoice, { token, quoteId });
  const unpay = useMutation(api.crm.jobInvoices.markUnpaid);
  const row = rows.find((r) => r.quoteId === quoteId) ?? null;

  return (
    <SidePanel label="Invoice details" width="w-[min(34rem,100%)]" heading={<>Invoice{inv && <span className="ms-1.5 font-mono text-crm-ink-400">#{inv.number}</span>}</>} onClose={onClose}>
      {inv === undefined ? (
        <div className="grid place-items-center py-16">
          <Spinner />
        </div>
      ) : inv === null ? (
        <p className="m-0 py-10 text-center text-[13px] text-crm-ink-400">This invoice doesn&apos;t exist any more.</p>
      ) : (
        <InvoiceDetail inv={inv} now={now} row={row} onPay={onPay} onUndo={() => void unpay({ token, quoteId: inv.quoteId as Id<"quotations"> })} />
      )}
    </SidePanel>
  );
}

function InvoiceDetail({
  inv,
  now,
  row,
  onPay,
  onUndo,
}: {
  inv: NonNullable<FunctionReturnType<typeof api.crm.accounts.invoice>>;
  now: number;
  row: Row | null;
  onPay: (r: Row) => void;
  onUndo: () => void;
}) {
  const c = clientTotals(inv.draft);
  const crew = crewTotals(inv.draft);
  const margin = c.subtotal - crew.total;
  return (
    <>
      {inv.paid ? (
        <div className="flex items-start gap-2.5 rounded-xl bg-crm-green-bg px-3.5 py-3 text-[13px] text-crm-green-fg">
          <Icon name="check" size={16} className="mt-0.5 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="font-medium">Paid · job completed</span>
            <span className="block">
              {audCents(inv.paid.amount)} by {inv.paid.method}, {dateTimeLabel(inv.paid.at)} · {inv.paid.by}
            </span>
          </span>
          <button type="button" onClick={onUndo} className={cx("cursor-pointer rounded text-[12.5px] font-medium underline underline-offset-2 hover:no-underline", focusRing)}>
            Undo
          </button>
        </div>
      ) : (
        row && (
          <Btn icon="wallet" className="h-9 w-full" onClick={() => onPay(row)}>
            Mark as paid · {audCents(c.balance)} due
          </Btn>
        )
      )}

      <div className="mt-5">
        <Section title="Summary">
          <MoneyRow label="Invoice total" amount={audCents(c.total)} />
          <MoneyRow label="Deposit paid" amount={`−${audCents(c.depositPaid)}`} muted />
          <MoneyRow label="Balance" amount={audCents(c.balance)} strong />
          <div className="mt-3" />
          <MoneyRow label="Platform fee" amount={audCents(c.platformFee)} muted />
          <MoneyRow label="Crew cost" amount={`−${audCents(crew.total)}`} muted />
          <MoneyRow label="Margin" detail="Charges before platform fee, less crew cost" amount={`${margin < 0 ? "−" : ""}${audCents(Math.abs(margin))}`} strong />
        </Section>
        <Section title="Details">
          <Facts
            rows={[
              ["Customer", inv.quote.move.customerName],
              ["Email", inv.quote.move.email],
              ["Phone", inv.quote.move.phone],
              ["Job date", moveDateLabel(inv.schedule.date)],
              ["Quote", `#${inv.quoteNumber}`],
              ["Emailed", inv.sentAt ? `${dateTimeLabel(inv.sentAt)}${inv.sentTo ? ` to ${inv.sentTo}` : ""}` : "Not yet"],
            ]}
          />
        </Section>
        <Section title="Invoice">
          <InvoicePreview draft={inv.draft} job={{ quoteNumber: inv.quoteNumber, quote: inv.quote, schedule: inv.schedule }} number={inv.number} issued={inv.sentAt ?? inv.updatedAt ?? now} />
        </Section>
      </div>
    </>
  );
}
