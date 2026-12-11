import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { audCents, labourBreakdown, money, quoteTotals, storageTotal, type QuoteDraft } from "../../lib/quote";

/**
 * The customer-facing quote as a PDF (A4). Built with pdf-lib's standard
 * Helvetica, which only encodes WinAnsi: every string goes through `safe()`.
 */

export const BUSINESS = {
  name: "Movera",
  tagline: "Melbourne Removalists",
  address: "Suite 1208/530 Little Collins Street, Melbourne VIC 3000",
  phone: "03 7074 1820",
  email: "sales@themovera.com.au",
  web: "themovera.com.au",
};

export const W = 595.28;
export const H = 841.89;
export const M = 48; // page margin
export const NAVY = rgb(0.106, 0.165, 0.22);
export const INK = rgb(0.133, 0.188, 0.239);
export const MUTED = rgb(0.42, 0.47, 0.52);
export const LINE = rgb(0.88, 0.87, 0.83);
export const TINT = rgb(0.957, 0.965, 0.973);

// WinAnsi characters above Latin-1 that Helvetica can draw.
const WIN_ANSI_EXTRA = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ");
const REPLACE: Record<string, string> = { "−": "-", "→": "->", "✓": "", "\t": " " };

/** Make text drawable by the standard font: map a few symbols, drop the rest. */
export function safe(input: unknown): string {
  let out = "";
  for (const ch of String(input ?? "")) {
    if (ch in REPLACE) out += REPLACE[ch];
    else if (ch === "\n" || ch === "\r") out += " ";
    else {
      const c = ch.codePointAt(0) ?? 0;
      if ((c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff) || WIN_ANSI_EXTRA.has(ch)) out += ch;
    }
  }
  return out;
}

const hrs = (n: number) => `${Math.round(n * 100) / 100} ${n === 1 ? "hr" : "hrs"}`;

export type Ctx = { doc: PDFDocument; page: PDFPage; y: number; font: PDFFont; bold: PDFFont };

export function newPage(c: Ctx) {
  c.page = c.doc.addPage([W, H]);
  c.y = H - M;
}
export function ensure(c: Ctx, need: number) {
  if (c.y - need < M + 30) newPage(c);
}

/** Split text into lines no wider than `width`. */
export function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const para of text.split(/\n/)) {
    let line = "";
    for (const word of safe(para).split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= width) line = next;
      else {
        if (line) lines.push(line);
        // A single word wider than the line: hard-cut it.
        let w = word;
        while (font.widthOfTextAtSize(w, size) > width && w.length > 1) {
          let cut = w.length - 1;
          while (cut > 1 && font.widthOfTextAtSize(w.slice(0, cut), size) > width) cut--;
          lines.push(w.slice(0, cut));
          w = w.slice(cut);
        }
        line = w;
      }
    }
    lines.push(line);
  }
  return lines;
}

export function text(c: Ctx, s: string, x: number, opts: { size?: number; bold?: boolean; color?: ReturnType<typeof rgb>; y?: number } = {}) {
  c.page.drawText(safe(s), { x, y: opts.y ?? c.y, size: opts.size ?? 10, font: opts.bold ? c.bold : c.font, color: opts.color ?? INK });
}
export function right(c: Ctx, s: string, xRight: number, opts: { size?: number; bold?: boolean; color?: ReturnType<typeof rgb> } = {}) {
  const f = opts.bold ? c.bold : c.font;
  const size = opts.size ?? 10;
  text(c, s, xRight - f.widthOfTextAtSize(safe(s), size), opts);
}

export function heading(c: Ctx, title: string) {
  ensure(c, 40);
  c.y -= 22;
  text(c, title.toUpperCase(), M, { size: 8.5, bold: true, color: MUTED });
  c.y -= 7;
  c.page.drawLine({ start: { x: M, y: c.y }, end: { x: W - M, y: c.y }, thickness: 0.6, color: LINE });
  c.y -= 15;
}

