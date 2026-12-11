"use client";

import { customerView, type InvoiceDraft } from "@/lib/invoice";
import { audCents } from "@/lib/quote";
import { moveDateLabel } from "@/lib/crm/format";
import type { JobInfo } from "./steps";

/**
 * The customer's invoice as they'd see it. Like the quote PDF, the platform
 * fee is never named: it's spread over the lines so they add up to the total.
 */
export function InvoicePreview({ draft, job, number, issued }: { draft: InvoiceDraft; job: JobInfo; number: number | null; issued: number }) {
  const c = draft.client;
  const m = job.quote.move;
  const v = customerView(draft, audCents);
  const { charges, deductions, subtotal } = v;
  const dedTotal = v.deductionTotal;
  const t = { total: v.total, depositPaid: v.depositPaid, balance: v.balance };
  const date = new Date(issued).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric" });

  return (
    <div className="overflow-hidden rounded-xl bg-white text-[12px] text-[#22303d] shadow-sm ring-1 ring-crm-border" aria-label="Invoice preview">
      <div className="flex items-start justify-between gap-4 bg-[#1b2a38] px-5 py-4 text-white">
        <div>
          <div className="text-[17px] font-bold tracking-wide">MOVERA</div>
          <div className="text-[10.5px] text-[#c9d1cc]">Melbourne Removalists · 03 7074 1820</div>
        </div>
        <div className="text-right">
          <div className="text-[14px] font-bold">INVOICE {number ? `#${number}` : "(draft)"}</div>
          <div className="text-[10.5px] text-[#c9d1cc]">{date}</div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4 px-5 py-4">
        <div>
          <div className="text-[10px] font-semibold tracking-wide text-[#6b7884] uppercase">Bill to</div>
          <div className="mt-1 font-medium">{m.customerName || "Customer"}</div>
          <div className="text-[#4a5762]">{m.phone}</div>
          <div className="break-all text-[#4a5762]">{m.email}</div>
        </div>
        <div>
          <div className="text-[10px] font-semibold tracking-wide text-[#6b7884] uppercase">Job</div>
          <div className="mt-1">{moveDateLabel(job.schedule.date)}</div>
          <div className="text-[#4a5762]">
            {m.movingFrom || "—"} → {m.movingTo || "—"}
          </div>
          <div className="text-[#4a5762]">Quote #{job.quoteNumber}</div>
        </div>
      </div>

      <div className="px-5">
        <div className="flex justify-between border-b border-[#e2dcc9] pb-1 text-[10px] font-semibold tracking-wide text-[#6b7884] uppercase">
          <span>Description</span>
          <span>Amount</span>
        </div>
        {charges.length === 0 && <p className="m-0 py-3 text-[#6b7884]">No charges yet.</p>}
        {charges.map((r, i) => (
          <div key={i} className="flex justify-between gap-4 border-b border-[#eeeae0] py-1.5">
            <span className="min-w-0">
              <span className="block">{r.label}</span>
              {r.detail && <span className="block text-[10.5px] text-[#6b7884]">{r.detail}</span>}
            </span>
            <span className="shrink-0 tabular-nums">{audCents(r.amount)}</span>
          </div>
        ))}
        {deductions.length > 0 && (
          <>
            <div className="mt-3 border-b border-[#e2dcc9] pb-1 text-[10px] font-semibold tracking-wide text-[#6b7884] uppercase">Deductions</div>
            {deductions.map((r, i) => (
              <div key={i} className="flex justify-between gap-4 border-b border-[#eeeae0] py-1.5">
                <span className="min-w-0">
                  <span className="block">{r.label}</span>
                  {r.detail && <span className="block text-[10.5px] text-[#6b7884]">{r.detail}</span>}
                </span>
                <span className="shrink-0 tabular-nums">−{audCents(r.amount)}</span>
              </div>
            ))}
          </>
        )}
      </div>

      <div className="mx-5 my-4 ms-auto w-60 rounded-lg bg-[#f4f6f8] px-4 py-3">
        <div className="flex justify-between py-0.5">
          <span>Subtotal</span>
          <span className="tabular-nums">{audCents(subtotal)}</span>
        </div>
        {dedTotal > 0 && (
          <div className="flex justify-between py-0.5">
            <span>Deductions</span>
            <span className="tabular-nums">−{audCents(dedTotal)}</span>
          </div>
        )}
        <div className="flex justify-between border-t border-[#e2dcc9] pt-1.5 text-[13px] font-bold">
          <span>Total</span>
          <span className="tabular-nums">{audCents(t.total)}</span>
        </div>
        {t.depositPaid > 0 && (
          <div className="flex justify-between py-0.5 text-[#6b7884]">
            <span>Deposit paid</span>
            <span className="tabular-nums">−{audCents(t.depositPaid)}</span>
          </div>
        )}
        <div className="flex justify-between pt-1 text-[13px] font-bold">
          <span>Balance due</span>
          <span className="tabular-nums">{audCents(t.balance)}</span>
        </div>
      </div>

      {c.notes.trim() && <p className="m-0 px-5 pb-4 whitespace-pre-line text-[#4a5762]">{c.notes}</p>}
      <div className="border-t border-[#eeeae0] px-5 py-2.5 text-[10px] text-[#6b7884]">Movera · Suite 1208/530 Little Collins Street, Melbourne VIC 3000 · 03 7074 1820</div>
    </div>
  );
}
