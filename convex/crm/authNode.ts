"use node";

import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { ConvexError, v } from "convex/values";
import { action, internalAction, type ActionCtx } from "../_generated/server";
import { esc, sendEmail } from "../emails";
import { internal } from "../_generated/api";
import { staffRole } from "../schema";
import type { Doc, Id } from "../_generated/dataModel";

const KEY_LEN = 64;

function hashPassword(password: string, salt = randomBytes(16).toString("hex")) {
  const hash = scryptSync(password, salt, KEY_LEN, { N: 16384, r: 8, p: 1 }).toString("hex");
  return { hash, salt };
}

function verifyPassword(password: string, salt: string, expected: string) {
  const { hash } = hashPassword(password, salt);
  const a = Buffer.from(hash, "hex");
  const b = Buffer.from(expected, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

function checkPassword(password: string) {
  if (password.length < 10) throw new ConvexError("Password must be at least 10 characters.");
  if (password.length > 200) throw new ConvexError("Password is too long.");
}

/** Sign in. Returns the session token the browser keeps in localStorage. */
export const login = action({
  args: { email: v.string(), password: v.string() },
  returns: v.object({ token: v.string() }),
  handler: async (ctx, args) => {
    const email = args.email.trim().toLowerCase();
    const staff: Doc<"staff"> | null = await ctx.runQuery(internal.crm.auth.getStaffByEmail, { email });
    const generic = new ConvexError("Incorrect email or password.");

    if (!staff || !staff.active) {
      // Spend the same time as a real check so unknown emails aren't detectable.
      hashPassword(args.password);
      throw generic;
    }
    if (staff.lockedUntil && staff.lockedUntil > Date.now()) {
      throw new ConvexError("Too many attempts. Try again in 15 minutes.");
    }
    if (!verifyPassword(args.password, staff.passwordSalt, staff.passwordHash)) {
      await ctx.runMutation(internal.crm.auth.recordLogin, { staffId: staff._id, ok: false });
      throw generic;
    }
    const token = randomBytes(32).toString("hex");
    await ctx.runMutation(internal.crm.auth.recordLogin, { staffId: staff._id, ok: true, token });
    return { token };
  },
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Admin adds a staff account from the Team page, optionally emailing them the sign-in link. */
export const createStaff = action({
  args: {
    token: v.string(),
    name: v.string(),
    email: v.string(),
    role: staffRole,
    password: v.string(),
    commissionRate: v.optional(v.number()),
    /** Sign-in page URL for the welcome email; omit to skip the email. */
    welcomeUrl: v.optional(v.string()),
  },
  returns: v.object({ staffId: v.id("staff"), emailed: v.boolean() }),
  handler: async (ctx, args): Promise<{ staffId: Id<"staff">; emailed: boolean }> => {
    await ctx.runQuery(internal.crm.auth.checkAdminToken, { token: args.token });
    const name = args.name.trim().slice(0, 100);
    const email = args.email.trim().toLowerCase().slice(0, 200);
    if (!name) throw new ConvexError("Enter a name.");
    if (!EMAIL_RE.test(email)) throw new ConvexError("Enter a valid email address.");
    checkPassword(args.password);
    const { hash, salt } = hashPassword(args.password);
    const staffId = await ctx.runMutation(internal.crm.auth.insertStaff, {
      name,
      email,
      role: args.role,
      passwordHash: hash,
      passwordSalt: salt,
      ...(args.commissionRate !== undefined ? { commissionRate: Math.min(100, Math.max(0, args.commissionRate)) } : {}),
    });
    let emailed = false;
    if (args.welcomeUrl) emailed = await welcome(ctx, staffId, args.welcomeUrl);
    return { staffId, emailed };
  },
});

/** Admin (re)sends someone the welcome email with the sign-in link. Never includes a password. */
export const sendWelcome = action({
  args: { token: v.string(), staffId: v.id("staff"), welcomeUrl: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.runQuery(internal.crm.auth.checkAdminToken, { token: args.token });
    if (!(await welcome(ctx, args.staffId, args.welcomeUrl))) throw new ConvexError("Email isn't set up on this server (RESEND_API_KEY missing).");
    return null;
  },
});

const ROLE_DESK: Record<string, string> = {
  admin: "the whole CRM (every desk, plus team and settings)",
  sales: "the Sales desk: leads, quotes and follow-ups",
  operations: "the Operations desk: jobs, schedule, crews and invoices",
  accounts: "the Accounts desk: invoices, payments, payouts and reports",
};

async function welcome(ctx: ActionCtx, staffId: Id<"staff">, rawUrl: string) {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new ConvexError("Bad sign-in link.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new ConvexError("Bad sign-in link.");
  const s = await ctx.runQuery(internal.crm.auth.getStaff, { staffId });
  if (s === null || !s.active) throw new ConvexError("This person can't sign in (removed or deactivated).");
  const first = s.name.split(/\s+/)[0] || "there";
  const link = url.toString();
  const html = `<!doctype html><html><body style="margin:0;padding:24px 12px;background:#f7f6f3;font-family:Helvetica,Arial,sans-serif;color:#4a5762;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff;border:1px solid #e2dcc9;border-radius:14px;overflow:hidden;">
<tr><td style="background:#1b2a38;padding:20px 28px;font-size:18px;font-weight:700;letter-spacing:1px;color:#fff;">MOVERA</td></tr>
<tr><td style="padding:28px;">
<h1 style="margin:0 0 12px;font-size:21px;color:#22303d;">Hi ${esc(first)}, you're on the Movera team.</h1>
<p style="margin:0 0 16px;font-size:15px;line-height:1.65;">You've been given access to ${esc(ROLE_DESK[s.role] ?? "the Movera CRM")}.</p>
<p style="margin:0 0 6px;font-size:15px;line-height:1.65;">Sign in with this email address:</p>
<p style="margin:0 0 20px;font-size:15px;font-weight:600;color:#22303d;">${esc(s.email)}</p>
<p style="margin:0 0 24px;"><a href="${esc(link)}" style="display:inline-block;background:#1b2a38;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;font-size:15px;font-weight:600;">Sign in to the CRM</a></p>
<p style="margin:0;font-size:13.5px;line-height:1.6;color:#6b7680;">Your password will be given to you separately by your admin. For security it's never sent by email.</p>
</td></tr></table></td></tr></table></body></html>`;
  const sent = await sendEmail({ to: [s.email], subject: "Your Movera CRM access", html });
  if (sent) await ctx.runMutation(internal.crm.auth.markWelcomed, { staffId });
  return sent;
}

/** Admin resets someone's password (signs them out everywhere). */
export const resetPassword = action({
  args: { token: v.string(), staffId: v.id("staff"), password: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.runQuery(internal.crm.auth.checkAdminToken, { token: args.token });
    checkPassword(args.password);
    const { hash, salt } = hashPassword(args.password);
    await ctx.runMutation(internal.crm.auth.setPassword, {
      staffId: args.staffId,
      passwordHash: hash,
      passwordSalt: salt,
    });
    return null;
  },
});

/**
 * Bootstrap the first admin from the terminal (internal — not callable from
 * the browser):
 *   npx convex run crm/authNode:seedAdmin '{"name":"…","email":"…","password":"…"}'
 * Refuses once any staff account exists.
 */
export const seedAdmin = internalAction({
  args: { name: v.string(), email: v.string(), password: v.string() },
  returns: v.id("staff"),
  handler: async (ctx, args): Promise<Id<"staff">> => {
    const count: number = await ctx.runQuery(internal.crm.auth.countStaff, {});
    if (count > 0) throw new ConvexError("Staff already exist — add more from /crm/team.");
    checkPassword(args.password);
    const { hash, salt } = hashPassword(args.password);
    return await ctx.runMutation(internal.crm.auth.insertStaff, {
      name: args.name.trim(),
      email: args.email.trim().toLowerCase(),
      role: "admin",
      passwordHash: hash,
      passwordSalt: salt,
    });
  },
});