/** Label / value pairs in two columns. */
export function facts(c: Ctx, rows: [string, string][]) {
  const colW = (W - 2 * M) / 2;
  const items = rows.filter(([, v]) => v.trim());
  for (let i = 0; i < items.length; i += 2) {
    const pair = items.slice(i, i + 2);
    const wrapped = pair.map(([, v]) => wrap(v, c.font, 10, colW - 16));
    const h = 12 + Math.max(...wrapped.map((w) => w.length)) * 13;
    ensure(c, h);
    pair.forEach(([label], j) => {
      const x = M + j * colW;
      text(c, label, x, { size: 8.5, color: MUTED });
      wrapped[j].forEach((ln, k) => text(c, ln, x, { y: c.y - 12 - k * 13 }));
    });
    c.y -= h + 6;
  }
}

/** A priced line: label + optional detail on the left, amount on the right. */
export function priceRow(c: Ctx, label: string, detail: string, amount: string, opts: { bold?: boolean; size?: number } = {}) {
  const detailLines = detail ? wrap(detail, c.font, 8.5, W - 2 * M - 120) : [];
  const h = 14 + detailLines.length * 11;
  ensure(c, h + 6);
  text(c, label, M, { bold: opts.bold, size: opts.size });
  right(c, amount, W - M, { bold: opts.bold, size: opts.size });
  detailLines.forEach((ln, k) => text(c, ln, M, { y: c.y - 12 - k * 11, size: 8.5, color: MUTED }));
  c.y -= h;
  c.page.drawLine({ start: { x: M, y: c.y + 4 }, end: { x: W - M, y: c.y + 4 }, thickness: 0.4, color: LINE });
  c.y -= 6;
}

