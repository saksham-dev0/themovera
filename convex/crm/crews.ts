import { ConvexError, v } from "convex/values";
import { mutation, query } from "../_generated/server";
import { CREW_ROLES, EMPLOYMENT_TYPES, LICENCE_CLASSES } from "../../lib/crm/crews";
import { num, requireStaff, requireStaffMutation, text } from "./session";

/**
 * The operations roster: own crew members and sub-contractors. Entries are
 * archived (inactive), never deleted, because job schedules reference them
 * by name. Operations and admin only.
 */

const fields = {
  kind: v.union(v.literal("crew"), v.literal("subcontractor")),
  name: v.string(),
  phone: v.string(),
  email: v.string(),
  role: v.string(),
  employment: v.string(),
  licence: v.string(),
  businessName: v.string(),
  abn: v.string(),
  teamSize: v.number(),
  ownTruck: v.boolean(),
  truckDetails: v.string(),
  insuranceExpiry: v.string(),
  hourlyRate: v.number(),
  notes: v.string(),
};

const row = v.object({ _id: v.id("crewMembers"), _creationTime: v.number(), ...fields, active: v.boolean(), updatedAt: v.number() });

export const list = query({
  args: { token: v.string() },
  returns: v.array(row),
  handler: async (ctx, args) => {
    await requireStaff(ctx, args.token, ["operations"]);
    const docs = await ctx.db.query("crewMembers").take(1000);
    return docs
      .map((d) => ({
        _id: d._id,
        _creationTime: d._creationTime,
        kind: d.kind,
        name: d.name,
        phone: d.phone,
        email: d.email,
        role: d.role,
        employment: d.employment,
        licence: d.licence,
        businessName: d.businessName,
        abn: d.abn,
        teamSize: d.teamSize,
        ownTruck: d.ownTruck,
        truckDetails: d.truckDetails,
        insuranceExpiry: d.insuranceExpiry,
        hourlyRate: d.hourlyRate,
        notes: d.notes,
        active: d.active,
        updatedAt: d.updatedAt,
      }))
      .sort((a, b) => Number(b.active) - Number(a.active) || (a.businessName || a.name).localeCompare(b.businessName || b.name));
  },
});

type Input = { [K in keyof typeof fields]: (typeof fields)[K]["type"] };

const oneOf = (value: string, list: readonly string[], what: string) => {
  if (!list.includes(value)) throw new ConvexError(`Pick a ${what} from the list.`);
  return value;
};

/** Validate and normalise one entry; fields for the other kind are blanked. */
function clean(a: Input) {
  const name = text(a.name, 100);
  const businessName = text(a.businessName, 120);
  const phone = text(a.phone, 30);
  const email = text(a.email, 200).toLowerCase();
  if (a.kind === "crew" && !name) throw new ConvexError("Enter the crew member's name.");
  if (a.kind === "subcontractor" && !businessName && !name) throw new ConvexError("Enter the business or contact name.");
  if (!phone) throw new ConvexError("Enter a phone number.");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ConvexError("Enter a valid email address.");
  const abn = a.abn.replace(/\s+/g, "");
  if (a.kind === "subcontractor" && abn && !/^\d{11}$/.test(abn)) throw new ConvexError("An ABN has 11 digits.");
  if (a.insuranceExpiry && !/^\d{4}-\d{2}-\d{2}$/.test(a.insuranceExpiry)) throw new ConvexError("Pick the insurance expiry date.");
  const crew = a.kind === "crew";
  return {
    kind: a.kind,
    name,
    phone,
    email,
    role: crew ? oneOf(a.role, CREW_ROLES, "role") : "",
    employment: crew ? oneOf(a.employment, EMPLOYMENT_TYPES, "employment type") : "",
    licence: oneOf(a.licence || "None", LICENCE_CLASSES, "licence class"),
    businessName: crew ? "" : businessName,
    abn: crew ? "" : abn,
    teamSize: crew ? 1 : Math.round(num(a.teamSize, 1, 100)) || 1,
    ownTruck: crew ? false : a.ownTruck,
    truckDetails: crew || !a.ownTruck ? "" : text(a.truckDetails, 200),
    insuranceExpiry: crew ? "" : a.insuranceExpiry,
    hourlyRate: Math.round(num(a.hourlyRate, 0, 10_000) * 100) / 100,
    notes: text(a.notes, 2000),
  };
}

export const create = mutation({
  args: { token: v.string(), ...fields },
  returns: v.id("crewMembers"),
  handler: async (ctx, { token, ...input }) => {
    const me = await requireStaffMutation(ctx, token, ["operations"]);
    return await ctx.db.insert("crewMembers", { ...clean(input), active: true, createdBy: me._id, updatedAt: Date.now() });
  },
});

export const update = mutation({
  args: { token: v.string(), id: v.id("crewMembers"), ...fields },
  returns: v.null(),
  handler: async (ctx, { token, id, ...input }) => {
    await requireStaffMutation(ctx, token, ["operations"]);
    if ((await ctx.db.get("crewMembers", id)) === null) throw new ConvexError("This entry no longer exists.");
    await ctx.db.patch("crewMembers", id, { ...clean(input), updatedAt: Date.now() });
    return null;
  },
});

/** Archive (hide from scheduling) or restore. */
export const setActive = mutation({
  args: { token: v.string(), id: v.id("crewMembers"), active: v.boolean() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireStaffMutation(ctx, args.token, ["operations"]);
    if ((await ctx.db.get("crewMembers", args.id)) === null) throw new ConvexError("This entry no longer exists.");
    await ctx.db.patch("crewMembers", args.id, { active: args.active, updatedAt: Date.now() });
    return null;
  },
});
