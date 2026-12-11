import { ConvexError, v } from "convex/values";
import { internal } from "../_generated/api";
import { internalMutation, internalQuery, mutation, query } from "../_generated/server";
import { staffRole } from "../schema";
import { requireStaff, requireStaffMutation } from "./session";

const SESSION_MS = 1000 * 60 * 60 * 12; // 12-hour working day
const MAX_FAILED = 5;
const LOCK_MS = 1000 * 60 * 15;

const staffPublic = v.object({
  _id: v.id("staff"),
  name: v.string(),
  email: v.string(),
  role: staffRole,
  active: v.boolean(),
  commissionRate: v.optional(v.number()),
});

/** Current user for the session, or null when signed out/expired. */
export const me = query({
  args: { token: v.string() },
  returns: v.union(staffPublic, v.null()),
  handler: async (ctx, args) => {
    try {
      const s = await requireStaff(ctx, args.token);
      return { _id: s._id, name: s.name, email: s.email, role: s.role, active: s.active };
    } catch {
      return null;
    }
  },
});

export const logout = mutation({
  args: { token: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const session = await ctx.db
      .query("sessions")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .unique();
    if (session) await ctx.db.delete("sessions", session._id);
    return null;
  },
});

/** Staff list for owner/assignee pickers. */
export const listStaff = query({
  args: { token: v.string() },
  returns: v.array(staffPublic),
  handler: async (ctx, args) => {
    await requireStaff(ctx, args.token);
    const rows = await ctx.db.query("staff").take(200);
    return rows.map((s) => ({
      _id: s._id,
      name: s.name,
      email: s.email,
      role: s.role,
      active: s.active,
      ...(s.commissionRate !== undefined ? { commissionRate: s.commissionRate } : {}),
    }));
  },
});

