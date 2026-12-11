import { ConvexError, v, type Infer } from "convex/values";
import { mutation, query, type QueryCtx } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";

import { invoiceDraft, quotationDraft } from "../schema";
import { nextReference } from "../quotes";
import {
  CLIENT_ADDITIONS,
  CLIENT_DEDUCTIONS,
  CREW_ADDITIONS,
  CREW_DEDUCTIONS,
  INVOICE_LIMITS,
  clientTotals,
  crewTotals,
  type InvoiceDraft,
} from "../../lib/invoice";
import { money } from "../../lib/quote";
import { PAYMENT_METHODS } from "../../lib/crm/payments";
import { num, requireStaff, requireStaffMutation, text } from "./session";
import { syncCrewPaid } from "./payoutSync";

/**
 * Operations invoices for scheduled jobs. The job is the quotation (deposit
 * paid + scheduled); its invoice is created on the first save. Operations and
 * admin only.
 */

const invoiceStatus = v.union(v.literal("draft"), v.literal("final"));

const paidInfo = v.union(v.object({ at: v.number(), amount: v.number(), method: v.string(), by: v.string() }), v.null());

async function paidOf(ctx: QueryCtx, inv: Doc<"jobInvoices">) {
  if (inv.paidAt === undefined) return null;
  const by = inv.paidBy ? ((await ctx.db.get("staff", inv.paidBy))?.name ?? "Former staff") : "";
  return { at: inv.paidAt, amount: inv.paidAmount ?? 0, method: inv.paidMethod ?? "", by };
}

const row = v.object({
  quoteId: v.id("quotations"),
  quoteNumber: v.number(),
  customerName: v.string(),
  movingFrom: v.string(),
  movingTo: v.string(),
  date: v.string(),
  arrivalWindow: v.string(),
  crew: v.array(v.string()),
  invoice: v.union(v.object({ number: v.number(), status: invoiceStatus, clientTotal: v.number(), crewTotal: v.number(), updatedAt: v.number(), sentAt: v.union(v.number(), v.null()), paidAt: v.union(v.number(), v.null()) }), v.null()),
});

/** Every scheduled job with its invoice (if started), soonest job first. */
export const list = query({
  args: { token: v.string() },
  returns: v.object({ rows: v.array(row), capped: v.boolean() }),
  handler: async (ctx, args) => {
    await requireStaff(ctx, args.token, ["operations"]);
    const CAP = 1000;
    const docs = await ctx.db
      .query("quotations")
      .withIndex("by_status_and_depositPaidAt", (q) => q.eq("status", "ready").gt("depositPaidAt", 0))
      .take(CAP);
    const rows = [];
    for (const d of docs) {
      if (!d.schedule) continue;
      const inv = await ctx.db
        .query("jobInvoices")
        .withIndex("by_quoteId", (q) => q.eq("quoteId", d._id))
        .unique();
      rows.push({
        quoteId: d._id,
        quoteNumber: d.number,
        customerName: d.draft.move.customerName,
        movingFrom: d.draft.move.movingFrom,
        movingTo: d.draft.move.movingTo,
        date: d.schedule.date,
        arrivalWindow: d.schedule.arrivalWindow,
        crew: d.schedule.crew,
        invoice: inv ? { number: inv.number, status: inv.status, clientTotal: inv.clientTotal, crewTotal: inv.crewTotal, updatedAt: inv.updatedAt, sentAt: inv.sentAt ?? null, paidAt: inv.paidAt ?? null } : null,
      });
    }
    rows.sort((a, b) => a.date.localeCompare(b.date));
    return { rows, capped: docs.length === CAP };
  },
});

