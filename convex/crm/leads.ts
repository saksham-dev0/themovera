import { melbourneToday } from "../../lib/melbourne";
import { ConvexError, v } from "convex/values";
import { paginationOptsValidator, paginationResultValidator } from "convex/server";
import { mutation, query, type QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { leadStatus, stepTwoDetails } from "../schema";
import { nextReference } from "../quotes";
import { normalizeAuPhone, PHONE_ERROR } from "../../lib/phone";
import { MANUAL_LEAD_SOURCES, MOVE_DETAIL_SELECTS } from "../../lib/leadForm";
import { requireStaff, requireStaffMutation, text } from "./session";

/**
 * Website leads for the sales desk. Every quote form on the site writes a
 * `quoteRequests` row; that row is the lead. Sales and admin only.
 */

const leadRow = v.object({
  _id: v.id("quoteRequests"),
  _creationTime: v.number(),
  reference: v.union(v.number(), v.null()),
  name: v.string(),
  phone: v.string(),
  email: v.string(),
  moveDate: v.string(),
  movingFrom: v.string(),
  movingTo: v.union(v.string(), v.null()),
  source: v.union(v.string(), v.null()),
  status: leadStatus,
  hasDetails: v.boolean(),
  /** Staff member who keyed the lead in (from their login session); null = website. */
  createdBy: v.union(v.object({ id: v.id("staff"), name: v.string() }), v.null()),
});

const leadDetail = leadRow.extend({
  details: v.union(stepTwoDetails, v.null()),
  detailsAt: v.union(v.number(), v.null()),
});

/** Staff names for the leads on a page, one read per distinct creator. */
async function creatorNames(ctx: QueryCtx, docs: Doc<"quoteRequests">[]) {
  const names = new Map<Id<"staff">, string>();
  for (const d of docs) {
    if (!d.createdById || names.has(d.createdById)) continue;
    const s = await ctx.db.get("staff", d.createdById);
    // A removed staff member still gets the credit, under a placeholder name.
    names.set(d.createdById, s?.name ?? "Former staff");
  }
  return names;
}

/** Public shape of a lead: no IP, user agent or form tokens leave the server. */
function toRow(d: Doc<"quoteRequests">, names: Map<Id<"staff">, string>) {
  return {
    _id: d._id,
    _creationTime: d._creationTime,
    reference: d.reference ?? null,
    name: d.name,
    phone: d.phone,
    email: d.email,
    moveDate: d.moveDate,
    movingFrom: d.movingFrom,
    movingTo: d.movingTo ?? null,
    source: d.source ?? null,
    // Website leads arrive without a CRM status; they are new until someone acts.
    status: d.crmStatus ?? ("new" as const),
    hasDetails: d.stepTwo !== undefined,
    createdBy: d.createdById ? { id: d.createdById, name: names.get(d.createdById) ?? "Former staff" } : null,
  };
}

/** All website leads, newest first. */
export const list = query({
  args: { token: v.string(), paginationOpts: paginationOptsValidator },
  returns: paginationResultValidator(leadRow),
  handler: async (ctx, args) => {
    await requireStaff(ctx, args.token, ["sales"]);
    const result = await ctx.db.query("quoteRequests").order("desc").paginate(args.paginationOpts);
    const names = await creatorNames(ctx, result.page);
    return { ...result, page: result.page.map((d) => toRow(d, names)) };
  },
});

/** One lead with the optional step-two move details. */
export const get = query({
  // A plain string: the id comes from the URL, so a bad one must not throw.
  args: { token: v.string(), leadId: v.string() },
  returns: v.union(leadDetail, v.null()),
  handler: async (ctx, args) => {
    await requireStaff(ctx, args.token, ["sales"]);
    const id = ctx.db.normalizeId("quoteRequests", args.leadId);
    const d = id === null ? null : await ctx.db.get("quoteRequests", id);
    if (d === null) return null;
    return {
      ...toRow(d, await creatorNames(ctx, [d])),
      details: d.stepTwo ?? null,
      detailsAt: d.stepTwoCompletedAt ?? null,
    };
  },
});

const COUNT_CAP = 1000;

/**
 * Leads received since two client-supplied instants (start of today / of the
 * week). Bounded: counts stop at COUNT_CAP, which the UI shows as "1000+".
 */
export const counts = query({
  args: { token: v.string(), todayStart: v.number(), weekStart: v.number() },
  returns: v.object({ today: v.number(), week: v.number(), cap: v.number() }),
  handler: async (ctx, args) => {
    await requireStaff(ctx, args.token, ["sales"]);
    const from = Math.min(args.todayStart, args.weekStart);
    const recent = await ctx.db
      .query("quoteRequests")
      .withIndex("by_creation_time", (q) => q.gte("_creationTime", from))
      .take(COUNT_CAP);
    return {
      today: recent.filter((d) => d._creationTime >= args.todayStart).length,
      week: recent.filter((d) => d._creationTime >= args.weekStart).length,
      cap: COUNT_CAP,
    };
  },
});

const EMPTY_DETAILS: Doc<"quoteRequests">["stepTwo"] & object = {
  propertyType: "",
  bedrooms: "",
  pickupAccess: "",
  dropoffAccess: "",
  preferredTime: "",
  packingHelp: "",
  specialItems: "",
  notes: "",
};

/**
 * A lead keyed in by sales (phone call, walk-in…). Same fields as the
 * website's two-step form; it gets the next sales reference like a web lead.
 * No customer or sales emails are sent for manual leads.
 */
export const create = mutation({
  args: {
    token: v.string(),
    name: v.string(),
    phone: v.string(),
    email: v.string(),
    moveDate: v.string(),
    movingFrom: v.string(),
    movingTo: v.string(),
    source: v.string(),
    details: stepTwoDetails,
  },
  returns: v.id("quoteRequests"),
  handler: async (ctx, args) => {
    const me = await requireStaffMutation(ctx, args.token, ["sales"]);

    const name = text(args.name, 120);
    const email = text(args.email, 200).toLowerCase();
    const movingFrom = text(args.movingFrom, 300);
    const movingTo = text(args.movingTo, 300);
    const phone = normalizeAuPhone(args.phone);
    if (!name) throw new ConvexError("Enter the customer's name.");
    if (!phone) throw new ConvexError(PHONE_ERROR);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ConvexError("Enter a valid email address.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(args.moveDate)) throw new ConvexError("Pick a move date.");
    if (args.moveDate < melbourneToday()) throw new ConvexError("The move date can't be in the past.");
    if (!movingFrom || !movingTo) throw new ConvexError("Enter both the pickup and drop-off locations.");
    if (!(MANUAL_LEAD_SOURCES as readonly string[]).includes(args.source)) throw new ConvexError("Pick how the lead reached us.");

    // Selects must hold one of the website's options (or be left blank).
    const details = { ...EMPTY_DETAILS };
    for (const field of MOVE_DETAIL_SELECTS) {
      const value = args.details[field.name];
      if (value && !(field.options as readonly string[]).includes(value)) throw new ConvexError(`Invalid ${field.label.toLowerCase()}.`);
      details[field.name] = value;
    }
    details.specialItems = text(args.details.specialItems, 500);
    details.notes = text(args.details.notes, 2000);
    const hasDetails = Object.values(details).some(Boolean);

    const reference = await nextReference(ctx, "salesReference", 1001);
    return await ctx.db.insert("quoteRequests", {
      name,
      phone,
      email,
      moveDate: args.moveDate,
      movingFrom,
      movingTo,
      source: args.source,
      reference,
      createdById: me._id,
      ...(hasDetails ? { stepTwo: details, stepTwoCompletedAt: Date.now() } : {}),
    });
  },
});
