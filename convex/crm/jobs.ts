import { ConvexError, v } from "convex/values";
import { mutation, query } from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import { ARRIVAL_WINDOWS, labourBreakdown } from "../../lib/quote";
import { melbourneToday } from "../../lib/melbourne";
import { requireStaff, requireStaffMutation, text } from "./session";

/**
 * Operations jobs: every quote whose deposit has been paid is a booked job.
 * Returned as a run-sheet view (no line-item pricing, just the balance to
 * collect on the day). Operations and admin only.
 */

const MAX_JOBS = 1000;

const job = v.object({
  _id: v.id("quotations"),
  quoteNumber: v.number(),
  leadReference: v.union(v.number(), v.null()),
  customerName: v.string(),
  phone: v.string(),
  email: v.string(),
  moveDate: v.string(),
  arrivalWindow: v.string(),
  movingFrom: v.string(),
  movingTo: v.string(),
  extraStops: v.array(v.string()),
  property: v.string(),
  pickupAccess: v.string(),
  dropoffAccess: v.string(),
  crew: v.number(),
  driverIncluded: v.boolean(),
  trucks: v.number(),
  truckSize: v.string(),
  estHours: v.number(),
  billableHours: v.number(),
  hourly: v.boolean(),
  packing: v.union(v.object({ hours: v.number() }), v.null()),
  inventory: v.array(v.object({ room: v.string(), items: v.array(v.string()) })),
  specialItems: v.array(v.string()),
  otherItems: v.array(v.string()),
  storage: v.union(v.object({ size: v.string(), weeks: v.number() }), v.null()),
  customerNotes: v.string(),
  quoteNotes: v.string(),
  total: v.number(),
  depositPaid: v.number(),
  balance: v.number(),
  bookedAt: v.number(),
  quotedBy: v.string(),
  schedule: v.union(
    v.object({ date: v.string(), arrivalWindow: v.string(), crew: v.array(v.string()), trucks: v.array(v.string()), notes: v.string(), by: v.string(), at: v.number() }),
    v.null(),
  ),
  /** Invoice paid: the job is completed. */
  completedAt: v.union(v.number(), v.null()),
});

export const list = query({
  args: { token: v.string() },
  returns: v.object({ jobs: v.array(job), capped: v.boolean() }),
  handler: async (ctx, args) => {
    await requireStaff(ctx, args.token, ["operations"]);
    const docs = await ctx.db
      .query("quotations")
      .withIndex("by_status_and_depositPaidAt", (q) => q.eq("status", "ready").gt("depositPaidAt", 0))
      .order("desc")
      .take(MAX_JOBS);

    const names = new Map<Id<"staff">, string>();
    const jobs = [];
    for (const d of docs) {
      const m = d.draft.move;
      const l = d.draft.labour;
      for (const sid of [d.createdBy, d.schedule?.scheduledBy]) {
        if (sid && !names.has(sid)) names.set(sid, (await ctx.db.get("staff", sid))?.name ?? "Former staff");
      }
      const lead = await ctx.db.get("quoteRequests", d.leadId);
      const rooms = new Map<string, string[]>();
      for (const it of d.draft.inventory) if (it.qty > 0) rooms.set(it.room, [...(rooms.get(it.room) ?? []), `${it.qty} × ${it.item}`]);
      const paid = d.depositPaidAmount ?? 0;
      const invoice = await ctx.db
        .query("jobInvoices")
        .withIndex("by_quoteId", (x) => x.eq("quoteId", d._id))
        .unique();
      jobs.push({
        _id: d._id,
        quoteNumber: d.number,
        leadReference: lead?.reference ?? null,
        customerName: m.customerName,
        phone: m.phone,
        email: m.email,
        moveDate: m.moveDate,
        arrivalWindow: m.arrivalWindow,
        movingFrom: m.movingFrom,
        movingTo: m.movingTo,
        extraStops: d.draft.extraStops.map((s) => s.suburb).filter(Boolean),
        property: [m.propertyType, m.bedrooms].filter(Boolean).join(", "),
        pickupAccess: m.pickupAccess,
        dropoffAccess: m.dropoffAccess,
        crew: l.crew,
        driverIncluded: l.driverIncluded,
        trucks: l.trucks,
        truckSize: l.truckSize,
        estHours: l.hours,
        billableHours: labourBreakdown(l).billableHours,
        hourly: l.pricing === "hourly",
        packing: l.packing ? { hours: l.packingHours } : null,
        inventory: [...rooms].map(([room, items]) => ({ room, items })),
        specialItems: d.draft.specialItems.filter((s) => s.qty > 0).map((s) => `${s.qty} × ${s.item}`),
        otherItems: d.draft.otherItems.map((s) => `${s.qty} × ${s.item}`),
        storage: d.draft.storage.required ? { size: d.draft.storage.size, weeks: d.draft.storage.weeks } : null,
        customerNotes: m.notes,
        quoteNotes: d.draft.final.notes,
        total: d.total,
        depositPaid: paid,
        balance: Math.max(0, Math.round((d.total - paid) * 100) / 100),
        bookedAt: d.depositPaidAt ?? d.updatedAt,
        quotedBy: names.get(d.createdBy) ?? "Former staff",
        schedule: d.schedule
          ? {
              date: d.schedule.date,
              arrivalWindow: d.schedule.arrivalWindow,
              crew: d.schedule.crew,
              trucks: d.schedule.trucks,
              notes: d.schedule.notes,
              by: names.get(d.schedule.scheduledBy) ?? "Former staff",
              at: d.schedule.scheduledAt,
            }
          : null,
        completedAt: invoice?.paidAt ?? null,
      });
    }
    return { jobs, capped: docs.length === MAX_JOBS };
  },
});