/** One job for the invoice wizard: the quote, schedule, booking and the invoice if started. */
export const get = query({
  args: { token: v.string(), quoteId: v.string() },
  returns: v.union(
    v.object({
      quoteId: v.id("quotations"),
      quoteNumber: v.number(),
      leadReference: v.union(v.number(), v.null()),
      quote: quotationDraft,
      schedule: v.object({ date: v.string(), arrivalWindow: v.string(), crew: v.array(v.string()), trucks: v.array(v.string()), notes: v.string() }),
      depositPaid: v.number(),
      invoice: v.union(v.object({ number: v.number(), status: invoiceStatus, draft: invoiceDraft, updatedAt: v.number(), sentAt: v.union(v.number(), v.null()), sentTo: v.union(v.string(), v.null()), paid: paidInfo }), v.null()),
    }),
    v.null(),
  ),
  handler: async (ctx, args) => {
    await requireStaff(ctx, args.token, ["operations"]);
    const id = ctx.db.normalizeId("quotations", args.quoteId);
    const q = id === null ? null : await ctx.db.get("quotations", id);
    if (q === null || q.depositPaidAt === undefined || !q.schedule) return null;
    const lead = await ctx.db.get("quoteRequests", q.leadId);
    const inv = await ctx.db
      .query("jobInvoices")
      .withIndex("by_quoteId", (x) => x.eq("quoteId", q._id))
      .unique();
    const s = q.schedule;
    return {
      quoteId: q._id,
      quoteNumber: q.number,
      leadReference: lead?.reference ?? null,
      quote: q.draft,
      schedule: { date: s.date, arrivalWindow: s.arrivalWindow, crew: s.crew, trucks: s.trucks, notes: s.notes },
      depositPaid: q.depositPaidAmount ?? 0,
      invoice: inv ? { number: inv.number, status: inv.status, draft: inv.draft, updatedAt: inv.updatedAt, sentAt: inv.sentAt ?? null, sentTo: inv.sentTo ?? null, paid: await paidOf(ctx, inv) } : null,
    };
  },
});

const price = (n: number) => money(num(n, 0, 1_000_000));
const hours = (n: number, max = 48) => Math.round(num(n, 0, max) * 100) / 100;

function adjustments(list: Infer<typeof invoiceDraft>["client"]["additions"], kinds: readonly string[], what: string, withPerson = false) {
  if (list.length > INVOICE_LIMITS.adjustments) throw new ConvexError(`Too many ${what}.`);
  return list
    .map((a) => {
      const person = withPerson ? text(a.person ?? "", 120) : "";
      return { kind: kinds.includes(a.kind) ? a.kind : "Other", note: text(a.note, 300), amount: price(a.amount), ...(person ? { person } : {}) };
    })
    .filter((a) => a.amount > 0 || a.note);
}

function labour(list: Infer<typeof invoiceDraft>["client"]["labour"]) {
  if (list.length > INVOICE_LIMITS.labour) throw new ConvexError("Too many labour lines.");
  return list.map((l) => ({ name: text(l.name, 120), rate: price(l.rate), hours: hours(l.hours), useTimesheet: l.useTimesheet }));
}

/** Trim, clamp and drop empty rows; never trust totals from the browser. */
function clean(d: Infer<typeof invoiceDraft>): InvoiceDraft {
  if (d.client.items.length > INVOICE_LIMITS.items) throw new ConvexError("Too many charge lines.");
  const t = d.timesheet;
  return {
    timesheet: {
      startTime: /^\d{2}:\d{2}$/.test(t.startTime) ? t.startTime : "07:00",
      jobHours: hours(t.jobHours),
      breakMinutes: Math.round(num(t.breakMinutes, 0, 600)),
      callOutHours: hours(t.callOutHours, 24),
      minHours: hours(t.minHours, 24),
    },
    client: {
      labour: labour(d.client.labour),
      items: d.client.items.map((i) => ({ label: text(i.label, 200), amount: price(i.amount) })).filter((i) => i.label || i.amount > 0),
      additions: adjustments(d.client.additions, CLIENT_ADDITIONS, "extra charges"),
      deductions: adjustments(d.client.deductions, CLIENT_DEDUCTIONS, "deductions"),
      platformFeePercent: money(num(d.client.platformFeePercent, 0, 100)),
      depositPaid: price(d.client.depositPaid),
      notes: text(d.client.notes, 4000),
    },
    crew: {
      labour: labour(d.crew.labour),
      additions: adjustments(d.crew.additions, CREW_ADDITIONS, "crew additions", true),
      deductions: adjustments(d.crew.deductions, CREW_DEDUCTIONS, "crew deductions", true),
      notes: text(d.crew.notes, 4000),
    },
  };
}

