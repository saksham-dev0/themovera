import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { customerView, type InvoiceDraft } from "../../lib/invoice";
import { audCents, type QuoteDraft } from "../../lib/quote";
import { BUSINESS, H, INK, LINE, M, MUTED, NAVY, TINT, W, ensure, facts, heading, priceRow, safe, text, wrap, type Ctx } from "./quotePdf";

/**
 * The customer's job invoice as a PDF (A4), in the same style as the quote
 * PDF. Lines come from customerView(), exactly like the on-screen preview:
 * the platform fee is folded into the prices, crew charges never appear.
 */
export async function buildInvoicePdf(p: {
  number: number;
  quoteNumber: number;
  quote: QuoteDraft;
  scheduleDate: string;
  invoice: InvoiceDraft;
  issuedAt: number;
}): Promise<Uint8Array> {
  const m = p.quote.move;
  const v = customerView(p.invoice, audCents);

  const doc = await PDFDocument.create();
  doc.setTitle(`Invoice #${p.number} - ${BUSINESS.name}`);
  doc.setAuthor(BUSINESS.name);
  const c: Ctx = { doc, page: doc.addPage([W, H]), y: H - M, font: await doc.embedFont(StandardFonts.Helvetica), bold: await doc.embedFont(StandardFonts.HelveticaBold) };

  const fmtDate = (ms: number) => new Date(ms).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "Australia/Melbourne" });
  const ymdLabel = (ymd: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(ymd) ? new Date(`${ymd}T00:00:00`).toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : ymd;
  const pale = rgb(0.79, 0.82, 0.8);

  // Header band
  c.page.drawRectangle({ x: 0, y: H - 110, width: W, height: 110, color: NAVY });
  text(c, BUSINESS.name.toUpperCase(), M, { y: H - 52, size: 22, bold: true, color: rgb(1, 1, 1) });
  text(c, BUSINESS.tagline, M, { y: H - 70, size: 10, color: pale });
  text(c, `${BUSINESS.phone}  ·  ${BUSINESS.email}  ·  ${BUSINESS.web}`, M, { y: H - 86, size: 8.5, color: pale });
  const title = `INVOICE #${p.number}`;
  text(c, title, W - M - c.bold.widthOfTextAtSize(title, 16), { y: H - 52, size: 16, bold: true, color: rgb(1, 1, 1) });
  const issued = `Issued ${fmtDate(p.issuedAt)}`;
  text(c, issued, W - M - c.font.widthOfTextAtSize(issued, 9), { y: H - 70, size: 9, color: pale });
  const ref = `Quote #${p.quoteNumber}`;
  text(c, ref, W - M - c.font.widthOfTextAtSize(ref, 9), { y: H - 84, size: 9, color: pale });
  c.y = H - 110 - 8;

  heading(c, "Bill to");
  facts(c, [
    ["Name", m.customerName],
    ["Phone", m.phone],
    ["Email", m.email],
  ]);

  heading(c, "Job");
  facts(c, [
    ["Moving date", ymdLabel(p.scheduleDate)],
    ["Moving from", m.movingFrom],
    ["Moving to", m.movingTo],
    ...p.quote.extraStops.filter((s) => s.suburb.trim()).map((s, i): [string, string] => [`Extra stop ${i + 1}`, s.suburb]),
  ]);

  heading(c, "Charges");
  if (v.charges.length === 0) {
    text(c, "No charges.", M, { color: MUTED });
    c.y -= 18;
  }
  for (const r of v.charges) priceRow(c, r.label, r.detail ?? "", audCents(r.amount));
  if (v.deductions.length) {
    heading(c, "Deductions");
    for (const r of v.deductions) priceRow(c, r.label, r.detail ?? "", `-${audCents(r.amount)}`);
  }

  // Totals box
  const rows: [string, string, boolean, boolean][] = [["Subtotal", audCents(v.subtotal), false, false]];
  if (v.deductionTotal > 0) rows.push(["Deductions", `-${audCents(v.deductionTotal)}`, false, false]);
  rows.push(["Total", audCents(v.total), true, false]);
  if (v.depositPaid > 0) rows.push(["Deposit paid", `-${audCents(v.depositPaid)}`, false, true]);
  rows.push(["Balance due", audCents(v.balance), true, false]);
  const boxH = rows.length * 19 + 22;
  ensure(c, boxH + 10);
  c.y -= 8;
  const boxX = W - M - 250;
  c.page.drawRectangle({ x: boxX, y: c.y - boxH, width: 250, height: boxH, color: TINT });
  let yy = c.y - 20;
  for (const [label, val, strong, muted] of rows) {
    const size = strong ? 12 : 10;
    const f = strong ? c.bold : c.font;
    const color = muted ? MUTED : INK;
    if (strong) c.page.drawLine({ start: { x: boxX + 14, y: yy + 14 }, end: { x: W - M - 14, y: yy + 14 }, thickness: 0.5, color: LINE });
    text(c, label, boxX + 14, { y: yy, size, bold: strong, color });
    text(c, val, W - M - 14 - f.widthOfTextAtSize(safe(val), size), { y: yy, size, bold: strong, color });
    yy -= 19;
  }
  c.y -= boxH + 6;

  if (v.balance > 0) {
    ensure(c, 30);
    c.y -= 10;
    for (const ln of wrap(`Please pay the balance of ${audCents(v.balance)}. Questions? Call ${BUSINESS.phone} or reply to this email.`, c.font, 9.5, W - 2 * M)) {
      text(c, ln, M, { size: 9.5 });
      c.y -= 13;
    }
  }

  if (p.invoice.client.notes.trim()) {
    heading(c, "Notes");
    for (const ln of wrap(p.invoice.client.notes, c.font, 10, W - 2 * M)) {
      ensure(c, 14);
      text(c, ln, M);
      c.y -= 14;
    }
  }

  const pages = doc.getPages();
  pages.forEach((pg, i) => {
    const f = `${BUSINESS.name}  ·  ${BUSINESS.address}  ·  ${BUSINESS.phone}`;
    pg.drawText(safe(f), { x: M, y: 28, size: 7.5, font: c.font, color: MUTED });
    const n = `Page ${i + 1} of ${pages.length}`;
    pg.drawText(n, { x: W - M - c.font.widthOfTextAtSize(n, 7.5), y: 28, size: 7.5, font: c.font, color: MUTED });
  });

  return await doc.save();
}
