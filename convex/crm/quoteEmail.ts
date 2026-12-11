import { ConvexError, v } from "convex/values";
import { action, internalMutation, internalQuery } from "../_generated/server";
import { internal } from "../_generated/api";
import { esc, sendEmail } from "../emails";
import { quotationDraft } from "../schema";
import { audCents, quoteTotals } from "../../lib/quote";
import { requireStaff } from "./session";
import { BUSINESS, buildQuotePdf, toBase64 } from "./quotePdf";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Checks the caller (sales/admin) and loads the saved quote to send. */
export const loadForSend = internalQuery({
  args: { token: v.string(), quoteId: v.id("quotations") },
  returns: v.object({ staffId: v.id("staff"), staffName: v.string(), number: v.number(), draft: quotationDraft }),
  handler: async (ctx, args) => {
    const me = await requireStaff(ctx, args.token, ["sales"]);
    const q = await ctx.db.get("quotations", args.quoteId);
    if (q === null) throw new ConvexError("This quote no longer exists.");
    return { staffId: me._id, staffName: me.name, number: q.number, draft: q.draft };
  },
});

export const markSent = internalMutation({
  args: { quoteId: v.id("quotations"), to: v.string(), staffId: v.id("staff") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const q = await ctx.db.get("quotations", args.quoteId);
    if (q === null) return null;
    // A sent quote is final: mark it ready.
    await ctx.db.patch("quotations", args.quoteId, { sentAt: Date.now(), sentTo: args.to, sentBy: args.staffId, status: "ready" });
    return null;
  },
});

/**
 * "Send the quote": builds the PDF from the SAVED quote (the wizard saves
 * first) and emails it to the customer through Resend.
 */
export const send = action({
  args: { token: v.string(), quoteId: v.id("quotations"), to: v.string(), message: v.string() },
  returns: v.object({ sentAt: v.number(), to: v.string() }),
  handler: async (ctx, args) => {
    const to = args.to.trim().toLowerCase().slice(0, 200);
    if (!EMAIL_RE.test(to)) throw new ConvexError("Enter a valid email address.");
    const message = args.message.trim().slice(0, 2000);

    const q = await ctx.runQuery(internal.crm.quoteEmail.loadForSend, { token: args.token, quoteId: args.quoteId });
    const totals = quoteTotals(q.draft);
    if (totals.total <= 0) throw new ConvexError("This quote has no price yet. Add prices before sending it.");

    const pdf = await buildQuotePdf({ number: q.number, draft: q.draft, issuedAt: Date.now() });
    const firstName = q.draft.move.customerName.trim().split(/\s+/)[0] || "there";

    let sent: boolean;
    try {
      sent = await sendEmail({
        to: [to],
        replyTo: BUSINESS.email,
        subject: `Your Movera moving quote #${q.number}`,
        html: quoteEmailHtml({ firstName, number: q.number, total: audCents(totals.total), deposit: totals.deposit > 0 ? audCents(totals.deposit) : null, message, from: q.staffName }),
        attachments: [{ filename: `Movera-quote-${q.number}.pdf`, content: toBase64(pdf) }],
      });
    } catch (e) {
      console.error("Quote email failed", e);
      throw new ConvexError("The email service rejected the quote. Try again in a minute.");
    }
    if (!sent) throw new ConvexError("Email isn't set up on this server (RESEND_API_KEY missing).");

    await ctx.runMutation(internal.crm.quoteEmail.markSent, { quoteId: args.quoteId, to, staffId: q.staffId });
    return { sentAt: Date.now(), to };
  },
});

function quoteEmailHtml(p: { firstName: string; number: number; total: string; deposit: string | null; message: string; from: string }) {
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
            <h1 style="margin:0 0 12px;font-size:22px;color:#22303d;">Hi ${esc(p.firstName)}, here's your moving quote.</h1>
            ${msg}
            <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background:#eef4f8;border:1px solid #c6d8e5;border-radius:10px;padding:16px;margin-bottom:20px;">
              <tr><td style="font-size:14px;line-height:1.9;color:#22303d;">
                <strong>Quote:</strong> #${p.number}<br />
                <strong>Total:</strong> ${esc(p.total)}${p.deposit ? `<br /><strong>Deposit to book:</strong> ${esc(p.deposit)}` : ""}
              </td></tr>
            </table>
            <p style="margin:0 0 18px;font-size:15px;line-height:1.65;">The full quote is attached as a PDF. Reply to this email or call us on <strong>${esc(BUSINESS.phone)}</strong> to book or ask anything.</p>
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