export const updateStaff = mutation({
  args: {
    token: v.string(),
    staffId: v.id("staff"),
    role: staffRole,
    active: v.boolean(),
    commissionRate: v.optional(v.number()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireStaffMutation(ctx, args.token, ["admin"]);
    if (me._id === args.staffId && (!args.active || args.role !== "admin")) {
      throw new ConvexError("You can't remove your own admin access.");
    }
    await ctx.db.patch("staff", args.staffId, {
      role: args.role,
      active: args.active,
      ...(args.commissionRate !== undefined ? { commissionRate: Math.min(100, Math.max(0, args.commissionRate)) } : {}),
    });
    if (!args.active) {
      const sessions = await ctx.db
        .query("sessions")
        .withIndex("by_staffId", (q) => q.eq("staffId", args.staffId))
        .take(100);
      for (const s of sessions) await ctx.db.delete("sessions", s._id);
    }
    return null;
  },
});

/**
 * Permanently remove a staff account. Signs them out everywhere and unassigns
 * the leads they owned. Their past activity stays on each lead's timeline.
 */
export const removeStaff = mutation({
  args: { token: v.string(), staffId: v.id("staff") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireStaffMutation(ctx, args.token, ["admin"]);
    if (me._id === args.staffId) throw new ConvexError("You can't delete your own account.");
    const target = await ctx.db.get("staff", args.staffId);
    if (target === null) return null;
    await ctx.db.delete("staff", args.staffId);
    await ctx.runMutation(internal.crm.auth.cleanupRemovedStaff, { staffId: args.staffId });
    return null;
  },
});

const CLEANUP_BATCH = 200;

/** Deletes sessions and unassigns owned leads in batches, rescheduling until done. */
export const cleanupRemovedStaff = internalMutation({
  args: { staffId: v.id("staff") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const sessions = await ctx.db
      .query("sessions")
      .withIndex("by_staffId", (q) => q.eq("staffId", args.staffId))
      .take(CLEANUP_BATCH);
    for (const s of sessions) await ctx.db.delete("sessions", s._id);

    const leads = await ctx.db
      .query("quoteRequests")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", args.staffId))
      .take(CLEANUP_BATCH);
    for (const l of leads) await ctx.db.patch("quoteRequests", l._id, { ownerId: undefined });

    if (sessions.length === CLEANUP_BATCH || leads.length === CLEANUP_BATCH) {
      await ctx.scheduler.runAfter(0, internal.crm.auth.cleanupRemovedStaff, args);
    }
    return null;
  },
});

// ───────────── internal, used by the Node actions in authNode.ts ─────────────

export const getStaffByEmail = internalQuery({
  args: { email: v.string() },
  returns: v.any(),
  handler: async (ctx, args) =>
    await ctx.db
      .query("staff")
      .withIndex("by_email", (q) => q.eq("email", args.email))
      .unique(),
});

export const checkAdminToken = internalQuery({
  args: { token: v.string() },
  returns: v.id("staff"),
  handler: async (ctx, args) => (await requireStaff(ctx, args.token, ["admin"]))._id,
});

export const recordLogin = internalMutation({
  args: { staffId: v.id("staff"), ok: v.boolean(), token: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const staff = await ctx.db.get("staff", args.staffId);
    if (!staff) return null;
    if (!args.ok) {
      const failed = (staff.failedLogins ?? 0) + 1;
      await ctx.db.patch("staff", staff._id, {
        failedLogins: failed >= MAX_FAILED ? 0 : failed,
        ...(failed >= MAX_FAILED ? { lockedUntil: Date.now() + LOCK_MS } : {}),
      });
      return null;
    }
    await ctx.db.patch("staff", staff._id, { failedLogins: 0, lockedUntil: undefined, lastLoginAt: Date.now() });
    if (args.token) {
      await ctx.db.insert("sessions", {
        staffId: staff._id,
        token: args.token,
        expiresAt: Date.now() + SESSION_MS,
      });
    }
    return null;
  },
});

export const insertStaff = internalMutation({
  args: {
    name: v.string(),
    email: v.string(),
    role: staffRole,
    passwordHash: v.string(),
    passwordSalt: v.string(),
    commissionRate: v.optional(v.number()),
  },
  returns: v.id("staff"),
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("staff")
      .withIndex("by_email", (q) => q.eq("email", args.email))
      .unique();
    if (existing) throw new ConvexError("Someone on the team already uses that email.");
    return await ctx.db.insert("staff", { ...args, active: true, createdAt: Date.now() });
  },
});

export const setPassword = internalMutation({
  args: { staffId: v.id("staff"), passwordHash: v.string(), passwordSalt: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.patch("staff", args.staffId, {
      passwordHash: args.passwordHash,
      passwordSalt: args.passwordSalt,
      failedLogins: 0,
      lockedUntil: undefined,
    });
    // Sign the user out everywhere.
    const sessions = await ctx.db
      .query("sessions")
      .withIndex("by_staffId", (q) => q.eq("staffId", args.staffId))
      .take(100);
    for (const s of sessions) await ctx.db.delete("sessions", s._id);
    return null;
  },
});

export const countStaff = internalQuery({
  args: {},
  returns: v.number(),
  handler: async (ctx) => (await ctx.db.query("staff").take(1)).length,
});

/** Hourly cron: drop expired sessions so queries never see them. */
export const purgeExpiredSessions = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const now = Date.now();
    let removed = 0;
    for await (const s of ctx.db.query("sessions")) {
      if (s.expiresAt < now) {
        await ctx.db.delete("sessions", s._id);
        if (++removed >= 500) break;
      }
    }
    return null;
  },
});

