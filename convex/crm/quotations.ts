import { ConvexError, v, type Infer } from "convex/values";
import { paginationOptsValidator, paginationResultValidator } from "convex/server";
import { mutation, query, type QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { quotationDraft, quotationStatus } from "../schema";
import { nextReference } from "../quotes";
import { ARRIVAL_WINDOWS, DEFAULT_CALL_OUT_HOURS, DEFAULT_MIN_HOURS, DEFAULT_PLATFORM_FEE_PERCENT, LIMITS, money, quoteTotals, type QuoteDraft } from "../../lib/quote";
import { num, requireStaff, requireStaffMutation, text } from "./session";

/**
 * What `save` accepts. Looser than the stored shape in `labour` and `final`, so
 * a tab still holding an older quote shape still saves: missing fields get
 * defaults and retired ones (e.g. GST) are dropped by clean().
 */
const quotationDraftInput = v.object({
  ...quotationDraft.fields,
  labour: v.object({
    ...quotationDraft.fields.labour.fields,
    callOutHours: v.optional(v.number()),
    minHours: v.optional(v.number()),
    packing: v.optional(v.boolean()),
    packingHours: v.optional(v.number()),
    packingRate: v.optional(v.number()),
    stairsFee: v.optional(v.number()),
    heavyItemFee: v.optional(v.number()),
  }),
  final: v.object({
    basePrice: v.number(),
    discount: v.number(),
    platformFeePercent: v.optional(v.number()),
    deposit: v.optional(v.number()),
    validDays: v.number(),
    notes: v.string(),
    gst: v.optional(v.string()), // retired; accepted and ignored
  }),
});

/**
 * Sales quotes built with the CRM quote wizard. Sales and admin only.
 * The stored `total` is always recomputed here from the draft.
 */

const quoteRow = v.object({
  _id: v.id("quotations"),
  _creationTime: v.number(),
  number: v.number(),
  status: quotationStatus,
  total: v.number(),
  updatedAt: v.number(),
  leadId: v.id("quoteRequests"),
  leadReference: v.union(v.number(), v.null()),
  customerName: v.string(),
  movingFrom: v.string(),
  movingTo: v.string(),
  moveDate: v.string(),
  createdBy: v.string(),
  depositPaid: v.boolean(),
  completed: v.boolean(),
});

async function staffNames(ctx: QueryCtx, ids: Id<"staff">[]) {
  const names = new Map<Id<"staff">, string>();
  for (const id of ids) {
    if (names.has(id)) continue;
    names.set(id, (await ctx.db.get("staff", id))?.name ?? "Former staff");
  }
  return names;
}

async function toRows(ctx: QueryCtx, docs: Doc<"quotations">[]) {
  const names = await staffNames(ctx, docs.map((d) => d.createdBy));
  // Paid invoice = completed job. Only booked quotes can have one.
  const completed = new Set<Id<"quotations">>();
  for (const d of docs) {
    if (d.depositPaidAt === undefined) continue;
    const inv = await ctx.db
      .query("jobInvoices")
      .withIndex("by_quoteId", (x) => x.eq("quoteId", d._id))
      .unique();
    if (inv?.paidAt !== undefined) completed.add(d._id);
  }
  const refs = new Map<Id<"quoteRequests">, number | null>();
  for (const d of docs) {
    if (!refs.has(d.leadId)) refs.set(d.leadId, (await ctx.db.get("quoteRequests", d.leadId))?.reference ?? null);
  }
  return docs.map((d) => ({
    _id: d._id,
    _creationTime: d._creationTime,
    number: d.number,
    status: d.status,
    total: d.total,
    updatedAt: d.updatedAt,
    leadId: d.leadId,
    leadReference: refs.get(d.leadId) ?? null,
    customerName: d.draft.move.customerName,
    movingFrom: d.draft.move.movingFrom,
    movingTo: d.draft.move.movingTo,
    moveDate: d.draft.move.moveDate,
    createdBy: names.get(d.createdBy) ?? "Former staff",
    depositPaid: d.depositPaidAt !== undefined,
    completed: completed.has(d._id),
  }));
}

/** Every quote, newest first. */
export const list = query({
  args: { token: v.string(), paginationOpts: paginationOptsValidator },
  returns: paginationResultValidator(quoteRow),
  handler: async (ctx, args) => {
    await requireStaff(ctx, args.token, ["sales"]);
    const result = await ctx.db.query("quotations").order("desc").paginate(args.paginationOpts);
    return { ...result, page: await toRows(ctx, result.page) };
  },
});

/** Quotes for one lead (lead panel). */
export const forLead = query({
  args: { token: v.string(), leadId: v.id("quoteRequests") },
  returns: v.array(quoteRow),
  handler: async (ctx, args) => {
    await requireStaff(ctx, args.token, ["sales"]);
    const docs = await ctx.db
      .query("quotations")
      .withIndex("by_leadId", (q) => q.eq("leadId", args.leadId))
      .order("desc")
      .take(20);
    return await toRows(ctx, docs);
  },
});

/** One quote for the wizard. A plain string id: it comes from the URL. */
export const get = query({
  args: { token: v.string(), quoteId: v.string() },
  returns: v.union(
    v.object({
      _id: v.id("quotations"),
      number: v.number(),
      status: quotationStatus,
      leadId: v.id("quoteRequests"),
      leadReference: v.union(v.number(), v.null()),
      draft: quotationDraft,
      total: v.number(),
      updatedAt: v.number(),
      sentAt: v.union(v.number(), v.null()),
      sentTo: v.union(v.string(), v.null()),
    }),
    v.null(),
  ),
  handler: async (ctx, args) => {
    await requireStaff(ctx, args.token, ["sales"]);
    const id = ctx.db.normalizeId("quotations", args.quoteId);
    const d = id === null ? null : await ctx.db.get("quotations", id);
    if (d === null) return null;
    const lead = await ctx.db.get("quoteRequests", d.leadId);
    return { _id: d._id, number: d.number, status: d.status, leadId: d.leadId, leadReference: lead?.reference ?? null, draft: d.draft, total: d.total, updatedAt: d.updatedAt, sentAt: d.sentAt ?? null, sentTo: d.sentTo ?? null };
  },
});

const MAX_MONEY = 1_000_000;
const price = (n: number) => money(num(n, 0, MAX_MONEY));
const count = (n: number, max: number) => Math.round(num(n, 0, max));

/** Trim, clamp and cap everything the browser sent. */
function clean(d: Infer<typeof quotationDraftInput>): QuoteDraft {
  const m = d.move;
  if (m.moveDate && !/^\d{4}-\d{2}-\d{2}$/.test(m.moveDate)) throw new ConvexError("Pick a valid move date.");
  if (!(ARRIVAL_WINDOWS as readonly string[]).includes(m.arrivalWindow)) throw new ConvexError("Pick an arrival window.");
  if (d.extraStops.length > LIMITS.extraStops) throw new ConvexError(`At most ${LIMITS.extraStops} extra stops.`);
  if (d.inventory.length > LIMITS.inventory) throw new ConvexError("Too many inventory lines.");
  if (d.specialItems.length > LIMITS.specialItems) throw new ConvexError("Too many special items.");
  if (d.otherItems.length > LIMITS.otherItems) throw new ConvexError(`At most ${LIMITS.otherItems} other items.`);
  const t = (s: string, max = 300) => text(s, max);
  return {
    move: {
      customerName: t(m.customerName, 120),
      phone: t(m.phone, 30),
      email: t(m.email, 200),
      moveDate: m.moveDate,
      movingFrom: t(m.movingFrom),
      movingTo: t(m.movingTo),
      arrivalWindow: m.arrivalWindow,
      propertyType: t(m.propertyType, 80),
      bedrooms: t(m.bedrooms, 80),
      pickupAccess: t(m.pickupAccess, 80),
      dropoffAccess: t(m.dropoffAccess, 80),
      preferredTime: t(m.preferredTime, 80),
      packingHelp: t(m.packingHelp, 80),
      notes: t(m.notes, 2000),
    },
    extraStops: d.extraStops.map((s) => ({ suburb: t(s.suburb), price: price(s.price) })).filter((s) => s.suburb || s.price),
    inventory: d.inventory.map((i) => ({ room: t(i.room, 80), item: t(i.item, 120), qty: count(i.qty, 999) })).filter((i) => i.item && i.qty > 0),
    specialItems: d.specialItems.map((i) => ({ item: t(i.item, 120), qty: count(i.qty, 99), price: price(i.price) })).filter((i) => i.item && i.qty > 0),
    otherItems: d.otherItems.map((i) => ({ item: t(i.item, 200), qty: count(i.qty, 999), price: price(i.price) })).filter((i) => i.item && i.qty > 0),
    labour: {
      crew: count(d.labour.crew, 50),
      driverIncluded: d.labour.driverIncluded,
      truckSize: t(d.labour.truckSize, 40),
      trucks: count(d.labour.trucks, 20),
      pricing: d.labour.pricing,
      hourlyRate: price(d.labour.hourlyRate),
      hours: money(num(d.labour.hours, 0, 200)),
      callOutHours: money(num(d.labour.callOutHours ?? DEFAULT_CALL_OUT_HOURS, 0, 24)),
      minHours: money(num(d.labour.minHours ?? DEFAULT_MIN_HOURS, 0, 24)),
      fixedPrice: price(d.labour.fixedPrice),
      packing: d.labour.packing ?? false,
      packingHours: money(num(d.labour.packingHours ?? 0, 0, 200)),
      packingRate: price(d.labour.packingRate ?? 0),
      stairsFee: price(d.labour.stairsFee ?? 0),
      heavyItemFee: price(d.labour.heavyItemFee ?? 0),
    },
    storage: {
      required: d.storage.required,
      size: t(d.storage.size, 120),
      weeks: count(d.storage.weeks, 520),
      weeklyRate: price(d.storage.weeklyRate),
      handlingFee: price(d.storage.handlingFee),
    },
    final: {
      basePrice: price(d.final.basePrice),
      discount: price(d.final.discount),
      platformFeePercent: money(num(d.final.platformFeePercent ?? DEFAULT_PLATFORM_FEE_PERCENT, 0, 100)),
      deposit: price(d.final.deposit ?? 0),
      validDays: count(d.final.validDays, 365),
      notes: t(d.final.notes, 4000),
    },
  };
}

/**
 * Create (no quoteId) or update a quote. The wizard autosaves through this
 * about a second after each change, keeping the quote's current status. The first quote on a lead moves an
 * untouched lead to "quoted".
 */
export const save = mutation({
  args: {
    token: v.string(),
    quoteId: v.optional(v.id("quotations")),
    leadId: v.id("quoteRequests"),
    status: quotationStatus,
    draft: quotationDraftInput,
  },
  returns: v.object({ id: v.id("quotations"), number: v.number() }),
  handler: async (ctx, args) => {
    const me = await requireStaffMutation(ctx, args.token, ["sales"]);
    const lead = await ctx.db.get("quoteRequests", args.leadId);
    if (lead === null) throw new ConvexError("This lead no longer exists.");

    const draft = clean(args.draft);
    if (args.status === "ready" && !draft.move.customerName) throw new ConvexError("The quote needs the customer's name.");
    const total = quoteTotals(draft).total;
    const now = Date.now();

    if (args.quoteId) {
      const existing = await ctx.db.get("quotations", args.quoteId);
      if (existing === null) throw new ConvexError("This quote no longer exists.");
      if (existing.leadId !== args.leadId) throw new ConvexError("Quote belongs to a different lead.");
      await ctx.db.patch("quotations", args.quoteId, { draft, total, status: args.status, updatedBy: me._id, updatedAt: now });
      return { id: args.quoteId, number: existing.number };
    }

    const number = await nextReference(ctx, "quotationNumber", 5001);
    const id = await ctx.db.insert("quotations", {
      leadId: args.leadId,
      number,
      status: args.status,
      draft,
      total,
      createdBy: me._id,
      updatedBy: me._id,
      updatedAt: now,
    });
    const status = lead.crmStatus ?? "new";
    if (status === "new" || status === "contacted") {
      await ctx.db.patch("quoteRequests", args.leadId, { crmStatus: "quoted", statusChangedAt: now });
    }
    return { id, number };
  },
});