const names = (list: string[], max: number, what: string) => {
  const out: string[] = [];
  for (const raw of list) {
    const n = text(raw, 60);
    if (n && !out.some((o) => o.toLowerCase() === n.toLowerCase())) out.push(n);
  }
  if (out.length > max) throw new ConvexError(`At most ${max} ${what}.`);
  return out;
};

/** Assign (or change) the date, arrival window, crew and trucks for a booked job. */
export const schedule = mutation({
  args: {
    token: v.string(),
    quoteId: v.id("quotations"),
    date: v.string(),
    arrivalWindow: v.string(),
    crew: v.array(v.string()),
    trucks: v.array(v.string()),
    notes: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireStaffMutation(ctx, args.token, ["operations"]);
    const q = await ctx.db.get("quotations", args.quoteId);
    if (q === null || q.depositPaidAt === undefined) throw new ConvexError("This job isn't booked any more.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(args.date) || Number.isNaN(Date.parse(`${args.date}T00:00:00Z`))) throw new ConvexError("Pick a date.");
    // A past date is refused, unless it's the date the job already has (editing crew on an old job).
    if (args.date < melbourneToday() && args.date !== q.schedule?.date) throw new ConvexError("Pick today or a later date.");
    if (args.arrivalWindow && !(ARRIVAL_WINDOWS as readonly string[]).includes(args.arrivalWindow)) throw new ConvexError("Pick an arrival window from the list.");
    const crew = names(args.crew, 30, "crew members");
    const trucks = names(args.trucks, 10, "trucks");
    if (crew.length === 0) throw new ConvexError("Add at least one crew member.");
    if (trucks.length === 0) throw new ConvexError("Add at least one truck.");
    await ctx.db.patch("quotations", q._id, {
      schedule: { date: args.date, arrivalWindow: args.arrivalWindow, crew, trucks, notes: text(args.notes, 2000), scheduledBy: me._id, scheduledAt: Date.now() },
    });
    const lead = await ctx.db.get("quoteRequests", q.leadId);
    if (lead && lead.crmStatus !== "scheduled") await ctx.db.patch("quoteRequests", q.leadId, { crmStatus: "scheduled", statusChangedAt: Date.now() });
    return null;
  },
});

/** Take a job off the schedule; the lead goes back to "booked". */
export const unschedule = mutation({
  args: { token: v.string(), quoteId: v.id("quotations") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireStaffMutation(ctx, args.token, ["operations"]);
    const q = await ctx.db.get("quotations", args.quoteId);
    if (q === null || q.schedule === undefined) return null;
    const invoice = await ctx.db
      .query("jobInvoices")
      .withIndex("by_quoteId", (x) => x.eq("quoteId", q._id))
      .unique();
    if (invoice?.paidAt !== undefined) throw new ConvexError("This job is completed (invoice paid). Undo the invoice payment first.");
    await ctx.db.patch("quotations", q._id, { schedule: undefined });
    const lead = await ctx.db.get("quoteRequests", q.leadId);
    if (lead && lead.crmStatus === "scheduled") await ctx.db.patch("quoteRequests", q.leadId, { crmStatus: "booked", statusChangedAt: Date.now() });
    return null;
  },
});
