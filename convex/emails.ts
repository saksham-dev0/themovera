import { v } from "convex/values";
import { internalAction, internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";

// Must be an address on a domain verified in Resend, or every send 403s.
const FROM_ADDRESS = process.env.RESEND_FROM_ADDRESS ?? "Movera <noreply@themovera.com.au>";
const SALES_ADDRESS = process.env.SALES_EMAIL_ADDRESS ?? "sales@themovera.com.au";
// Blind-copied on every admin/lead notification (never on customer emails).
const CAMPAIGN_BCC_ADDRESS = process.env.CAMPAIGN_BCC_ADDRESS ?? "campaign@themovera.com.au";
// Extra recipient blind-copied on every email sent to SALES_ADDRESS.
const LEAD_BCC_ADDRESS = process.env.LEAD_BCC_ADDRESS ?? "justine@themovera.com.au";
const PHONE_DISPLAY = "03 7074 1820";

/** Minimal HTML escaping — every value below is customer-supplied. */
export function esc(value: unknown) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function sendEmail(payload: {
  to: string[];
  bcc?: string[];
  subject: string;
  html: string;
  replyTo?: string;
  /** Base64 file contents. */
  attachments?: { filename: string; content: string }[];
}) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn("RESEND_API_KEY not set — skipping email:", payload.subject);
    return false;
  }
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: FROM_ADDRESS,
      to: payload.to,
      ...(payload.bcc?.length ? { bcc: payload.bcc } : {}),
      subject: payload.subject,
      html: payload.html,
      ...(payload.replyTo ? { reply_to: payload.replyTo } : {}),
      ...(payload.attachments?.length ? { attachments: payload.attachments } : {}),
    }),
  });
  if (!response.ok) {
    throw new Error(`Resend request failed (${response.status}): ${await response.text()}`);
  }
  return true;
}

