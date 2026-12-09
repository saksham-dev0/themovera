"use client";

import { computeInvoice, type InvoiceData } from "@/convex/crm/invoiceMath";
import { money, shortDate } from "@/lib/crm/format";
import { brandFontVars } from "@/lib/fonts";

export type InvoiceDoc = InvoiceData & {
  number: number | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  pickupAddress: string;
  dropoffAddress: string;
  jobDate: string;
  crewSize: number;
  trucks: number;
  truckSize: string;
  dueDays: number;
  notes: string;
  issuedAt: number | null;
  reference: number | null;
};

function fmtDate(ms: number) {
  return new Date(ms).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "Australia/Melbourne" });
}

/** Customer tax invoice (printed / saved as PDF). Brand fonts, like the quotation. */
export function InvoicePreview({ inv, now }: { inv: InvoiceDoc; now: number }) {
  const t = computeInvoice(inv);
  const ts = inv.timesheet;
  const issued = inv.issuedAt ?? now;
  const due = fmtDate(issued + inv.dueDays * 86_400_000);

  const rows: [string, string, number][] = [];
  if (inv.pricingType === "hourly") {
    rows.push([
      `Labour — ${inv.crewSize} removalists + ${inv.trucks} × ${inv.truckSize || "truck"}`,
      `${t.movingHours} h on site${ts.callOutHours ? ` + ${ts.callOutHours} h call-out` : ""} = ${t.billableHours} h × ${money(inv.hourlyRate, true)}`,
      t.labour,
    ]);
  } else {
    rows.push([`Fixed price move — ${inv.crewSize} removalists + ${inv.trucks} × ${inv.truckSize || "truck"}`, "", t.labour]);
  }
  if (t.calloutFee) rows.push(["Call-out / travel fee", "", t.calloutFee]);
  if (t.fuelLevy) rows.push(["Fuel levy", "", t.fuelLevy]);
  for (const l of inv.lines) rows.push([l.name || "Item", l.qty !== 1 ? `${l.qty} × ${money(l.unitPrice, true)}` : "", l.qty * l.unitPrice]);
  for (const e of inv.expenses.filter((x) => x.recharge)) rows.push([e.name || "Expense", "Recharged at cost", e.amount]);

  return (
    <div id="quote-print" className={`${brandFontVars} rounded-[12px] border border-border bg-white p-6 font-sans text-sm text-ink-800 sm:p-8`}>
      <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-ink-900 pb-4">
        <div>
          <div className="font-display text-2xl font-bold tracking-[3px] text-ink-800">MOVERA</div>
          <div className="text-xs text-ink-400">Melbourne Removalists · 03 7074 1820 · themovera.com.au</div>
        </div>
        <div className="text-right">
          <div className="font-display text-lg font-bold text-ink-800">Tax Invoice {inv.number ? `INV-${inv.number}` : "(draft)"}</div>
          <div className="text-xs text-ink-400">Issued {fmtDate(issued)} · Due {due}</div>
          {inv.reference && <div className="text-xs text-ink-400">Customer ref #{inv.reference}</div>}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 py-4 sm:grid-cols-3">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wide text-ink-400">Bill to</div>
          <div className="font-semibold">{inv.customerName}</div>
          <div className="text-xs">{inv.customerPhone}</div>
          <div className="text-xs">{inv.customerEmail}</div>
        </div>
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wide text-ink-400">Move</div>
          <div className="font-semibold">{shortDate(inv.jobDate)}</div>
          {inv.pricingType === "hourly" && ts.startTime && ts.finishTime && (
            <div className="text-xs">
              On site {ts.startTime} – {ts.finishTime}
              {ts.breakMinutes ? ` · ${ts.breakMinutes} min break deducted` : ""}
            </div>
          )}
          {inv.pricingType === "hourly" && <div className="text-xs">Worked {t.workedHours} h · min {ts.minimumHours} h · 30-min increments</div>}
        </div>
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wide text-ink-400">Route</div>
          <div className="text-xs">
            <b>From:</b> {inv.pickupAddress || "—"}
          </div>
          <div className="text-xs">
            <b>To:</b> {inv.dropoffAddress || "—"}
          </div>
        </div>
      </div>

      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-ink-400">
            <th className="py-2">Description</th>
            <th className="py-2">Detail</th>
            <th className="py-2 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([a, b, c], i) => (
            <tr key={i} className="border-b border-border/60">
              <td className="py-2 pr-2">{a}</td>
              <td className="py-2 pr-2 text-xs text-ink-600">{b}</td>
              <td className="py-2 text-right tabular-nums">{money(c, true)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={2} className="pt-3 text-right">Subtotal</td>
            <td className="pt-3 text-right tabular-nums">{money(t.subtotal, true)}</td>
          </tr>
          {t.discount > 0 && (
            <tr>
              <td colSpan={2} className="text-right text-teal-500">Discount</td>
              <td className="text-right tabular-nums text-teal-500">−{money(t.discount, true)}</td>
            </tr>
          )}
          {t.gst > 0 && (
            <tr>
              <td colSpan={2} className="text-right">GST (10%)</td>
              <td className="text-right tabular-nums">{money(t.gst, true)}</td>
            </tr>
          )}
          <tr>
            <td colSpan={2} className="pt-2 text-right font-display text-base font-bold text-ink-800">Total {inv.includeGst ? "(inc. GST)" : ""}</td>
            <td className="pt-2 text-right font-display text-lg font-bold tabular-nums text-ink-800">{money(t.total, true)}</td>
          </tr>
          {inv.payments.map((p, i) => (
            <tr key={i}>
              <td colSpan={2} className="text-right text-xs text-ink-600">
                Less {p.method || "payment"} {p.date ? `(${shortDate(p.date)})` : ""}
              </td>
              <td className="text-right text-xs tabular-nums">−{money(p.amount, true)}</td>
            </tr>
          ))}
          <tr>
            <td colSpan={2} className="pt-2 text-right font-display text-base font-bold text-ink-800">Balance due</td>
            <td className="pt-2 text-right font-display text-lg font-bold tabular-nums whitespace-nowrap text-teal-500">{money(Math.max(0, t.balance), true)}</td>
          </tr>
        </tfoot>
      </table>

      {inv.notes && <p className="mt-6 whitespace-pre-wrap text-xs text-ink-600">{inv.notes}</p>}
      <p className="mt-6 border-t border-border pt-3 text-[11px] text-ink-400">
        Payment due within {inv.dueDays} days by bank transfer or card (1.8% card surcharge). Please quote INV-{inv.number ?? "—"} as your reference. Thank you for moving with Movera.
      </p>
    </div>
  );
}