export async function buildQuotePdf(q: { number: number; draft: QuoteDraft; issuedAt: number }): Promise<Uint8Array> {
  const d = q.draft;
  const m = d.move;
  const l = d.labour;
  const t = quoteTotals(d);
  const lb = labourBreakdown(l);

  const doc = await PDFDocument.create();
  doc.setTitle(`Quote #${q.number} - ${BUSINESS.name}`);
  doc.setAuthor(BUSINESS.name);
  const c: Ctx = { doc, page: doc.addPage([W, H]), y: H - M, font: await doc.embedFont(StandardFonts.Helvetica), bold: await doc.embedFont(StandardFonts.HelveticaBold) };

  const dateFmt = (ms: number) => new Date(ms).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "Australia/Melbourne" });
  const validUntil = q.issuedAt + Math.max(0, d.final.validDays) * 86_400_000;

  // Header band
  c.page.drawRectangle({ x: 0, y: H - 110, width: W, height: 110, color: NAVY });
  text(c, BUSINESS.name.toUpperCase(), M, { y: H - 52, size: 22, bold: true, color: rgb(1, 1, 1) });
  text(c, BUSINESS.tagline, M, { y: H - 70, size: 10, color: rgb(0.79, 0.82, 0.8) });
  text(c, `${BUSINESS.phone}  ·  ${BUSINESS.email}  ·  ${BUSINESS.web}`, M, { y: H - 86, size: 8.5, color: rgb(0.79, 0.82, 0.8) });
  const qt = `QUOTE #${q.number}`;
  text(c, qt, W - M - c.bold.widthOfTextAtSize(qt, 16), { y: H - 52, size: 16, bold: true, color: rgb(1, 1, 1) });
  const issued = `Issued ${dateFmt(q.issuedAt)}`;
  text(c, issued, W - M - c.font.widthOfTextAtSize(issued, 9), { y: H - 70, size: 9, color: rgb(0.79, 0.82, 0.8) });
  const valid = `Valid until ${dateFmt(validUntil)}`;
  text(c, valid, W - M - c.font.widthOfTextAtSize(valid, 9), { y: H - 84, size: 9, color: rgb(0.79, 0.82, 0.8) });
  c.y = H - 110 - 8;

  heading(c, "Prepared for");
  facts(c, [
    ["Name", m.customerName],
    ["Phone", m.phone],
    ["Email", m.email],
  ]);

  heading(c, "Your move");
  facts(c, [
    ["Moving date", m.moveDate ? new Date(`${m.moveDate}T00:00:00`).toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : ""],
    ["Movers arrive", m.arrivalWindow],
    ["Moving from", m.movingFrom],
    ["Moving to", m.movingTo],
    ...d.extraStops.filter((s) => s.suburb.trim()).map((s, i): [string, string] => [`Extra stop ${i + 1}`, s.suburb]),
    ["Property", [m.propertyType, m.bedrooms].filter(Boolean).join(", ")],
    ["Pickup access", m.pickupAccess],
    ["Drop-off access", m.dropoffAccess],
    ["Crew", `${l.crew} ${l.crew === 1 ? "mover" : "movers"}${l.driverIncluded ? " (incl. driver)" : ` + ${l.trucks} driver${l.trucks === 1 ? "" : "s"}`}`],
    ["Truck", `${l.trucks} x ${l.truckSize}`],
  ]);

  // Inventory, grouped by room
  const rooms = new Map<string, string[]>();
  for (const it of d.inventory) if (it.qty > 0) rooms.set(it.room, [...(rooms.get(it.room) ?? []), `${it.qty} x ${it.item}`]);
  const special = d.specialItems.filter((s) => s.qty > 0);
  if (rooms.size || special.length || d.otherItems.length) {
    heading(c, "Inventory");
    facts(c, [
      ...[...rooms].map(([room, items]): [string, string] => [room, items.join(", ")]),
      ...(special.length ? [["Special items", special.map((s) => `${s.qty} x ${s.item}`).join(", ")] as [string, string]] : []),
      ...(d.otherItems.length ? [["Other items", d.otherItems.map((s) => `${s.qty} x ${s.item}`).join(", ")] as [string, string]] : []),
    ]);
  }

  heading(c, "Price");
  // The platform fee is never shown: it is spread over every price (and rate)
  // so the lines still add up to the total the customer pays.
  const k = 1 + Math.min(100, Math.max(0, d.final.platformFeePercent || 0)) / 100;
  const up = (n: number) => money(n * k);
  const rate = (n: number) => audCents(up(n));
  const lines: { label: string; detail: string; amount: number }[] = [];
  const add = (label: string, detail: string, amount: number) => {
    if (amount > 0) lines.push({ label, detail, amount: up(amount) });
  };
  add("Base price", "", t.base);
  if (l.pricing === "hourly") {
    lines.push({
      label: "Moving labour",
      detail: `${hrs(l.hours)} job + ${hrs(l.callOutHours)} call-out (depot travel)${lb.minApplied ? `, minimum ${hrs(lb.billableHours)}` : ""} at ${rate(l.hourlyRate)}/hr`,
      amount: up(lb.moving),
    });
  } else lines.push({ label: "Moving labour", detail: "Fixed price", amount: up(lb.moving) });
  if (l.packing) add("Packing service", `${hrs(l.packingHours)} at ${rate(l.packingRate)}/hr`, lb.packing);
  add("Stairs fee", "", lb.stairs);
  add("Heavy item fee", "", lb.heavy);
  d.extraStops.forEach((st, i) => add(`Extra stop: ${st.suburb || `Stop ${i + 1}`}`, "", st.price));
  for (const x of special) add(`${x.item} x ${x.qty}`, `${rate(x.price)} each`, x.qty * x.price);
  for (const x of d.otherItems) add(`${x.item} x ${x.qty}`, `${rate(x.price)} each`, x.qty * x.price);
  if (d.storage.required) {
    const st = d.storage;
    add("Storage", [st.size, `${st.weeks} week${st.weeks === 1 ? "" : "s"} at ${rate(st.weeklyRate)}/week`, st.handlingFee > 0 ? `handling ${rate(st.handlingFee)}` : ""].filter(Boolean).join(", "), storageTotal(st));
  }
  const discount = up(t.discount);
  // Rounding: put any leftover cents on the largest line so everything sums exactly.
  const drift = money(t.total + discount) - lines.reduce((a, x) => a + x.amount, 0);
  if (lines.length && Math.abs(drift) >= 0.005) {
    const big = lines.reduce((a, x) => (x.amount > a.amount ? x : a), lines[0]);
    big.amount = Math.round((big.amount + drift) * 100) / 100;
  }
  for (const x of lines) priceRow(c, x.label, x.detail, audCents(x.amount));
  const subtotal = Math.round(lines.reduce((a, x) => a + x.amount, 0) * 100) / 100;

  // Totals box
  const rows: [string, string, boolean][] = [["Subtotal", audCents(subtotal), false]];
  if (discount > 0) rows.push(["Discount", `-${audCents(discount)}`, false]);
  rows.push(["Total", audCents(t.total), true]);
  const boxH = rows.length * 18 + 62;
  ensure(c, boxH + 10);
  c.y -= 6;
  const boxX = W - M - 250;
  c.page.drawRectangle({ x: boxX, y: c.y - boxH, width: 250, height: boxH, color: TINT });
  let yy = c.y - 18;
  for (const [label, val, strong] of rows) {
    text(c, label, boxX + 14, { y: yy, bold: strong, size: strong ? 12 : 10 });
    const f = strong ? c.bold : c.font;
    const size = strong ? 12 : 10;
    text(c, val, W - M - 14 - f.widthOfTextAtSize(safe(val), size), { y: yy, bold: strong, size });
    yy -= 18;
  }
  c.page.drawLine({ start: { x: boxX + 14, y: yy + 10 }, end: { x: W - M - 14, y: yy + 10 }, thickness: 0.5, color: LINE });
  yy -= 6;
  for (const [label, val] of [
    ["Deposit due to book", audCents(t.deposit)],
    ["Balance on the day", audCents(t.balance)],
  ]) {
    text(c, label, boxX + 14, { y: yy, size: 9.5, color: MUTED });
    text(c, val, W - M - 14 - c.bold.widthOfTextAtSize(val, 9.5), { y: yy, size: 9.5, bold: true });
    yy -= 15;
  }
  c.y -= boxH + 4;

  if (t.deposit > 0) {
    ensure(c, 30);
    c.y -= 10;
    for (const ln of wrap(`A deposit of ${audCents(t.deposit)} is required before our movers are sent to your pickup address.`, c.font, 9.5, W - 2 * M)) {
      text(c, ln, M, { size: 9.5 });
      c.y -= 13;
    }
  }

  if (d.final.notes.trim()) {
    heading(c, "Notes");
    for (const ln of wrap(d.final.notes, c.font, 10, W - 2 * M)) {
      ensure(c, 14);
      text(c, ln, M);
      c.y -= 14;
    }
  }

  // Footer on every page
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    const f = `${BUSINESS.name}  ·  ${BUSINESS.address}  ·  ${BUSINESS.phone}`;
    p.drawText(safe(f), { x: M, y: 28, size: 7.5, font: c.font, color: MUTED });
    const n = `Page ${i + 1} of ${pages.length}`;
    p.drawText(n, { x: W - M - c.font.widthOfTextAtSize(n, 7.5), y: 28, size: 7.5, font: c.font, color: MUTED });
  });

  return await doc.save();
}

/** Base64 without Buffer/btoa (not guaranteed in the default Convex runtime). */
export function toBase64(bytes: Uint8Array): string {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let out = "";
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    out += A[(n >> 18) & 63] + A[(n >> 12) & 63] + A[(n >> 6) & 63] + A[n & 63];
  }
  const rest = bytes.length - i;
  if (rest === 1) {
    const n = bytes[i] << 16;
    out += A[(n >> 18) & 63] + A[(n >> 12) & 63] + "==";
  } else if (rest === 2) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8);
    out += A[(n >> 18) & 63] + A[(n >> 12) & 63] + A[(n >> 6) & 63] + "=";
  }
  return out;
}