/** Create (first save) or update the invoice for a job. The wizard autosaves through this. */
export const save = mutation({
  args: { token: v.string(), quoteId: v.id("quotations"), status: invoiceStatus, draft: invoiceDraft },
  returns: v.object({ number: v.number() }),
  handler: async (ctx, args) => {
    const me = await requireStaffMutation(ctx, args.token, ["operations"]);
    const q = await ctx.db.get("quotations", args.quoteId);
    if (q === null || q.depositPaidAt === undefined || !q.schedule) throw new ConvexError("This job isn't scheduled any more.");
    const draft = clean(args.draft);
    const totals = { clientTotal: clientTotals(draft).total, crewTotal: crewTotals(draft).total };
    const now = Date.now();
    const existing = await ctx.db
      .query("jobInvoices")
      .withIndex("by_quoteId", (x) => x.eq("quoteId", q._id))
      .unique();
    if (existing) {
      await ctx.db.patch("jobInvoices", existing._id, { draft, ...totals, status: args.status, updatedBy: me._id, updatedAt: now });
      await syncCrewPaid(ctx, existing._id);
      return { number: existing.number };
    }
    const number = await nextReference(ctx, "jobInvoiceNumber", 10001);
    await ctx.db.insert("jobInvoices", { quoteId: q._id, number, status: args.status, draft, ...totals, createdBy: me._id, updatedBy: me._id, updatedAt: now });
    return { number };
  },
});


/** Customer paid the invoice: record it, make the invoice final and the job (lead) completed. */
export const markPaid = mutation({
  args: { token: v.string(), quoteId: v.id("quotations"), amount: v.number(), method: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireStaffMutation(ctx, args.token, ["operations", "accounts"]);
    const inv = await ctx.db
      .query("jobInvoices")
      .withIndex("by_quoteId", (x) => x.eq("quoteId", args.quoteId))
      .unique();
    if (inv === null) throw new ConvexError("Save the invoice before marking it paid.");
    if (inv.paidAt !== undefined) return null; // already paid (double click)
    if (!(PAYMENT_METHODS as readonly string[]).includes(args.method)) throw new ConvexError("Pick how the invoice was paid.");
    const amount = money(num(args.amount, 0, 1_000_000));
    if (amount <= 0) throw new ConvexError("Enter the amount received.");
    const now = Date.now();
    await ctx.db.patch("jobInvoices", inv._id, { paidAt: now, paidAmount: amount, paidMethod: args.method, paidBy: me._id, status: "final" });
    const q = await ctx.db.get("quotations", args.quoteId);
    if (q) await ctx.db.patch("quoteRequests", q.leadId, { crmStatus: "completed", statusChangedAt: now });
    return null;
  },
});

/** Undo a mistaken "paid": the job goes back to scheduled. */
export const markUnpaid = mutation({
  args: { token: v.string(), quoteId: v.id("quotations") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireStaffMutation(ctx, args.token, ["operations", "accounts"]);
    const inv = await ctx.db
      .query("jobInvoices")
      .withIndex("by_quoteId", (x) => x.eq("quoteId", args.quoteId))
      .unique();
    if (inv === null || inv.paidAt === undefined) return null;
    await ctx.db.patch("jobInvoices", inv._id, { paidAt: undefined, paidAmount: undefined, paidMethod: undefined, paidBy: undefined });
    const q = await ctx.db.get("quotations", args.quoteId);
    if (q) {
      const lead = await ctx.db.get("quoteRequests", q.leadId);
      if (lead?.crmStatus === "completed") await ctx.db.patch("quoteRequests", q.leadId, { crmStatus: q.schedule ? "scheduled" : "booked", statusChangedAt: Date.now() });
    }
    return null;
  },
});
