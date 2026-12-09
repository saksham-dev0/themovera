import { ConvexError, v } from "convex/values";
import { mutation, query, type QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { payoutDeduction } from "../schema";
import { num, requireStaff, requireStaffMutation, text } from "./session";
import { computeInvoice, payoutGross, payoutNet } from "./invoiceMath";

/**
 * Accounts: what we owe every sub-contractor, trucker, crew member and staff
 * member (job payouts, bonuses, commissions, minus deductions), what customers
 * owe us, and the month's margin. `today`/`now` come from the browser.
 */

const ROLES: ("operations")[] = ["operations"];

function ymd(ms: number) {
  return new Date(ms).toLocaleDateString("en-CA", { timeZone: "Australia/Melbourne" });
}

function addDays(day: string, n: number) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

type PayeeKind = Doc<"resources">["kind"] | "staff";

function payeeKey(p: Doc<"payouts">) {
  return p.resourceId ? `r:${p.resourceId}` : p.staffId ? `s:${p.staffId}` : "none";
}

async function payoutsByStatus(ctx: QueryCtx, status: Doc<"payouts">["status"], n: number) {
  return await ctx.db
    .query("payouts")
    .withIndex("by_status", (q) => q.eq("status", status))
    .order("desc")
    .take(n);
}

export const overview = query({
  args: { token: v.string(), today: v.string() },
  handler: async (ctx, args) => {
    await requireStaff(ctx, args.token, ROLES);
    const month = args.today.slice(0, 7);
    const [quoted, approved, paid, resources, staff] = await Promise.all([
      payoutsByStatus(ctx, "quoted", 1000),
      payoutsByStatus(ctx, "approved", 1000),
      payoutsByStatus(ctx, "paid", 1500),
      ctx.db.query("resources").take(500),
      ctx.db.query("staff").take(200),
    ]);

    type Payee = {
      key: string;
      resourceId: Id<"resources"> | null;
      staffId: Id<"staff"> | null;
      name: string;
      kind: PayeeKind;
      active: boolean;
      phone: string;
      abn: string;
      quotedCount: number;
      quotedTotal: number;
      owedCount: number;
      owedGross: number;
      owedDeductions: number;
      owed: number;
      paidMonth: number;
      paidTotal: number;
      lastPaidAt: number | null;
    };
    const payees = new Map<string, Payee>();
    const blank = (key: string, name: string, kind: PayeeKind, extra: Partial<Payee>): Payee => ({
      key,
      resourceId: null,
      staffId: null,
      name,
      kind,
      active: true,
      phone: "",
      abn: "",
      quotedCount: 0,
      quotedTotal: 0,
      owedCount: 0,
      owedGross: 0,
      owedDeductions: 0,
      owed: 0,
      paidMonth: 0,
      paidTotal: 0,
      lastPaidAt: null,
      ...extra,
    });
    for (const r of resources) {
      payees.set(`r:${r._id}`, blank(`r:${r._id}`, r.name, r.kind, { resourceId: r._id, active: r.active, phone: r.phone, abn: r.abn ?? "" }));
    }
    const staffById = new Map(staff.map((s) => [s._id as string, s]));
    const get = (p: Doc<"payouts">) => {
      const key = payeeKey(p);
      let row = payees.get(key);
      if (!row) {
        const s = p.staffId ? staffById.get(p.staffId) : undefined;
        row = blank(key, s?.name ?? p.payeeName, "staff", { staffId: p.staffId ?? null, active: s?.active ?? false });
        payees.set(key, row);
      }
      return row;
    };

    for (const p of quoted) {
      const row = get(p);
      row.quotedCount++;
      row.quotedTotal += p.net;
    }
    let owedTotal = 0;
    let deductionsOpen = 0;
    for (const p of approved) {
      const row = get(p);
      row.owedCount++;
      const deductions = p.deductions.reduce((s, d) => s + d.amount, 0) + (p.net < 0 && p.type === "adjustment" ? -p.net : 0);
      row.owedDeductions += deductions;
      row.owedGross += p.net + deductions;
      row.owed += p.net;
      owedTotal += p.net;
      deductionsOpen += deductions;
    }
    let paidMonth = 0;
    for (const p of paid) {
      const row = get(p);
      row.paidTotal += p.net;
      if (p.paidAt && ymd(p.paidAt).slice(0, 7) === month) {
        row.paidMonth += p.net;
        paidMonth += p.net;
      }
      if (p.paidAt && (row.lastPaidAt === null || p.paidAt > row.lastPaidAt)) row.lastPaidAt = p.paidAt;
    }
    // Staff only appear once they have payout history.
    const list = [...payees.values()]
      .filter((p) => p.kind !== "staff" || p.owedCount + p.quotedCount + p.paidTotal > 0)
      .map((p) => ({
        ...p,
        quotedTotal: Math.round(p.quotedTotal * 100) / 100,
        owedGross: Math.round(p.owedGross * 100) / 100,
        owedDeductions: Math.round(p.owedDeductions * 100) / 100,
        owed: Math.round(p.owed * 100) / 100,
        paidMonth: Math.round(p.paidMonth * 100) / 100,
        paidTotal: Math.round(p.paidTotal * 100) / 100,
      }))
      .sort((a, b) => b.owed - a.owed || b.quotedTotal - a.quotedTotal || a.name.localeCompare(b.name));

    // Receivables and margin from invoices.
    const invoices = await ctx.db.query("invoices").order("desc").take(1000);
    let receivables = 0;
    let receivableCount = 0;
    let overdue = 0;
    let overdueCount = 0;
    let collectedMonth = 0;
    let revenueMonth = 0;
    let invoicedMonth = 0;
    const monthJobs = new Set<string>();
    for (const inv of invoices) {
      if (inv.status === "void") continue;
      const t = computeInvoice(inv);
      for (const pay of inv.payments) if (pay.date.slice(0, 7) === month) collectedMonth += pay.amount;
      if (inv.status === "draft") continue;
      if (inv.jobDate.slice(0, 7) === month) {
        revenueMonth += t.net;
        invoicedMonth++;
        monthJobs.add(inv.jobId);
      }
      if (inv.status === "issued" && t.balance > 0) {
        receivables += t.balance;
        receivableCount++;
        const due = addDays(ymd(inv.issuedAt ?? inv._creationTime), inv.dueDays);
        if (due < args.today) {
          overdue += t.balance;
          overdueCount++;
        }
      }
    }
    // Cost of this month's invoiced jobs: payouts + expenses the company paid.
    let costMonth = 0;
    for (const p of [...approved, ...paid, ...quoted]) {
      if (p.type === "job" && p.jobId && monthJobs.has(p.jobId)) costMonth += p.net;
    }
    for (const inv of invoices) {
      if (inv.status === "void" || inv.status === "draft" || !monthJobs.has(inv.jobId)) continue;
      costMonth += inv.expenses.filter((e) => !e.paidByResourceId).reduce((s, e) => s + e.amount, 0);
    }

    const r2 = (n: number) => Math.round(n * 100) / 100;
    return {
      payees: list,
      owedTotal: r2(owedTotal),
      deductionsOpen: r2(deductionsOpen),
      quotedTotal: r2(quoted.reduce((s, p) => s + p.net, 0)),
      paidMonth: r2(paidMonth),
      receivables: r2(receivables),
      receivableCount,
      overdue: r2(overdue),
      overdueCount,
      collectedMonth: r2(collectedMonth),
      revenueMonth: r2(revenueMonth),
      invoicedMonth,
      costMonth: r2(costMonth),
      marginMonth: r2(revenueMonth - costMonth),
    };
  },
});

/** Every payout row for one payee, newest first. */
export const ledger = query({
  args: { token: v.string(), resourceId: v.optional(v.id("resources")), staffId: v.optional(v.id("staff")) },
  handler: async (ctx, args) => {
    await requireStaff(ctx, args.token, ROLES);
    let rows: Doc<"payouts">[] = [];
    if (args.resourceId) {
      const id = args.resourceId;
      rows = await ctx.db.query("payouts").withIndex("by_resourceId", (q) => q.eq("resourceId", id)).order("desc").take(300);
    } else if (args.staffId) {
      const id = args.staffId;
      rows = await ctx.db.query("payouts").withIndex("by_staffId", (q) => q.eq("staffId", id)).order("desc").take(300);
    }
    return rows
      .filter((r) => r.status !== "void")
      .sort((a, b) => b.date.localeCompare(a.date) || b._creationTime - a._creationTime)
      .map((r) => ({ ...r, gross: r.type === "job" ? payoutGross(r) : r.net }));
  },
});

/** Payees that can receive a manual adjustment: active resources and staff. */
export const payeeOptions = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    await requireStaff(ctx, args.token, ROLES);
    const [resources, staff] = await Promise.all([ctx.db.query("resources").take(500), ctx.db.query("staff").take(200)]);
    return [
      ...resources.map((r) => ({ key: `r:${r._id}`, resourceId: r._id, staffId: null, name: r.name, kind: r.kind as PayeeKind, active: r.active })),
      ...staff.map((s) => ({ key: `s:${s._id}`, resourceId: null, staffId: s._id, name: s.name, kind: "staff" as PayeeKind, active: s.active })),
    ];
  },
});

