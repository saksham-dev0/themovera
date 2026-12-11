import { ConvexError, v } from "convex/values";
import { action, internalMutation, internalQuery } from "../_generated/server";
import { internal } from "../_generated/api";
import { esc, sendEmail } from "../emails";
import { invoiceDraft, quotationDraft } from "../schema";
import { clientTotals } from "../../lib/invoice";
import { audCents } from "../../lib/quote";
import { requireStaff } from "./session";
import { buildInvoicePdf } from "./invoicePdf";
import { BUSINESS, toBase64 } from "./quotePdf";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Checks the caller (operations/admin) and loads the saved invoice and its job. */
export const loadForSend = internalQuery({
  args: { token: v.string(), quoteId: v.id("quotations") },
  returns: v.object({
    staffId: v.id("staff"),
    staffName: v.string(),
    number: v.number(),
    quoteNumber: v.number(),
    quote: quotationDraft,
    scheduleDate: v.string(),
    invoice: invoiceDraft,
  }),
  handler: async (ctx, args) => {
    const me = await requireStaff(ctx, args.token, ["operations"]);
    const q = await ctx.db.get("quotations", args.quoteId);
    if (q === null || !q.schedule) throw new ConvexError("This job isn't scheduled any more.");
    const inv = await ctx.db
      .query("jobInvoices")
      .withIndex("by_quoteId", (x) => x.eq("quoteId", q._id))
      .unique();
    if (inv === null) throw new ConvexError("Save the invoice before sending it.");
    return { staffId: me._id, staffName: me.name, number: inv.number, quoteNumber: q.number, quote: q.draft, scheduleDate: q.schedule.date, invoice: inv.draft };
  },
});

export const markSent = internalMutation({
  args: { quoteId: v.id("quotations"), to: v.string(), staffId: v.id("staff") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const inv = await ctx.db
      .query("jobInvoices")
      .withIndex("by_quoteId", (x) => x.eq("quoteId", args.quoteId))
      .unique();
    if (inv === null) return null;
    // A sent invoice is final.
    await ctx.db.patch("jobInvoices", inv._id, { sentAt: Date.now(), sentTo: args.to, sentBy: args.staffId, status: "final" });
    return null;
  },
});

/** "Send invoice": builds the PDF from the SAVED invoice and emails it to the customer. */
export const send = action({
  args: { token: v.string(), quoteId: v.id("quotations"), to: v.string(), message: v.string() },
  returns: v.object({ sentAt: v.number(), to: v.string() }),
  handler: async (ctx, args) => {
    const to = args.to.trim().toLowerCase().slice(0, 200);
    if (!EMAIL_RE.test(to)) throw new ConvexError("Enter a valid email address.");
    const message = args.message.trim().slice(0, 2000);

    const d = await ctx.runQuery(internal.crm.invoiceEmail.loadForSend, { token: args.token, quoteId: args.quoteId });
    const totals = clientTotals(d.invoice);
    if (totals.total <= 0) throw new ConvexError("This invoice has no charges yet.");

    const pdf = await buildInvoicePdf({ number: d.number, quoteNumber: d.quoteNumber, quote: d.quote, scheduleDate: d.scheduleDate, invoice: d.invoice, issuedAt: Date.now() });
    const firstName = d.quote.move.customerName.trim().split(/\s+/)[0] || "there";

    let sent: boolean;
    try {
      sent = await sendEmail({
        to: [to],
        replyTo: BUSINESS.email,
        subject: `Your Movera invoice #${d.number}`,
        html: invoiceEmailHtml({ firstName, number: d.number, total: audCents(totals.total), balance: audCents(totals.balance), message, from: d.staffName }),
        attachments: [{ filename: `Movera-invoice-${d.number}.pdf`, content: toBase64(pdf) }],
      });
    } catch (e) {
      console.error("Invoice email failed", e);
      throw new ConvexError("The email service rejected the invoice. Try again in a minute.");
    }
    if (!sent) throw new ConvexError("Email isn't set up on this server (RESEND_API_KEY missing).");

    await ctx.runMutation(internal.crm.invoiceEmail.markSent, { quoteId: args.quoteId, to, staffId: d.staffId });
    return { sentAt: Date.now(), to };
  },
});

function invoiceEmailHtml(p: { firstName: string; number: number; total: string; balance: string; message: string; from: string }) {
  const msg = p.message ? `<p style="margin:0 0 18px;font-size:15px;line-height:1.65;white-space:pre-line;">${esc(p.message)}</p>` : "";
  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#f7f6f3;font-family:Helvetica,Arial,sans-serif;color:#4a5762;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f6f3;padding:24px 12px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e2dcc9;border-radius:14px;overflow:hidden;">
          <tr><td style="background:#1b2a38;padding:22px 28px;">
            <div style="font-size:18px;font-weight:700;letter-spacing:1px;color:#ffffff;">MOVERA</div>
            <div style="font-size:12px;color:#c9d1cc;margin-top:4px;">${esc(BUSINESS.tagline)}</div>
          </td></tr>
          <tr><td style="padding:28px;">
            <h1 style="margin:0 0 12px;font-size:22px;color:#22303d;">Hi ${esc(p.firstName)}, here's your invoice.</h1>
            ${msg}
            <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background:#eef4f8;border:1px solid #c6d8e5;border-radius:10px;padding:16px;margin-bottom:20px;">
              <tr><td style="font-size:14px;line-height:1.9;color:#22303d;">
                <strong>Invoice:</strong> #${p.number}<br />
                <strong>Total:</strong> ${esc(p.total)}<br />
                <strong>Balance due:</strong> ${esc(p.balance)}
              </td></tr>
            </table>
            <p style="margin:0 0 18px;font-size:15px;line-height:1.65;">The full invoice is attached as a PDF. Thanks for moving with Movera. Reply to this email or call <strong>${esc(BUSINESS.phone)}</strong> with any questions.</p>
            <p style="margin:0;font-size:15px;line-height:1.65;">${esc(p.from)}<br />Movera</p>
          </td></tr>
          <tr><td style="padding:16px 28px;border-top:1px solid #eee;font-size:12px;color:#8a949c;">
            Movera · ${esc(BUSINESS.address)} · ${esc(BUSINESS.phone)}
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
}