function thankYouHtml(name: string, movingFrom: string, movingTo: string, moveDate: string) {
  const firstName = name.trim().split(/\s+/)[0] || "there";
  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#f7f6f3;font-family:Helvetica,Arial,sans-serif;color:#4a5762;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f6f3;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e2dcc9;border-radius:14px;overflow:hidden;">
            <tr>
              <td style="background:#1b2a38;padding:22px 28px;">
                <div style="font-size:18px;font-weight:700;letter-spacing:1px;color:#ffffff;">MOVERA</div>
                <div style="font-size:12px;color:#c9d1cc;margin-top:4px;">Melbourne Removalists · Two Men and a Truck</div>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <h1 style="margin:0 0 12px;font-size:22px;color:#22303d;">Thanks, ${esc(firstName)} — we've got your request.</h1>
                <p style="margin:0 0 18px;font-size:15px;line-height:1.65;">
                  One of our Melbourne removalists will call you back with a genuine, no-obligation quote.
                  We don't sell your details to five competing movers — you deal with Movera, start to finish.
                </p>
                <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background:#eef4f8;border:1px solid #c6d8e5;border-radius:10px;padding:16px;margin-bottom:20px;">
                  <tr><td style="font-size:14px;line-height:1.9;color:#22303d;">
                    <strong>Moving from:</strong> ${esc(movingFrom) || "—"}<br />
                    <strong>Moving to:</strong> ${esc(movingTo) || "—"}<br />
                    <strong>Preferred date:</strong> ${esc(moveDate) || "—"}
                  </td></tr>
                </table>
                <p style="margin:0 0 8px;font-size:15px;line-height:1.65;">
                  Need to move sooner, or want to add details? Call us on
                  <strong style="color:#2c5f8a;">${PHONE_DISPLAY}</strong>.
                </p>
                <p style="margin:18px 0 0;font-size:13px;color:#7c8790;line-height:1.6;">
                  Every Movera move includes $100,000 goods-in-transit cover, trained and background-checked
                  crews, and one coordinator managing your job end to end.
                </p>
              </td>
            </tr>
            <tr>
              <td style="background:#f7f6f3;border-top:1px solid #e2dcc9;padding:18px 28px;font-size:12px;color:#7c8790;">
                Movera · Suite 1208/530 Little Collins Street, Melbourne VIC 3000 · ${PHONE_DISPLAY}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

/**
 * Sends the automatic "Thank You" email to a customer after they submit the
 * landing-page quote form. Requires RESEND_API_KEY (and optionally
 * RESEND_FROM_ADDRESS) to be set in the Convex deployment environment. When the
 * key is absent the action logs and exits without failing the submission.
 */
export const sendQuoteThankYou = internalAction({
  args: {
    quoteId: v.id("quoteRequests"),
    name: v.string(),
    email: v.string(),
    movingFrom: v.string(),
    movingTo: v.string(),
    moveDate: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const sent = await sendEmail({
      to: [args.email],
      subject: "Thanks for your quote request — Movera Removalists Melbourne",
      html: thankYouHtml(args.name, args.movingFrom, args.movingTo, args.moveDate),
    });
    if (sent) {
      await ctx.runMutation(internal.emails.markThankYouSent, { quoteId: args.quoteId });
    }
    return null;
  },
});

function row(label: string, value: unknown) {
  return `<tr>
    <td style="padding:6px 12px 6px 0;font-size:14px;color:#7c8790;white-space:nowrap;vertical-align:top;">${esc(label)}</td>
    <td style="padding:6px 0;font-size:14px;color:#22303d;"><strong>${esc(value) || "—"}</strong></td>
  </tr>`;
}

/**
 * Notifies the sales team. Fires twice per customer — once the moment step 1 is
 * submitted, again when the step-2 detail arrives — both under the same
 * incrementing reference number so the two emails are obviously one job.
 */
export const sendSalesNotification = internalAction({
  args: {
    quoteId: v.id("quoteRequests"),
    stage: v.union(v.literal("step1"), v.literal("step2")),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const quote = await ctx.runQuery(internal.quotes.getQuote, { quoteId: args.quoteId });
    if (quote === null) return null;

    const ref = `MOV-${quote.reference ?? 0}`;
    const isStepTwo = args.stage === "step2";
    const two = quote.stepTwo;

    const heading = isStepTwo
      ? `${ref} · Step 2 complete — full move detail`
      : `${ref} · New lead (step 1)`;

    const detailRows = isStepTwo && two
      ? [
          row("Property type", two.propertyType),
          row("Bedrooms / size", two.bedrooms),
          row("Pickup access", two.pickupAccess),
          row("Drop-off access", two.dropoffAccess),
          row("Preferred time", two.preferredTime),
          row("Packing help", two.packingHelp),
          row("Special items", two.specialItems),
        ].join("")
      : "";

    const html = `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#f7f6f3;font-family:Helvetica,Arial,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f6f3;padding:24px 12px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;background:#ffffff;border:1px solid #e2dcc9;border-radius:14px;overflow:hidden;">
          <tr><td style="background:${isStepTwo ? "#1a7f72" : "#1b2a38"};padding:20px 26px;">
            <div style="font-size:12px;letter-spacing:1.5px;color:#c9d1cc;text-transform:uppercase;">Movera Sales — Local Movers Melbourne</div>
            <div style="font-size:20px;font-weight:700;color:#ffffff;margin-top:6px;">${esc(heading)}</div>
          </td></tr>
          <tr><td style="padding:24px 26px;">
            <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
              ${row("Reference", ref)}
              ${row("Name", quote.name)}
              ${row("Phone", quote.phone)}
              ${row("Email", quote.email)}
              ${row("Moving from", quote.movingFrom)}
              ${row("Moving to", quote.movingTo)}
              ${row("Move date", quote.moveDate)}
              ${detailRows}
            </table>
            <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin-top:18px;border-top:1px solid #e2dcc9;padding-top:12px;">
              ${row("IP address", quote.ipAddress)}
              ${row("Source", quote.source)}
              ${row("Browser", quote.userAgent)}
            </table>
            ${
              isStepTwo
                ? ""
                : `<p style="margin:18px 0 0;font-size:13px;color:#7c8790;line-height:1.6;">Step 2 detail will follow in a second email under this same reference (${esc(ref)}) if the customer completes it.</p>`
            }
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;

    await sendEmail({
      to: [SALES_ADDRESS],
      bcc: [CAMPAIGN_BCC_ADDRESS, LEAD_BCC_ADDRESS],
      subject: `${ref} — ${isStepTwo ? "Step 2 complete" : "New quote request"}: ${quote.name} (${quote.movingFrom} → ${quote.movingTo ?? "?"})`,
      html,
      replyTo: quote.email,
    });
    return null;
  },
});

export const markThankYouSent = internalMutation({
  args: { quoteId: v.id("quoteRequests") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.patch(args.quoteId, { thankYouEmailSent: true });
    return null;
  },
});

/**
 * Notifies the team of a grievance submitted from the home-page footer form.
 * Reply-to is the complainant so a coordinator can respond directly.
 */
export const sendGrievanceNotification = internalAction({
  args: { grievanceId: v.id("grievances") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const g = await ctx.runQuery(internal.grievances.getGrievance, {
      grievanceId: args.grievanceId,
    });
    if (g === null) return null;

    const html = `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#f7f6f3;font-family:Helvetica,Arial,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f6f3;padding:24px 12px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;background:#ffffff;border:1px solid #e2dcc9;border-radius:14px;overflow:hidden;">
          <tr><td style="background:#8c3b2f;padding:20px 26px;">
            <div style="font-size:12px;letter-spacing:1.5px;color:#f1d9d4;text-transform:uppercase;">Movera — Customer Grievance</div>
            <div style="font-size:20px;font-weight:700;color:#ffffff;margin-top:6px;">${esc(g.issueType)} — ${esc(g.name)}</div>
          </td></tr>
          <tr><td style="padding:24px 26px;">
            <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
              ${row("Issue type", g.issueType)}
              ${row("Booking number", g.bookingNumber)}
              ${row("Name", g.name)}
              ${row("Email", g.email)}
              ${row("Phone", g.phone)}
              ${row("Alternate phone", g.altPhone)}
              ${row("Current address", `${g.address}, ${g.city} ${g.state} ${g.postcode ?? ""}`.trim())}
              ${row("Pick-up address", g.pickupAddress)}
              ${row("Drop-off address", g.dropoffAddress)}
              ${row("Pick-up date", g.pickupDate)}
              ${row("Delivery date", g.deliveryDate)}
              ${row("Declaration signed", g.declarationAccepted ? "Yes" : "No")}
            </table>
            <div style="margin-top:18px;border-top:1px solid #e2dcc9;padding-top:14px;">
              <div style="font-size:14px;color:#7c8790;margin-bottom:6px;">Comments</div>
              <div style="font-size:14px;color:#22303d;line-height:1.6;white-space:pre-wrap;">${esc(g.comments)}</div>
            </div>
            ${
              g.attachmentUrl
                ? `<p style="margin:18px 0 0;font-size:14px;"><a href="${esc(g.attachmentUrl)}" style="color:#1a7f72;">View attachment${g.attachmentName ? ` (${esc(g.attachmentName)})` : ""}</a></p>`
                : ""
            }
            <p style="margin:18px 0 0;font-size:13px;color:#7c8790;line-height:1.6;">Reply to this email to reach the customer directly. Phone: ${esc(PHONE_DISPLAY)}</p>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;

    await sendEmail({
      to: [SALES_ADDRESS],
      bcc: [CAMPAIGN_BCC_ADDRESS, LEAD_BCC_ADDRESS],
      subject: `Grievance — ${g.issueType}: ${g.name}${g.bookingNumber ? ` (Booking ${g.bookingNumber})` : ""}`,
      html,
      replyTo: g.email,
    });
    return null;
  },
});