/** Bonus, commission, advance, damage deduction… Positive pays out, negative deducts. */
export const addAdjustment = mutation({
  args: {
    token: v.string(),
    resourceId: v.optional(v.id("resources")),
    staffId: v.optional(v.id("staff")),
    date: v.string(),
    category: v.string(),
    description: v.string(),
    amount: v.number(),
  },
  returns: v.id("payouts"),
  handler: async (ctx, args) => {
    const me = await requireStaffMutation(ctx, args.token, ROLES);
    if (!args.resourceId === !args.staffId) throw new ConvexError("Pick who this is for.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(args.date)) throw new ConvexError("Pick a date.");
    const amount = num(args.amount, -1_000_000, 1_000_000);
    if (!amount) throw new ConvexError("Enter an amount.");
    let payeeName = "";
    if (args.resourceId) payeeName = (await ctx.db.get("resources", args.resourceId))?.name ?? "";
    if (args.staffId) payeeName = (await ctx.db.get("staff", args.staffId))?.name ?? "";
    if (!payeeName) throw new ConvexError("Payee not found.");
    return await ctx.db.insert("payouts", {
      type: "adjustment",
      ...(args.resourceId ? { resourceId: args.resourceId } : {}),
      ...(args.staffId ? { staffId: args.staffId } : {}),
      payeeName,
      date: args.date,
      category: text(args.category, 40) || (amount < 0 ? "Deduction" : "Bonus"),
      description: text(args.description, 300),
      rateType: "fixed",
      rate: amount,
      quotedHours: 0,
      reimbursements: 0,
      deductions: [],
      net: amount,
      status: "approved",
      createdBy: me._id,
    });
  },
});

/** Edit an unpaid job payout: rate, hours, and deductions (damage, fuel advance…). */
export const updatePayout = mutation({
  args: {
    token: v.string(),
    payoutId: v.id("payouts"),
    rateType: v.union(v.literal("hourly"), v.literal("fixed")),
    rate: v.number(),
    quotedHours: v.number(),
    actualHours: v.optional(v.number()),
    deductions: v.array(payoutDeduction),
    description: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireStaffMutation(ctx, args.token, ROLES);
    const p = await ctx.db.get("payouts", args.payoutId);
    if (!p) throw new ConvexError("Payout not found.");
    if (p.status === "paid" || p.status === "void") throw new ConvexError("Paid payouts can't be edited.");
    if (args.deductions.length > 20) throw new ConvexError("Too many deductions.");
    const deductions = args.deductions
      .map((d) => ({ reason: text(d.reason, 120), amount: num(d.amount, 0, 100_000) }))
      .filter((d) => d.amount > 0);
    if (p.type === "adjustment") {
      const amount = num(args.rate, -1_000_000, 1_000_000);
      await ctx.db.patch("payouts", p._id, { rate: amount, net: amount, description: text(args.description, 300) });
      return null;
    }
    const next = {
      rateType: args.rateType,
      rate: num(args.rate, 0, 1_000_000),
      quotedHours: num(args.quotedHours, 0, 48),
      actualHours: args.actualHours === undefined ? undefined : num(args.actualHours, 0, 48),
      deductions,
      reimbursements: p.reimbursements,
    };
    await ctx.db.patch("payouts", p._id, { ...next, net: payoutNet(next), description: text(args.description, 300) || p.description });
    return null;
  },
});

/** Approve a quoted payout by hand (e.g. a job done without an invoice), or void one. */
export const setPayoutStatus = mutation({
  args: { token: v.string(), payoutId: v.id("payouts"), status: v.union(v.literal("approved"), v.literal("quoted"), v.literal("void")) },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireStaffMutation(ctx, args.token, ROLES);
    const p = await ctx.db.get("payouts", args.payoutId);
    if (!p) throw new ConvexError("Payout not found.");
    if (p.status === "paid") throw new ConvexError("Undo the payment first.");
    await ctx.db.patch("payouts", p._id, { status: args.status });
    return null;
  },
});

