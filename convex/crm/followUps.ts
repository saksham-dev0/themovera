import { ConvexError, v } from "convex/values";
import { paginationOptsValidator, paginationResultValidator } from "convex/server";
import { mutation, query, type QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { quoteTotals } from "../../lib/quote";
import { PAYMENT_METHODS } from "../../lib/crm/payments";
import { num, requireStaff, requireStaffMutation } from "./session";

/**
 * Sales follow-ups: quotes that are saved (ready) or sent, and whose deposit
 * hasn't been paid. Marking the deposit paid takes a quote off the list and
 * books its lead. Sales and admin only.
 */

const followUpRow = v.object({
  _id: v.id("quotations"),
  number: v.number(),
  leadId: v.id("quoteRequests"),
  leadReference: v.union(v.number(), v.null()),
  customerName: v.string(),
  phone: v.string(),
  email: v.string(),
  movingFrom: v.string(),
  movingTo: v.string(),
  moveDate: v.string(),
  total: v.number(),
  deposit: v.number(),
  updatedAt: v.number(),
  sentAt: v.union(v.number(), v.null()),
  sentTo: v.union(v.string(), v.null()),
  createdBy: v.string(),
  paid: v.union(v.object({ at: v.number(), amount: v.number(), method: v.string(), by: v.string() }), v.null()),
  /** Invoice paid: the job is completed. */
  completed: v.boolean(),
});

async function toRows(ctx: QueryCtx, docs: Doc<"quotations">[]) {
  const names = new Map<Id<"staff">, string>();
  const name = async (id: Id<"staff"> | undefined) => {
    if (!id) return "";
    if (!names.has(id)) names.set(id, (await ctx.db.get("staff", id))?.name ?? "Former staff");
    return names.get(id)!;
  };
  const rows = [];
  for (const d of docs) {
    const m = d.draft.move;
    const lead = await ctx.db.get("quoteRequests", d.leadId);
    rows.push({
      _id: d._id,
      number: d.number,
      leadId: d.leadId,
      leadReference: lead?.reference ?? null,
      customerName: m.customerName,
      phone: m.phone,
      email: m.email,
      movingFrom: m.movingFrom,
      movingTo: m.movingTo,
      moveDate: m.moveDate,
      total: d.total,
      deposit: quoteTotals(d.draft).deposit,
      updatedAt: d.updatedAt,
      sentAt: d.sentAt ?? null,
      sentTo: d.sentTo ?? null,
      createdBy: await name(d.createdBy),
      paid:
        d.depositPaidAt !== undefined
          ? { at: d.depositPaidAt, amount: d.depositPaidAmount ?? 0, method: d.depositPaidMethod ?? "", by: await name(d.depositPaidBy) }
          : null,
      completed:
        d.depositPaidAt !== undefined &&
        (
          await ctx.db
            .query("jobInvoices")
            .withIndex("by_quoteId", (x) => x.eq("quoteId", d._id))
            .unique()
        )?.paidAt !== undefined,
    });
  }
  return rows;
}

/** "due": ready/sent quotes with no deposit yet, newest first. "paid": deposits received, latest first. */
export const list = query({
  args: { token: v.string(), view: v.union(v.literal("due"), v.literal("paid")), paginationOpts: paginationOptsValidator },
  returns: paginationResultValidator(followUpRow),
  handler: async (ctx, args) => {
    await requireStaff(ctx, args.token, ["sales"]);
    const result =
      args.view === "due"
        ? await ctx.db
            .query("quotations")
            .withIndex("by_status_and_depositPaidAt", (q) => q.eq("status", "ready").eq("depositPaidAt", undefined))
            .order("desc")
            .paginate(args.paginationOpts)
        : await ctx.db
            .query("quotations")
            .withIndex("by_status_and_depositPaidAt", (q) => q.eq("status", "ready").gt("depositPaidAt", 0))
            .order("desc")
            .paginate(args.paginationOpts);
    return { ...result, page: await toRows(ctx, result.page) };
  },
});

/** Badge counts (capped). */
export const counts = query({
  args: { token: v.string() },
  returns: v.object({ due: v.number(), paid: v.number(), capped: v.boolean() }),
  handler: async (ctx, args) => {
    await requireStaff(ctx, args.token, ["sales"]);
    const CAP = 500;
    const due = await ctx.db
      .query("quotations")
      .withIndex("by_status_and_depositPaidAt", (q) => q.eq("status", "ready").eq("depositPaidAt", undefined))
      .take(CAP);
    const paid = await ctx.db
      .query("quotations")
      .withIndex("by_status_and_depositPaidAt", (q) => q.eq("status", "ready").gt("depositPaidAt", 0))
      .take(CAP);
    return { due: due.length, paid: paid.length, capped: due.length === CAP || paid.length === CAP };
  },
});

/** Record the deposit as received and move the lead to "booked". */
export const markPaid = mutation({
  args: { token: v.string(), quoteId: v.id("quotations"), amount: v.number(), method: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireStaffMutation(ctx, args.token, ["sales"]);
    const q = await ctx.db.get("quotations", args.quoteId);
    if (q === null) throw new ConvexError("This quote no longer exists.");
    if (q.status !== "ready") throw new ConvexError("Save the quote before marking its deposit paid.");
    if (q.depositPaidAt !== undefined) return null; // already paid (double click)
    if (!(PAYMENT_METHODS as readonly string[]).includes(args.method)) throw new ConvexError("Pick how the deposit was paid.");
    const amount = Math.round(num(args.amount, 0, 1_000_000) * 100) / 100;
    if (amount <= 0) throw new ConvexError("Enter the amount received.");
    const now = Date.now();
    await ctx.db.patch("quotations", q._id, { depositPaidAt: now, depositPaidAmount: amount, depositPaidMethod: args.method, depositPaidBy: me._id });
    const lead = await ctx.db.get("quoteRequests", q.leadId);
    if (lead && lead.crmStatus !== "booked") await ctx.db.patch("quoteRequests", q.leadId, { crmStatus: "booked", statusChangedAt: now });
    return null;
  },
});

/** Undo a mistaken "paid": back on the follow-up list, schedule cleared; a booked/scheduled lead goes back to "quoted". */
export const markUnpaid = mutation({
  args: { token: v.string(), quoteId: v.id("quotations") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireStaffMutation(ctx, args.token, ["sales"]);
    const q = await ctx.db.get("quotations", args.quoteId);
    if (q === null || q.depositPaidAt === undefined) return null;
    const invoice = await ctx.db
      .query("jobInvoices")
      .withIndex("by_quoteId", (x) => x.eq("quoteId", q._id))
      .unique();
    if (invoice?.paidAt !== undefined) throw new ConvexError("This job is completed (invoice paid). Undo the invoice payment first.");
    // Off the Jobs list too, so any schedule goes with it.
    await ctx.db.patch("quotations", q._id, { depositPaidAt: undefined, depositPaidAmount: undefined, depositPaidMethod: undefined, depositPaidBy: undefined, schedule: undefined });
    // Only revert the lead if no other quote on it still has a paid deposit.
    const others = await ctx.db
      .query("quotations")
      .withIndex("by_leadId", (x) => x.eq("leadId", q.leadId))
      .take(50);
    const stillPaid = others.some((o) => o._id !== q._id && o.depositPaidAt !== undefined);
    const lead = await ctx.db.get("quoteRequests", q.leadId);
    if (lead && (lead.crmStatus === "booked" || lead.crmStatus === "scheduled") && !stillPaid) await ctx.db.patch("quoteRequests", q.leadId, { crmStatus: "quoted", statusChangedAt: Date.now() });
    return null;
  },
});