// ───────────── Team page (admin) ─────────────

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Everyone on the team, with sign-in details. Admin only. */
export const team = query({
  args: { token: v.string() },
  returns: v.array(
    v.object({
      _id: v.id("staff"),
      name: v.string(),
      email: v.string(),
      role: staffRole,
      active: v.boolean(),
      commissionRate: v.union(v.number(), v.null()),
      lastLoginAt: v.union(v.number(), v.null()),
      createdAt: v.number(),
      welcomedAt: v.union(v.number(), v.null()),
      lockedUntil: v.union(v.number(), v.null()),
      signedIn: v.boolean(),
      isMe: v.boolean(),
    }),
  ),
  handler: async (ctx, args) => {
    const me = await requireStaff(ctx, args.token, ["admin"]);
    const rows = await ctx.db.query("staff").take(200);
    const out = [];
    for (const s of rows) {
      const session = await ctx.db
        .query("sessions")
        .withIndex("by_staffId", (q) => q.eq("staffId", s._id))
        .first();
      out.push({
        _id: s._id,
        name: s.name,
        email: s.email,
        role: s.role,
        active: s.active,
        commissionRate: s.commissionRate ?? null,
        lastLoginAt: s.lastLoginAt ?? null,
        createdAt: s.createdAt ?? s._creationTime,
        welcomedAt: s.welcomedAt ?? null,
        // Queries can't read the clock; the page compares this with the time.
        lockedUntil: s.lockedUntil ?? null,
        signedIn: session !== null,
        isMe: s._id === me._id,
      });
    }
    return out;
  },
});

/** Admin edits someone's name, email, role, access and commission. */
export const editStaff = mutation({
  args: {
    token: v.string(),
    staffId: v.id("staff"),
    name: v.string(),
    email: v.string(),
    role: staffRole,
    active: v.boolean(),
    commissionRate: v.union(v.number(), v.null()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireStaffMutation(ctx, args.token, ["admin"]);
    const target = await ctx.db.get("staff", args.staffId);
    if (target === null) throw new ConvexError("This person isn't on the team any more.");
    if (me._id === args.staffId && (!args.active || args.role !== "admin")) throw new ConvexError("You can't remove your own admin access.");
    const name = args.name.trim().slice(0, 100);
    const email = args.email.trim().toLowerCase().slice(0, 200);
    if (!name) throw new ConvexError("Enter a name.");
    if (!EMAIL_RE.test(email)) throw new ConvexError("Enter a valid email address.");
    if (email !== target.email) {
      const clash = await ctx.db
        .query("staff")
        .withIndex("by_email", (q) => q.eq("email", email))
        .unique();
      if (clash) throw new ConvexError("Someone on the team already uses that email.");
    }
    await ctx.db.patch("staff", args.staffId, {
      name,
      email,
      role: args.role,
      active: args.active,
      commissionRate: args.commissionRate === null ? undefined : Math.min(100, Math.max(0, args.commissionRate)),
    });
    // Losing access (or changing role) signs them out so the new rights apply at once.
    if (!args.active || args.role !== target.role || email !== target.email) {
      const sessions = await ctx.db
        .query("sessions")
        .withIndex("by_staffId", (q) => q.eq("staffId", args.staffId))
        .take(100);
      for (const s of sessions) await ctx.db.delete("sessions", s._id);
    }
    return null;
  },
});

/** Admin signs someone out everywhere (e.g. lost phone). */
export const signOutEverywhere = mutation({
  args: { token: v.string(), staffId: v.id("staff") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireStaffMutation(ctx, args.token, ["admin"]);
    if (me._id === args.staffId) throw new ConvexError("Use Sign out to end your own session.");
    const sessions = await ctx.db
      .query("sessions")
      .withIndex("by_staffId", (q) => q.eq("staffId", args.staffId))
      .take(100);
    for (const s of sessions) await ctx.db.delete("sessions", s._id);
    return null;
  },
});

export const getStaff = internalQuery({
  args: { staffId: v.id("staff") },
  returns: v.union(v.object({ name: v.string(), email: v.string(), role: staffRole, active: v.boolean() }), v.null()),
  handler: async (ctx, args) => {
    const s = await ctx.db.get("staff", args.staffId);
    return s ? { name: s.name, email: s.email, role: s.role, active: s.active } : null;
  },
});

export const markWelcomed = internalMutation({
  args: { staffId: v.id("staff") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.patch("staff", args.staffId, { welcomedAt: Date.now() });
    return null;
  },
});
