import { v } from "convex/values";
import { query } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { requireStaff } from "./session";

/**
 * Admin dashboard: win rate, today's jobs, team activity this month and a
 * feed of recent events across every desk. Admin only. Money figures come
 * from accounts.dashboard.
 */

const DAY = 86_400_000;
const WIN_WINDOW_DAYS = 90;

const event = v.object({
  key: v.string(),
  at: v.number(),
  kind: v.union(v.literal("lead"), v.literal("quote"), v.literal("deposit"), v.literal("schedule"), v.literal("paid"), v.literal("payout")),
  title: v.string(),
  detail: v.string(),
  href: v.string(),
});

const teamRow = v.object({
  id: v.id("staff"),
  name: v.string(),
  role: v.string(),
  leadsAdded: v.number(),
  quotesSent: v.number(),
  won: v.number(),
  wonValue: v.number(),
  jobsScheduled: v.number(),
  invoicesMade: v.number(),
  paymentsRecorded: v.number(),
  payoutsMade: v.number(),
});

export const admin = query({
  args: { token: v.string(), today: v.string(), monthStart: v.number() },
  returns: v.object({
    winRate: v.object({ quoted: v.number(), won: v.number() }),
    bookedThisMonth: v.object({ count: v.number(), value: v.number() }),
    jobsToday: v.number(),
    crewToday: v.number(),
    trucksOut: v.number(),
    needsCrew: v.number(),
    team: v.array(teamRow),
    activity: v.array(event),
  }),
  handler: async (ctx, args) => {
    await requireStaff(ctx, args.token, []); // admin only
    const now = Date.now();
    const since = Math.min(args.monthStart, now - WIN_WINDOW_DAYS * DAY);

    // Quotes made recently: win rate, sends, wins, schedules (quote volume is low; capped).
    const quotes = await ctx.db
      .query("quotations")
      .withIndex("by_creation_time", (q) => q.gte("_creationTime", since - 60 * DAY))
      .order("desc")
      .take(3000);
    const recent = quotes.filter((q) => q._creationTime >= now - WIN_WINDOW_DAYS * DAY && (q.status === "ready" || q.depositPaidAt !== undefined));
    const winRate = { quoted: recent.length, won: recent.filter((q) => q.depositPaidAt !== undefined).length };

    // Every booked job (deposit paid): today's work and what still needs a crew.
    const booked = await ctx.db
      .query("quotations")
      .withIndex("by_depositPaidAt", (q) => q.gt("depositPaidAt", 0))
      .order("desc")
      .take(2000);
    const isDone = async (id: Id<"quotations">) =>
      (
        await ctx.db
          .query("jobInvoices")
          .withIndex("by_quoteId", (x) => x.eq("quoteId", id))
          .unique()
      )?.paidAt !== undefined;
    let jobsToday = 0;
    let crewToday = 0;
    let trucksOut = 0;
    let needsCrew = 0;
    for (const q of booked) {
      if (!q.schedule) {
        needsCrew += 1;
      } else if (q.schedule.date === args.today && !(await isDone(q._id))) {
        jobsToday += 1;
        crewToday += q.schedule.crew.length;
        trucksOut += q.schedule.trucks.length;
      }
    }
    const thisMonth = booked.filter((q) => (q.depositPaidAt ?? 0) >= args.monthStart);
    const bookedThisMonth = { count: thisMonth.length, value: Math.round(thisMonth.reduce((a, q) => a + q.total, 0) * 100) / 100 };

    // Team this month
    const staff = await ctx.db.query("staff").take(200);
    const rows = new Map<Id<"staff">, Doc<"staff">>(staff.map((s) => [s._id, s]));
    const team = new Map(
      staff
        .filter((s) => s.active)
        .map((s) => [s._id, { id: s._id, name: s.name, role: s.role, leadsAdded: 0, quotesSent: 0, won: 0, wonValue: 0, jobsScheduled: 0, invoicesMade: 0, paymentsRecorded: 0, payoutsMade: 0 }]),
    );
    const bump = (id: Id<"staff"> | undefined, f: (r: NonNullable<ReturnType<typeof team.get>>) => void) => {
      const r = id ? team.get(id) : undefined;
      if (r) f(r);
    };
    const m = args.monthStart;
    const leadsThisMonth = await ctx.db
      .query("quoteRequests")
      .withIndex("by_creation_time", (q) => q.gte("_creationTime", m))
      .take(5000);
    for (const l of leadsThisMonth) bump(l.createdById, (r) => (r.leadsAdded += 1));
    for (const q of quotes) {
      if ((q.sentAt ?? 0) >= m) bump(q.sentBy, (r) => (r.quotesSent += 1));
      if ((q.depositPaidAt ?? 0) >= m) {
        bump(q.createdBy, (r) => {
          r.won += 1;
          r.wonValue = Math.round((r.wonValue + q.total) * 100) / 100;
        });
        bump(q.depositPaidBy, (r) => (r.paymentsRecorded += 1));
      }
    }
    for (const q of booked) if (q.schedule && q.schedule.scheduledAt >= m) bump(q.schedule.scheduledBy, (r) => (r.jobsScheduled += 1));
    const invoicesThisMonth = await ctx.db
      .query("jobInvoices")
      .withIndex("by_creation_time", (q) => q.gte("_creationTime", m))
      .take(2000);
    for (const inv of invoicesThisMonth) bump(inv.createdBy, (r) => (r.invoicesMade += 1));
    const paidThisMonth = await ctx.db
      .query("jobInvoices")
      .withIndex("by_paidAt", (q) => q.gte("paidAt", m))
      .take(2000);
    for (const inv of paidThisMonth) bump(inv.paidBy, (r) => (r.paymentsRecorded += 1));
    const payoutsThisMonth = await ctx.db
      .query("crewPayouts")
      .withIndex("by_paidAt", (q) => q.gte("paidAt", m))
      .take(2000);
    for (const p of payoutsThisMonth) bump(p.paidBy, (r) => (r.payoutsMade += 1));

    // Activity feed (latest across desks)
    const who = (id: Id<"staff"> | undefined) => (id ? (rows.get(id)?.name ?? "Former staff") : "");
    const events: { key: string; at: number; kind: "lead" | "quote" | "deposit" | "schedule" | "paid" | "payout"; title: string; detail: string; href: string }[] = [];
    const latestLeads = await ctx.db.query("quoteRequests").order("desc").take(8);
    for (const l of latestLeads) {
      events.push({
        key: `lead:${l._id}`,
        at: l._creationTime,
        kind: "lead",
        title: `New lead: ${l.name || "Unnamed"}`,
        detail: l.createdById ? `Added by ${who(l.createdById)}` : "From the website",
        href: `/crm/leads?lead=${l._id}`,
      });
    }
    for (const q of quotes.slice(0, 200)) {
      const name = q.draft.move.customerName || "customer";
      if (q.sentAt) events.push({ key: `quote:${q._id}`, at: q.sentAt, kind: "quote", title: `Quote #${q.number} sent to ${name}`, detail: who(q.sentBy), href: `/crm/quotes/${q._id}` });
      if (q.depositPaidAt) events.push({ key: `deposit:${q._id}`, at: q.depositPaidAt, kind: "deposit", title: `Deposit paid: ${name}`, detail: `$${(q.depositPaidAmount ?? 0).toFixed(2)} · ${who(q.depositPaidBy)}`, href: `/crm/payments?payment=deposit:${q._id}` });
    }
    for (const q of booked.slice(0, 200)) {
      if (q.schedule) events.push({ key: `schedule:${q._id}`, at: q.schedule.scheduledAt, kind: "schedule", title: `Job scheduled: ${q.draft.move.customerName || "customer"}`, detail: `${q.schedule.date} · ${who(q.schedule.scheduledBy)}`, href: `/crm/jobs?job=${q._id}` });
    }
    const latestPaid = await ctx.db.query("jobInvoices").withIndex("by_paidAt", (q) => q.gt("paidAt", 0)).order("desc").take(8);
    for (const inv of latestPaid) {
      const q = await ctx.db.get("quotations", inv.quoteId);
      events.push({ key: `paid:${inv._id}`, at: inv.paidAt ?? 0, kind: "paid", title: `Invoice #${inv.number} paid · job completed`, detail: `${q?.draft.move.customerName ?? ""} · ${who(inv.paidBy)}`, href: `/crm/invoices?invoice=${inv.quoteId}` });
    }
    const latestPayouts = await ctx.db.query("crewPayouts").withIndex("by_paidAt").order("desc").take(8);
    for (const p of latestPayouts) {
      events.push({ key: `payout:${p._id}`, at: p.paidAt, kind: "payout", title: `Paid ${p.payee}`, detail: `$${p.amount.toFixed(2)} · ${who(p.paidBy)}`, href: `/crm/payouts?job=${p.quoteId}` });
    }
    events.sort((a, b) => b.at - a.at);

    return {
      winRate,
      bookedThisMonth,
      jobsToday,
      crewToday,
      trucksOut,
      needsCrew,
      team: [...team.values()],
      activity: events.slice(0, 12),
    };
  },
});