/** Close out payouts: mark approved rows paid with a reference (bank transfer, cash…). */
export const settle = mutation({
  args: { token: v.string(), payoutIds: v.array(v.id("payouts")), method: v.string(), reference: v.string() },
  returns: v.number(),
  handler: async (ctx, args) => {
    await requireStaffMutation(ctx, args.token, ROLES);
    if (args.payoutIds.length === 0) throw new ConvexError("Nothing selected.");
    if (args.payoutIds.length > 300) throw new ConvexError("Settle at most 300 rows at once.");
    const now = Date.now();
    let total = 0;
    for (const id of args.payoutIds) {
      const p = await ctx.db.get("payouts", id);
      if (!p || p.status !== "approved") continue;
      await ctx.db.patch("payouts", id, { status: "paid", paidAt: now, paidMethod: text(args.method, 40), paidRef: text(args.reference, 120) });
      total += p.net;
    }
    return Math.round(total * 100) / 100;
  },
});

/** Undo a payment recorded by mistake. */
export const unsettle = mutation({
  args: { token: v.string(), payoutId: v.id("payouts") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireStaffMutation(ctx, args.token, ROLES);
    const p = await ctx.db.get("payouts", args.payoutId);
    if (!p || p.status !== "paid") throw new ConvexError("This payout isn't marked paid.");
    await ctx.db.patch("payouts", p._id, { status: "approved", paidAt: undefined, paidMethod: undefined, paidRef: undefined });
    return null;
  },
});
