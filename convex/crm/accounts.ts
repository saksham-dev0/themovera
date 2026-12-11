import { ConvexError, v } from "convex/values";
import { mutation, query, type QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { invoiceDraft, quotationDraft } from "../schema";
import { clientTotals, crewPayees } from "../../lib/invoice";
import { money } from "../../lib/quote";
import { PAYMENT_METHODS } from "../../lib/crm/payments";
import { melbourneToday } from "../../lib/melbourne";
import { num, requireStaff, requireStaffMutation, text } from "./session";
import { syncCrewPaid } from "./payoutSync";

/**
 * Accounts desk: customer invoices (paid and outstanding) and crew payouts.
 * Reads final invoices made by operations; accounts records the money.
 */

const CAP = 500;

const payment = v.union(v.object({ at: v.number(), amount: v.number(), method: v.string(), by: v.string(), note: v.string() }), v.null());

async function staffNamer(ctx: QueryCtx) {
  const cache = new Map<Id<"staff">, string>();
  return async (id: Id<"staff"> | undefined) => {
    if (!id) return "";
    if (!cache.has(id)) cache.set(id, (await ctx.db.get("staff", id))?.name ?? "Former staff");
    return cache.get(id)!;
  };
}

const invoiceRow = v.object({
  quoteId: v.id("quotations"),
  number: v.number(),
  quoteNumber: v.number(),
  customerName: v.string(),
  jobDate: v.string(),
  clientTotal: v.number(),
  depositPaid: v.number(),
  balance: v.number(),
  crewTotal: v.number(),
  sentAt: v.union(v.number(), v.null()),
  paid: payment,
});

/** Customer invoices: "paid" newest payment first, or "outstanding" (final, not paid yet). */
export const invoices = query({
  args: { token: v.string(), view: v.union(v.literal("paid"), v.literal("outstanding")) },
  returns: v.object({ rows: v.array(invoiceRow), capped: v.boolean() }),
  handler: async (ctx, args) => {
    await requireStaff(ctx, args.token, ["accounts"]);
    const docs =
      args.view === "paid"
        ? await ctx.db
            .query("jobInvoices")
            .withIndex("by_paidAt", (q) => q.gt("paidAt", 0))
            .order("desc")
            .take(CAP)
        : await ctx.db
            .query("jobInvoices")
            .withIndex("by_status_and_paidAt", (q) => q.eq("status", "final").eq("paidAt", undefined))
            .order("desc")
            .take(CAP);
    const name = await staffNamer(ctx);
    const rows = [];
    for (const inv of docs) {
      const q = await ctx.db.get("quotations", inv.quoteId);
      if (q === null) continue;
      const t = clientTotals(inv.draft);
      rows.push({
        quoteId: inv.quoteId,
        number: inv.number,
        quoteNumber: q.number,
        customerName: q.draft.move.customerName,
        jobDate: q.schedule?.date ?? q.draft.move.moveDate,
        clientTotal: inv.clientTotal,
        depositPaid: t.depositPaid,
        balance: t.balance,
        crewTotal: inv.crewTotal,
        sentAt: inv.sentAt ?? null,
        paid: inv.paidAt !== undefined ? { at: inv.paidAt, amount: inv.paidAmount ?? 0, method: inv.paidMethod ?? "", by: await name(inv.paidBy), note: "" } : null,
      });
    }
    return { rows, capped: docs.length === CAP };
  },
});

const payout = v.object({ id: v.id("crewPayouts"), at: v.number(), amount: v.number(), method: v.string(), by: v.string(), note: v.string() });
const share = v.object({ label: v.string(), amount: v.number(), shared: v.boolean() });

const payeeRow = v.object({
  name: v.string(),
  lines: v.array(v.object({ hours: v.number(), rate: v.number(), amount: v.number() })),
  labour: v.number(),
  additions: v.array(share),
  deductions: v.array(share),
  total: v.number(),
  payout: v.union(payout, v.null()),
});

const crewJob = v.object({
  quoteId: v.id("quotations"),
  number: v.number(),
  customerName: v.string(),
  jobDate: v.string(),
  /** Customer has paid the invoice (job completed). */
  clientPaid: v.boolean(),
  crewTotal: v.number(),
  notes: v.string(),
  payees: v.array(payeeRow),
  /** Payouts to people no longer on the invoice (renamed or removed after paying). */
  orphans: v.array(v.object({ payee: v.string(), payout })),
});

async function crewJobOf(ctx: QueryCtx, inv: Doc<"jobInvoices">, name: (id: Id<"staff">) => Promise<string>) {
  const q = await ctx.db.get("quotations", inv.quoteId);
  if (q === null) return null;
  const records = await ctx.db
    .query("crewPayouts")
    .withIndex("by_quoteId", (x) => x.eq("quoteId", inv.quoteId))
    .take(200);
  const toPayout = async (r: Doc<"crewPayouts">) => ({ id: r._id, at: r.paidAt, amount: r.amount, method: r.method, by: await name(r.paidBy), note: r.note });
  const payees = [];
  for (const p of crewPayees(inv.draft)) {
    const r = records.find((x) => x.payee === p.name);
    payees.push({ ...p, payout: r ? await toPayout(r) : null });
  }
  const names = new Set(payees.map((p) => p.name));
  const orphans = [];
  for (const r of records) if (!names.has(r.payee)) orphans.push({ payee: r.payee, payout: await toPayout(r) });
  return {
    quoteId: inv.quoteId,
    number: inv.number,
    customerName: q.draft.move.customerName,
    jobDate: q.schedule?.date ?? q.draft.move.moveDate,
    clientPaid: inv.paidAt !== undefined,
    crewTotal: inv.crewTotal,
    notes: inv.draft.crew.notes,
    payees,
    orphans,
  };
}

/** Jobs with final invoices where someone is still owed, oldest job first. */
export const crewDue = query({
  args: { token: v.string() },
  returns: v.object({ jobs: v.array(crewJob), capped: v.boolean() }),
  handler: async (ctx, args) => {
    await requireStaff(ctx, args.token, ["accounts"]);
    const docs = await ctx.db
      .query("jobInvoices")
      .withIndex("by_status_and_crewPaidAt", (q) => q.eq("status", "final").eq("crewPaidAt", undefined))
      .take(CAP);
    const name = await staffNamer(ctx);
    const jobs = [];
    for (const inv of docs) {
      const j = await crewJobOf(ctx, inv, name);
      if (j && j.payees.some((p) => p.total > 0 && p.payout === null)) jobs.push(j);
    }
    jobs.sort((a, b) => a.jobDate.localeCompare(b.jobDate));
    return { jobs, capped: docs.length === CAP };
  },
});

/** One job's crew pay, for the side panel (paid or not). */
export const crewJobDetail = query({
  args: { token: v.string(), quoteId: v.string() },
  returns: v.union(crewJob, v.null()),
  handler: async (ctx, args) => {
    await requireStaff(ctx, args.token, ["accounts"]);
    const id = ctx.db.normalizeId("quotations", args.quoteId);
    if (id === null) return null;
    const inv = await ctx.db
      .query("jobInvoices")
      .withIndex("by_quoteId", (x) => x.eq("quoteId", id))
      .unique();
    if (inv === null) return null;
    return await crewJobOf(ctx, inv, await staffNamer(ctx));
  },
});

/** Payout history, newest first. */
export const crewPaid = query({
  args: { token: v.string() },
  returns: v.object({
    rows: v.array(
      v.object({
        id: v.id("crewPayouts"),
        quoteId: v.id("quotations"),
        number: v.number(),
        customerName: v.string(),
        jobDate: v.string(),
        payee: v.string(),
        amount: v.number(),
        method: v.string(),
        note: v.string(),
        at: v.number(),
        by: v.string(),
      }),
    ),
    capped: v.boolean(),
  }),
  handler: async (ctx, args) => {
    await requireStaff(ctx, args.token, ["accounts"]);
    const docs = await ctx.db.query("crewPayouts").withIndex("by_paidAt").order("desc").take(CAP);
    const name = await staffNamer(ctx);
    const rows = [];
    for (const r of docs) {
      const inv = await ctx.db.get("jobInvoices", r.invoiceId);
      const q = await ctx.db.get("quotations", r.quoteId);
      rows.push({
        id: r._id,
        quoteId: r.quoteId,
        number: inv?.number ?? 0,
        customerName: q?.draft.move.customerName ?? "Deleted job",
        jobDate: q?.schedule?.date ?? q?.draft.move.moveDate ?? "",
        payee: r.payee,
        amount: r.amount,
        method: r.method,
        note: r.note,
        at: r.paidAt,
        by: await name(r.paidBy),
      });
    }
    return { rows, capped: docs.length === CAP };
  },
});

/** One invoice, read-only, for the accounts preview panel. */
export const invoice = query({
  args: { token: v.string(), quoteId: v.string() },
  returns: v.union(
    v.object({
      quoteId: v.id("quotations"),
      number: v.number(),
      quoteNumber: v.number(),
      quote: quotationDraft,
      schedule: v.object({ date: v.string(), arrivalWindow: v.string(), crew: v.array(v.string()), trucks: v.array(v.string()), notes: v.string() }),
      draft: invoiceDraft,
      updatedAt: v.number(),
      sentAt: v.union(v.number(), v.null()),
      sentTo: v.union(v.string(), v.null()),
      paid: payment,
    }),
    v.null(),
  ),
  handler: async (ctx, args) => {
    await requireStaff(ctx, args.token, ["accounts"]);
    const id = ctx.db.normalizeId("quotations", args.quoteId);
    const q = id === null ? null : await ctx.db.get("quotations", id);
    if (q === null) return null;
    const inv = await ctx.db
      .query("jobInvoices")
      .withIndex("by_quoteId", (x) => x.eq("quoteId", q._id))
      .unique();
    if (inv === null) return null;
    const name = await staffNamer(ctx);
    const s = q.schedule;
    return {
      quoteId: q._id,
      number: inv.number,
      quoteNumber: q.number,
      quote: q.draft,
      schedule: s ? { date: s.date, arrivalWindow: s.arrivalWindow, crew: s.crew, trucks: s.trucks, notes: s.notes } : { date: q.draft.move.moveDate, arrivalWindow: "", crew: [], trucks: [], notes: "" },
      draft: inv.draft,
      updatedAt: inv.updatedAt,
      sentAt: inv.sentAt ?? null,
      sentTo: inv.sentTo ?? null,
      paid: inv.paidAt !== undefined ? { at: inv.paidAt, amount: inv.paidAmount ?? 0, method: inv.paidMethod ?? "", by: await name(inv.paidBy), note: "" } : null,
    };
  },
});

/**
 * Pay people: one payout per (job, person). Used for a single person on one
 * job, or a whole pay run for one person across jobs. Amounts default to what
 * they're owed; accounts can change a single payment's amount.
 */
export const payPeople = mutation({
  args: {
    token: v.string(),
    items: v.array(v.object({ quoteId: v.id("quotations"), payee: v.string(), amount: v.number() })),
    method: v.string(),
    note: v.string(),
  },
  returns: v.object({ paid: v.number() }),
  handler: async (ctx, args) => {
    const me = await requireStaffMutation(ctx, args.token, ["accounts"]);
    if (args.items.length === 0) throw new ConvexError("Nothing to pay.");
    if (args.items.length > 100) throw new ConvexError("Pay at most 100 jobs at a time.");
    if (!(PAYMENT_METHODS as readonly string[]).includes(args.method)) throw new ConvexError("Pick how they were paid.");
    const note = text(args.note, 300);
    const now = Date.now();
    const touched = new Set<Id<"jobInvoices">>();
    let paid = 0;
    for (const item of args.items) {
      const inv = await ctx.db
        .query("jobInvoices")
        .withIndex("by_quoteId", (x) => x.eq("quoteId", item.quoteId))
        .unique();
      if (inv === null) throw new ConvexError("A job in this payout has no invoice any more.");
      if (inv.status !== "final") throw new ConvexError(`Operations reopened invoice #${inv.number}. Wait until it's final again.`);
      const person = crewPayees(inv.draft).find((p) => p.name === item.payee);
      if (!person) throw new ConvexError(`${item.payee} isn't on invoice #${inv.number} any more. Refresh and try again.`);
      const amount = money(num(item.amount, 0, 1_000_000));
      if (amount <= 0) throw new ConvexError("Enter the amount paid.");
      const existing = await ctx.db
        .query("crewPayouts")
        .withIndex("by_quoteId", (x) => x.eq("quoteId", item.quoteId))
        .take(200);
      if (existing.some((r) => r.payee === item.payee)) continue; // already paid (double click)
      await ctx.db.insert("crewPayouts", { quoteId: item.quoteId, invoiceId: inv._id, payee: item.payee, amount, method: args.method, note, paidAt: now, paidBy: me._id });
      touched.add(inv._id);
      paid += 1;
    }
    for (const id of touched) await syncCrewPaid(ctx, id);
    return { paid };
  },
});

/** Undo one mistaken payout. */
export const undoPayout = mutation({
  args: { token: v.string(), payoutId: v.id("crewPayouts") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireStaffMutation(ctx, args.token, ["accounts"]);
    const r = await ctx.db.get("crewPayouts", args.payoutId);
    if (r === null) return null;
    await ctx.db.delete("crewPayouts", r._id);
    await syncCrewPaid(ctx, r.invoiceId);
    return null;
  },
});

/* ───────────── Payments received ───────────── */

const PAYMENTS_CAP = 1000;

const paymentRow = v.object({
  /** Stable key: "deposit:<quoteId>" or "invoice:<quoteId>". */
  key: v.string(),
  kind: v.union(v.literal("deposit"), v.literal("invoice")),
  quoteId: v.id("quotations"),
  quoteNumber: v.number(),
  invoiceNumber: v.union(v.number(), v.null()),
  customerName: v.string(),
  email: v.string(),
  phone: v.string(),
  jobDate: v.string(),
  amount: v.number(),
  method: v.string(),
  at: v.number(),
  by: v.string(),
  /** Quote total (deposits) or invoice total (invoice payments). */
  total: v.number(),
  /** Job is completed (invoice paid). */
  completed: v.boolean(),
});

/** Money received from customers since `since` (deposits and invoice payments), newest first. */
export const payments = query({
  args: { token: v.string(), since: v.union(v.number(), v.null()) },
  returns: v.object({ rows: v.array(paymentRow), capped: v.boolean() }),
  handler: async (ctx, args) => {
    await requireStaff(ctx, args.token, ["accounts"]);
    const since = args.since ?? 1;
    const deposits = await ctx.db
      .query("quotations")
      .withIndex("by_depositPaidAt", (q) => q.gte("depositPaidAt", since))
      .order("desc")
      .take(PAYMENTS_CAP);
    const invoices = await ctx.db
      .query("jobInvoices")
      .withIndex("by_paidAt", (q) => q.gte("paidAt", since))
      .order("desc")
      .take(PAYMENTS_CAP);
    const name = await staffNamer(ctx);
    const rows = [];
    for (const q of deposits) {
      if (q.depositPaidAt === undefined) continue;
      const inv = await ctx.db
        .query("jobInvoices")
        .withIndex("by_quoteId", (x) => x.eq("quoteId", q._id))
        .unique();
      const m = q.draft.move;
      rows.push({
        key: `deposit:${q._id}`,
        kind: "deposit" as const,
        quoteId: q._id,
        quoteNumber: q.number,
        invoiceNumber: inv?.number ?? null,
        customerName: m.customerName,
        email: m.email,
        phone: m.phone,
        jobDate: q.schedule?.date ?? m.moveDate,
        amount: q.depositPaidAmount ?? 0,
        method: q.depositPaidMethod ?? "",
        at: q.depositPaidAt,
        by: await name(q.depositPaidBy),
        total: q.total,
        completed: inv?.paidAt !== undefined,
      });
    }
    for (const inv of invoices) {
      if (inv.paidAt === undefined) continue;
      const q = await ctx.db.get("quotations", inv.quoteId);
      if (q === null) continue;
      const m = q.draft.move;
      rows.push({
        key: `invoice:${q._id}`,
        kind: "invoice" as const,
        quoteId: q._id,
        quoteNumber: q.number,
        invoiceNumber: inv.number,
        customerName: m.customerName,
        email: m.email,
        phone: m.phone,
        jobDate: q.schedule?.date ?? m.moveDate,
        amount: inv.paidAmount ?? 0,
        method: inv.paidMethod ?? "",
        at: inv.paidAt,
        by: await name(inv.paidBy),
        total: inv.clientTotal,
        completed: true,
      });
    }
    rows.sort((a, b) => b.at - a.at);
    return { rows, capped: deposits.length === PAYMENTS_CAP || invoices.length === PAYMENTS_CAP };
  },
});

/* ───────────── Reports ───────────── */

const REPORT_CAP = 2000;

/**
 * Raw figures for the accounts report. Revenue and margin are counted when a
 * job's invoice is paid (job completed); cash is counted when it moves.
 * Receivables and crew payables are as of now, whatever the period.
 */
export const report = query({
  args: { token: v.string(), since: v.union(v.number(), v.null()), until: v.union(v.number(), v.null()) },
  returns: v.object({
    jobs: v.array(
      v.object({
        quoteId: v.id("quotations"),
        number: v.number(),
        customerName: v.string(),
        jobDate: v.string(),
        paidAt: v.number(),
        revenue: v.number(),
        platformFee: v.number(),
        crewCost: v.number(),
        quotedBy: v.string(),
      }),
    ),
    cashIn: v.array(v.object({ at: v.number(), amount: v.number(), kind: v.union(v.literal("deposit"), v.literal("invoice")) })),
    cashOut: v.array(v.object({ at: v.number(), amount: v.number() })),
    receivables: v.array(v.object({ quoteId: v.id("quotations"), number: v.number(), customerName: v.string(), jobDate: v.string(), amount: v.number() })),
    payables: v.array(v.object({ quoteId: v.id("quotations"), number: v.number(), payee: v.string(), jobDate: v.string(), amount: v.number() })),
    capped: v.boolean(),
  }),
  handler: async (ctx, args) => {
    await requireStaff(ctx, args.token, ["accounts"]);
    const since = args.since ?? 1;
    const until = args.until ?? Number.MAX_SAFE_INTEGER;
    const name = await staffNamer(ctx);

    const paidInvoices = await ctx.db
      .query("jobInvoices")
      .withIndex("by_paidAt", (q) => q.gte("paidAt", since).lt("paidAt", until))
      .take(REPORT_CAP);
    const jobs = [];
    const cashIn: { at: number; amount: number; kind: "deposit" | "invoice" }[] = [];
    for (const inv of paidInvoices) {
      if (inv.paidAt === undefined) continue;
      cashIn.push({ at: inv.paidAt, amount: inv.paidAmount ?? 0, kind: "invoice" });
      const q = await ctx.db.get("quotations", inv.quoteId);
      if (q === null) continue;
      const t = clientTotals(inv.draft);
      jobs.push({
        quoteId: q._id,
        number: inv.number,
        customerName: q.draft.move.customerName,
        jobDate: q.schedule?.date ?? q.draft.move.moveDate,
        paidAt: inv.paidAt,
        revenue: t.subtotal,
        platformFee: t.platformFee,
        crewCost: inv.crewTotal,
        quotedBy: await name(q.createdBy),
      });
    }

    const deposits = await ctx.db
      .query("quotations")
      .withIndex("by_depositPaidAt", (q) => q.gte("depositPaidAt", since).lt("depositPaidAt", until))
      .take(REPORT_CAP);
    for (const q of deposits) if (q.depositPaidAt !== undefined) cashIn.push({ at: q.depositPaidAt, amount: q.depositPaidAmount ?? 0, kind: "deposit" });

    const payouts = await ctx.db
      .query("crewPayouts")
      .withIndex("by_paidAt", (q) => q.gte("paidAt", since).lt("paidAt", until))
      .take(REPORT_CAP);
    const cashOut = payouts.map((p) => ({ at: p.paidAt, amount: p.amount }));

    // As of now: customers who owe us, and crew we owe.
    const { receivables: owedToUs, capped: rCapped } = await receivablesNow(ctx);
    const receivables = owedToUs.map((r) => ({ quoteId: r.quoteId, number: r.number, customerName: r.customerName, jobDate: r.jobDate, amount: r.amount }));
    const { payables, capped: pCapped } = await payablesNow(ctx);
    const capped = rCapped || pCapped || [paidInvoices, deposits, payouts].some((l) => l.length === REPORT_CAP);
    return { jobs, cashIn, cashOut, receivables, payables, capped };
  },
});

/** Final invoices the customer hasn't paid, with what's still owed. */
async function receivablesNow(ctx: QueryCtx) {
  const unpaid = await ctx.db
    .query("jobInvoices")
    .withIndex("by_status_and_paidAt", (q) => q.eq("status", "final").eq("paidAt", undefined))
    .take(REPORT_CAP);
  const receivables = [];
  for (const inv of unpaid) {
    const balance = clientTotals(inv.draft).balance;
    if (balance <= 0) continue;
    const q = await ctx.db.get("quotations", inv.quoteId);
    if (q === null) continue;
    receivables.push({
      quoteId: q._id,
      number: inv.number,
      customerName: q.draft.move.customerName,
      jobDate: q.schedule?.date ?? q.draft.move.moveDate,
      amount: balance,
      sentAt: inv.sentAt ?? null,
    });
  }
  return { receivables, capped: unpaid.length === REPORT_CAP };
}

/** Crew and sub-contractors not paid yet on final invoices, one row per (job, person). */
async function payablesNow(ctx: QueryCtx) {
  const open = await ctx.db
    .query("jobInvoices")
    .withIndex("by_status_and_crewPaidAt", (q) => q.eq("status", "final").eq("crewPaidAt", undefined))
    .take(REPORT_CAP);
  const payables = [];
  for (const inv of open) {
    const q = await ctx.db.get("quotations", inv.quoteId);
    if (q === null) continue;
    const done = new Set(
      (
        await ctx.db
          .query("crewPayouts")
          .withIndex("by_quoteId", (x) => x.eq("quoteId", inv.quoteId))
          .take(200)
      ).map((r) => r.payee),
    );
    for (const p of crewPayees(inv.draft)) {
      if (p.total > 0 && !done.has(p.name)) payables.push({ quoteId: q._id, number: inv.number, payee: p.name, jobDate: q.schedule?.date ?? q.draft.move.moveDate, amount: p.total });
    }
  }
  return { payables, capped: open.length === REPORT_CAP };
}

/* ───────────── Dashboard ───────────── */

/** Days from a YYYY-MM-DD job date to today (Melbourne); 0 if unknown or in the future. */
function ageDays(ymd: string, today: string) {
  const utc = (x: string) => {
    const [y, m, d] = x.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return 0;
  return Math.max(0, Math.round((utc(today) - utc(ymd)) / 86_400_000));
}

/** Unpaid this many days after the job counts as overdue (invoices have no due date). */
export const OVERDUE_DAYS = 30;

/**
 * Everything the accounts dashboard (and the admin dashboard's accounts card)
 * shows. `today` is the Melbourne date; `months` are the Melbourne-midnight
 * starts of the months to chart, oldest first, ending with this month.
 */
export const dashboard = query({
  args: { token: v.string(), today: v.string(), months: v.array(v.object({ key: v.string(), start: v.number() })) },
  returns: v.object({
    outstanding: v.object({ amount: v.number(), count: v.number() }),
    overdue: v.object({ amount: v.number(), count: v.number() }),
    ageing: v.array(v.object({ label: v.string(), amount: v.number(), count: v.number() })),
    collected: v.object({ thisMonth: v.number(), lastMonth: v.number(), count: v.number() }),
    payoutsDue: v.object({ amount: v.number(), people: v.number() }),
    attention: v.array(v.object({ quoteId: v.id("quotations"), number: v.number(), customerName: v.string(), jobDate: v.string(), amount: v.number(), days: v.number(), sent: v.boolean() })),
    revenue: v.array(v.object({ key: v.string(), amount: v.number() })),
    recentPayments: v.array(
      v.object({ key: v.string(), quoteId: v.id("quotations"), customerName: v.string(), kind: v.union(v.literal("deposit"), v.literal("invoice")), amount: v.number(), method: v.string(), at: v.number() }),
    ),
    owedPeople: v.array(v.object({ name: v.string(), amount: v.number(), jobs: v.number() })),
  }),
  handler: async (ctx, args) => {
    await requireStaff(ctx, args.token, ["accounts"]);
    if (args.months.length === 0 || args.months.length > 24) throw new ConvexError("Bad month range.");
    const round = (n: number) => Math.round(n * 100) / 100;
    const total = (xs: { amount: number }[]) => round(xs.reduce((a, x) => a + x.amount, 0));

    // Owed to us
    const { receivables } = await receivablesNow(ctx);
    const aged = receivables.map((r) => ({ ...r, days: ageDays(r.jobDate, args.today) }));
    const bands: [string, number, number][] = [
      ["0–30 days", -1, 30],
      ["31–60 days", 30, 60],
      ["61–90 days", 60, 90],
      ["Over 90 days", 90, Infinity],
    ];
    const ageing = bands.map(([label, lo, hi]) => {
      const inBand = aged.filter((r) => r.days > lo && r.days <= hi);
      return { label, amount: total(inBand), count: inBand.length };
    });
    const overdue = aged.filter((r) => r.days > OVERDUE_DAYS);
    const attention = [...aged]
      .sort((a, b) => b.days - a.days || b.amount - a.amount)
      .slice(0, 6)
      .map((r) => ({ quoteId: r.quoteId, number: r.number, customerName: r.customerName, jobDate: r.jobDate, amount: r.amount, days: r.days, sent: r.sentAt !== null }));

    // Money in (this month vs last month) and revenue by month
    const first = args.months[0].start;
    const thisMonth = args.months[args.months.length - 1];
    const lastMonth = args.months.length > 1 ? args.months[args.months.length - 2] : null;
    const deposits = await ctx.db
      .query("quotations")
      .withIndex("by_depositPaidAt", (q) => q.gte("depositPaidAt", Math.min(first, lastMonth?.start ?? first)))
      .order("desc")
      .take(REPORT_CAP);
    const paidInvoices = await ctx.db
      .query("jobInvoices")
      .withIndex("by_paidAt", (q) => q.gte("paidAt", first))
      .order("desc")
      .take(REPORT_CAP);
    type Cash = { key: string; quoteId: Id<"quotations">; customerName: string; kind: "deposit" | "invoice"; amount: number; method: string; at: number };
    const cash: Cash[] = [
      ...deposits.map((q) => ({ key: `deposit:${q._id}`, quoteId: q._id, customerName: q.draft.move.customerName, kind: "deposit" as const, amount: q.depositPaidAmount ?? 0, method: q.depositPaidMethod ?? "", at: q.depositPaidAt ?? 0 })),
    ];
    for (const inv of paidInvoices) {
      const q = await ctx.db.get("quotations", inv.quoteId);
      cash.push({ key: `invoice:${inv.quoteId}`, quoteId: inv.quoteId, customerName: q?.draft.move.customerName ?? "", kind: "invoice" as const, amount: inv.paidAmount ?? 0, method: inv.paidMethod ?? "", at: inv.paidAt ?? 0 });
    }
    cash.sort((a, b) => b.at - a.at);
    const inThis = cash.filter((c) => c.at >= thisMonth.start);
    const inLast = lastMonth ? cash.filter((c) => c.at >= lastMonth.start && c.at < thisMonth.start) : [];
    const revenue = args.months.map((m) => ({
      key: m.key,
      amount: round(paidInvoices.filter((inv) => inv.paidAt !== undefined && melbourneToday(inv.paidAt).slice(0, 7) === m.key).reduce((a, inv) => a + clientTotals(inv.draft).subtotal, 0)),
    }));

    // Owed to crew
    const { payables } = await payablesNow(ctx);
    const people = new Map<string, { amount: number; jobs: number }>();
    for (const p of payables) {
      const cur = people.get(p.payee) ?? { amount: 0, jobs: 0 };
      people.set(p.payee, { amount: round(cur.amount + p.amount), jobs: cur.jobs + 1 });
    }
    const owedPeople = [...people.entries()].map(([name, x]) => ({ name, ...x })).sort((a, b) => b.amount - a.amount);

    return {
      outstanding: { amount: total(receivables), count: receivables.length },
      overdue: { amount: total(overdue), count: overdue.length },
      ageing,
      collected: { thisMonth: total(inThis), lastMonth: total(inLast), count: inThis.length },
      payoutsDue: { amount: total(payables), people: people.size },
      attention,
      revenue,
      recentPayments: cash.slice(0, 6),
      owedPeople: owedPeople.slice(0, 6),
    };
  },
});
