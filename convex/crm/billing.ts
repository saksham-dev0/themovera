import { ConvexError, v } from "convex/values";
import { mutation, query, type MutationCtx, type QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { invoiceExpense, invoiceLine, invoicePayment, invoiceTimesheet, payoutDeduction } from "../schema";
import { num, requireStaff, requireStaffMutation, text } from "./session";
import { CALL_OUT_HOURS, MINIMUM_HOURS, computeQuote, standardHourlyRate } from "./quoteMath";
import { computeInvoice, payoutNet, reimbursementsFor, validTime, type InvoiceData } from "./invoiceMath";

/**
 * Job close-out: operations records what happened on the day (start/finish,
 * breaks, call-out, expenses), the sub-contractors' quotes for the job, and
 * issues the customer invoice. Issuing turns sub-contractor quotes into
 * approved payouts in Accounts.
 */

const MAX_LINES = 40;
const MAX_EXPENSES = 30;
const MAX_PAYMENTS = 30;
const MAX_DEDUCTIONS = 20;

/** The live (non-void) invoice for a job, newest first. */
async function liveInvoice(ctx: QueryCtx, jobId: Id<"jobs">) {
  const rows = await ctx.db
    .query("invoices")
    .withIndex("by_jobId", (q) => q.eq("jobId", jobId))
    .order("desc")
    .take(20);
  return rows.find((r) => r.status !== "void") ?? null;
}

async function jobPayouts(ctx: QueryCtx, jobId: Id<"jobs">) {
  const rows = await ctx.db
    .query("payouts")
    .withIndex("by_jobId", (q) => q.eq("jobId", jobId))
    .take(50);
  return rows.filter((r) => r.status !== "void");
}

function addHours(hhmm: string, hours: number) {
  if (!validTime(hhmm)) return "";
  const [h, m] = hhmm.split(":").map(Number);
  const total = (h * 60 + m + Math.round(hours * 60)) % (24 * 60);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

const SLOT_START: Record<string, string> = { early: "06:00", morning: "08:00", midday: "11:00", afternoon: "13:00", evening: "16:00" };

/** Invoice defaults for a job: rates and fees from its accepted quote, times from the schedule. */
async function defaultsFor(ctx: QueryCtx, job: Doc<"jobs">) {
  const estimate = job.estimateId
    ? await ctx.db.get("estimates", job.estimateId)
    : await ctx.db
        .query("estimates")
        .withIndex("by_leadId", (q) => q.eq("leadId", job.leadId))
        .order("desc")
        .first();
  const start = job.startTime ?? SLOT_START[job.timeSlot] ?? "08:00";
  const lines: { name: string; qty: number; unitPrice: number }[] = [];
  if (estimate) {
    const l = estimate.labour;
    if (l.packingHours > 0) lines.push({ name: "Packing service (hrs)", qty: l.packingHours, unitPrice: l.packingRate });
    if (l.stairFee > 0) lines.push({ name: "Stairs handling", qty: 1, unitPrice: l.stairFee });
    if (l.heavyItemFee > 0) lines.push({ name: "Heavy / special item handling", qty: 1, unitPrice: l.heavyItemFee });
    for (const m of estimate.materials) lines.push({ ...m });
    for (const f of estimate.quotation.extraFees) lines.push({ ...f });
  }
  const q = estimate?.quotation;
  const data: InvoiceData & { dueDays: number; notes: string } = {
    pricingType: q?.pricingType ?? "hourly",
    hourlyRate: estimate?.labour.hourlyRate ?? standardHourlyRate(job.truckSize ?? "", job.crewSize, job.trucks),
    fixedPrice: q?.fixedPrice ?? 0,
    timesheet: {
      startTime: start,
      finishTime: addHours(start, job.estimatedHours),
      breakMinutes: 0,
      callOutHours: estimate?.labour.travelHours ?? CALL_OUT_HOURS,
      minimumHours: estimate?.labour.minimumHours ?? MINIMUM_HOURS,
    },
    calloutFee: q?.movingFee ?? 0,
    fuelLevy: q?.fuelLevy ?? 0,
    lines: lines.slice(0, MAX_LINES),
    expenses: [],
    discount: q && q.discountType === "amount" ? q.discount : 0,
    includeGst: q?.includeGst ?? true,
    payments: [],
    dueDays: 7,
    notes: "",
  };
  return { data, estimate };
}

// ─────────────────────────────── Queries ───────────────────────────────

/** Everything the job-sheet page needs. */
export const jobSheet = query({
  args: { token: v.string(), jobId: v.id("jobs") },
  handler: async (ctx, args) => {
    await requireStaff(ctx, args.token, ["operations"]);
    const job = await ctx.db.get("jobs", args.jobId);
    if (!job) return null;
    const lead = await ctx.db.get("quoteRequests", job.leadId);
    const invoice = await liveInvoice(ctx, job._id);
    const { data, estimate } = await defaultsFor(ctx, job);
    const payouts = await jobPayouts(ctx, job._id);
    const assignees = [];
    const ids = new Set<Id<"resources">>([...job.assigneeIds, ...payouts.flatMap((p) => (p.resourceId ? [p.resourceId] : []))]);
    for (const id of ids) {
      const r = await ctx.db.get("resources", id);
      if (r) assignees.push({ _id: r._id, name: r.name, kind: r.kind, phone: r.phone, hourlyCost: r.hourlyCost ?? 0, onJob: job.assigneeIds.includes(id) });
    }
    return {
      job,
      lead: lead
        ? { _id: lead._id, name: lead.name, email: lead.email, phone: lead.phone, reference: lead.reference ?? null }
        : null,
      invoice,
      defaults: data,
      estimate: estimate
        ? { _id: estimate._id, number: estimate.number, status: estimate.status, total: computeQuote(estimate).total, deposit: computeQuote(estimate).deposit }
        : null,
      assignees,
      payouts,
    };
  },
});

/** Jobs from the last 60 days that are done (or past) but not invoiced yet. */
export const jobsToInvoice = query({
  args: { token: v.string(), today: v.string() },
  handler: async (ctx, args) => {
    await requireStaff(ctx, args.token, ["operations"]);
    const from = new Date(`${args.today}T12:00:00Z`);
    from.setUTCDate(from.getUTCDate() - 60);
    const jobs = await ctx.db
      .query("jobs")
      .withIndex("by_date", (q) => q.gte("date", from.toISOString().slice(0, 10)).lte("date", args.today))
      .order("desc")
      .take(500);
    const out = [];
    for (const j of jobs) {
      if (j.status === "cancelled") continue;
      const inv = await liveInvoice(ctx, j._id);
      if (inv && inv.status !== "draft") continue;
      out.push({
        _id: j._id,
        date: j.date,
        timeSlot: j.timeSlot,
        status: j.status,
        customerName: j.customerName,
        pickupAddress: j.pickupAddress,
        assignees: j.assigneeIds.length,
        draftNumber: inv?.number ?? null,
      });
    }
    return out;
  },
});

export const listInvoices = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    await requireStaff(ctx, args.token, ["operations"]);
    const rows = await ctx.db.query("invoices").order("desc").take(500);
    return rows.map((i) => {
      const t = computeInvoice(i);
      return {
        _id: i._id,
        jobId: i.jobId,
        leadId: i.leadId,
        number: i.number,
        status: i.status,
        customerName: i.customerName,
        jobDate: i.jobDate,
        issuedAt: i.issuedAt ?? null,
        paidAt: i.paidAt ?? null,
        dueDays: i.dueDays,
        total: t.total,
        paid: t.paid,
        balance: t.balance,
        billableHours: t.billableHours,
      };
    });
  },
});

// ─────────────────────────────── Mutations ───────────────────────────────

const invoiceFields = {
  customerEmail: v.string(),
  pricingType: v.union(v.literal("hourly"), v.literal("fixed")),
  hourlyRate: v.number(),
  fixedPrice: v.number(),
  timesheet: invoiceTimesheet,
  calloutFee: v.number(),
  fuelLevy: v.number(),
  lines: v.array(invoiceLine),
  expenses: v.array(invoiceExpense),
  discount: v.number(),
  includeGst: v.boolean(),
  payments: v.array(invoicePayment),
  dueDays: v.number(),
  notes: v.string(),
};

type InvoiceInput = {
  customerEmail: string;
  pricingType: "hourly" | "fixed";
  hourlyRate: number;
  fixedPrice: number;
  timesheet: Doc<"invoices">["timesheet"];
  calloutFee: number;
  fuelLevy: number;
  lines: Doc<"invoices">["lines"];
  expenses: Doc<"invoices">["expenses"];
  discount: number;
  includeGst: boolean;
  payments: Doc<"invoices">["payments"];
  dueDays: number;
  notes: string;
};

function cleanInvoice(f: InvoiceInput) {
  if (f.lines.length > MAX_LINES) throw new ConvexError(`At most ${MAX_LINES} invoice lines.`);
  if (f.expenses.length > MAX_EXPENSES) throw new ConvexError(`At most ${MAX_EXPENSES} expenses.`);
  if (f.payments.length > MAX_PAYMENTS) throw new ConvexError(`At most ${MAX_PAYMENTS} payments.`);
  const ts = f.timesheet;
  return {
    customerEmail: text(f.customerEmail, 200),
    pricingType: f.pricingType,
    hourlyRate: num(f.hourlyRate, 0, 10_000),
    fixedPrice: num(f.fixedPrice, 0, 1_000_000),
    timesheet: {
      startTime: validTime(ts.startTime) ? ts.startTime : "",
      finishTime: validTime(ts.finishTime) ? ts.finishTime : "",
      breakMinutes: num(Math.round(ts.breakMinutes), 0, 600),
      callOutHours: num(ts.callOutHours, 0, 12),
      minimumHours: num(ts.minimumHours, 0, 24),
    },
    calloutFee: num(f.calloutFee, 0, 100_000),
    fuelLevy: num(f.fuelLevy, 0, 100_000),
    lines: f.lines
      .map((l) => ({ name: text(l.name, 120), qty: num(l.qty, 0, 10_000), unitPrice: num(l.unitPrice, -100_000, 100_000) }))
      .filter((l) => l.name || l.qty * l.unitPrice),
    expenses: f.expenses
      .map((e) => ({
        name: text(e.name, 120),
        amount: num(e.amount, 0, 100_000),
        recharge: e.recharge,
        ...(e.paidByResourceId ? { paidByResourceId: e.paidByResourceId } : {}),
      }))
      .filter((e) => e.name || e.amount),
    discount: num(f.discount, 0, 1_000_000),
    includeGst: f.includeGst,
    payments: f.payments
      .map((p) => ({
        date: /^\d{4}-\d{2}-\d{2}$/.test(p.date) ? p.date : "",
        amount: num(p.amount, -1_000_000, 1_000_000),
        method: text(p.method, 40),
        note: text(p.note, 200),
      }))
      .filter((p) => p.amount !== 0),
    dueDays: num(Math.round(f.dueDays), 0, 120),
    notes: text(f.notes, 3000),
  };
}

async function nextInvoiceNumber(ctx: MutationCtx) {
  const counter = await ctx.db
    .query("counters")
    .withIndex("by_name", (q) => q.eq("name", "invoiceNumber"))
    .unique();
  if (counter) {
    await ctx.db.patch("counters", counter._id, { value: counter.value + 1 });
    return counter.value + 1;
  }
  await ctx.db.insert("counters", { name: "invoiceNumber", value: 5001 });
  return 5001;
}

async function log(ctx: MutationCtx, leadId: Id<"quoteRequests">, staffId: Id<"staff">, body: string) {
  await ctx.db.insert("leadActivities", { leadId, staffId, kind: "system", body });
}

/** Save the job sheet as a draft invoice (creates it on first save). */
export const saveInvoice = mutation({
  args: { token: v.string(), jobId: v.id("jobs"), ...invoiceFields },
  returns: v.id("invoices"),
  handler: async (ctx, args) => {
    const me = await requireStaffMutation(ctx, args.token, ["operations"]);
    const job = await ctx.db.get("jobs", args.jobId);
    if (!job) throw new ConvexError("Job not found.");
    const clean = cleanInvoice(args);
    const existing = await liveInvoice(ctx, job._id);
    if (existing) {
      if (existing.status !== "draft") throw new ConvexError("This invoice is already issued. Reopen it to make changes.");
      await ctx.db.patch("invoices", existing._id, { ...clean, updatedBy: me._id });
      await syncReimbursements(ctx, job._id, clean.expenses);
      return existing._id;
    }
    const lead = await ctx.db.get("quoteRequests", job.leadId);
    const number = await nextInvoiceNumber(ctx);
    const id = await ctx.db.insert("invoices", {
      ...clean,
      jobId: job._id,
      leadId: job.leadId,
      number,
      status: "draft",
      customerName: job.customerName,
      customerPhone: job.customerPhone,
      customerEmail: clean.customerEmail || lead?.email || "",
      pickupAddress: job.pickupAddress,
      dropoffAddress: job.dropoffAddress,
      jobDate: job.date,
      crewSize: job.crewSize,
      trucks: job.trucks,
      truckSize: job.truckSize ?? "",
      createdBy: me._id,
      updatedBy: me._id,
    });
    await syncReimbursements(ctx, job._id, clean.expenses);
    await log(ctx, job.leadId, me._id, `Invoice INV-${number} drafted`);
    return id;
  },
});

/** Keep each unpaid job payout's reimbursements in step with the expenses its payee paid. */
async function syncReimbursements(ctx: MutationCtx, jobId: Id<"jobs">, expenses: Doc<"invoices">["expenses"]) {
  for (const p of await jobPayouts(ctx, jobId)) {
    if (p.status === "paid" || !p.resourceId) continue;
    const reimbursements = reimbursementsFor(expenses, p.resourceId);
    if (reimbursements !== p.reimbursements) {
      await ctx.db.patch("payouts", p._id, { reimbursements, net: payoutNet({ ...p, reimbursements }) });
    }
  }
}

const subQuote = v.object({
  resourceId: v.id("resources"),
  rateType: v.union(v.literal("hourly"), v.literal("fixed")),
  rate: v.number(),
  quotedHours: v.number(),
  actualHours: v.optional(v.number()),
  deductions: v.array(payoutDeduction),
  notes: v.string(),
});

/**
 * Sub-contractor / crew quotes for a job — what each payee will charge us.
 * Paid rows are left alone; rows for payees no longer listed are voided.
 */
export const saveSubQuotes = mutation({
  args: { token: v.string(), jobId: v.id("jobs"), quotes: v.array(subQuote) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireStaffMutation(ctx, args.token, ["operations"]);
    const job = await ctx.db.get("jobs", args.jobId);
    if (!job) throw new ConvexError("Job not found.");
    if (args.quotes.length > 20) throw new ConvexError("Too many payees.");
    const invoice = await liveInvoice(ctx, job._id);
    const existing = await jobPayouts(ctx, job._id);
    const seen = new Set<string>();
    for (const q of args.quotes) {
      if (seen.has(q.resourceId)) continue;
      seen.add(q.resourceId);
      if (q.deductions.length > MAX_DEDUCTIONS) throw new ConvexError(`At most ${MAX_DEDUCTIONS} deductions per payee.`);
      const r = await ctx.db.get("resources", q.resourceId);
      if (!r) continue;
      const row = existing.find((p) => p.resourceId === q.resourceId);
      if (row?.status === "paid") continue;
      const clean = {
        rateType: q.rateType,
        rate: num(q.rate, 0, 1_000_000),
        quotedHours: num(q.quotedHours, 0, 48),
        actualHours: q.actualHours === undefined ? undefined : num(q.actualHours, 0, 48),
        deductions: q.deductions
          .map((d) => ({ reason: text(d.reason, 120), amount: num(d.amount, 0, 100_000) }))
          .filter((d) => d.amount > 0),
        reimbursements: reimbursementsFor(invoice?.expenses ?? [], q.resourceId),
      };
      const net = payoutNet(clean);
      const description = text(q.notes, 300) || `${job.customerName} · ${job.date}`;
      if (row) {
        await ctx.db.patch("payouts", row._id, { ...clean, net, description, payeeName: r.name });
      } else {
        const { actualHours, ...rest } = clean;
        await ctx.db.insert("payouts", {
          ...rest,
          ...(actualHours === undefined ? {} : { actualHours }),
          type: "job",
          resourceId: r._id,
          payeeName: r.name,
          jobId: job._id,
          date: job.date,
          description,
          category: "Job",
          net,
          status: invoice && invoice.status !== "draft" ? "approved" : "quoted",
          createdBy: me._id,
        });
      }
    }
    for (const p of existing) {
      if (p.resourceId && !seen.has(p.resourceId) && p.status !== "paid") await ctx.db.patch("payouts", p._id, { status: "void" });
    }
    return null;
  },
});

/**
 * Issue the invoice: locks it, completes the job, and approves every
 * sub-contractor payout for the job using the actual billable hours.
 */
export const issueInvoice = mutation({
  args: { token: v.string(), invoiceId: v.id("invoices") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireStaffMutation(ctx, args.token, ["operations"]);
    const inv = await ctx.db.get("invoices", args.invoiceId);
    if (!inv) throw new ConvexError("Invoice not found.");
    if (inv.status !== "draft") throw new ConvexError("Only draft invoices can be issued.");
    const t = computeInvoice(inv);
    if (inv.pricingType === "hourly" && t.elapsedHours <= 0) throw new ConvexError("Enter the crew's start and finish times first.");
    if (t.total <= 0) throw new ConvexError("The invoice total is $0.");
    const now = Date.now();
    const paid = t.balance <= 0;
    await ctx.db.patch("invoices", inv._id, { status: paid ? "paid" : "issued", issuedAt: now, ...(paid ? { paidAt: now } : {}), updatedBy: me._id });

    const job = await ctx.db.get("jobs", inv.jobId);
    if (job && job.status !== "completed") await ctx.db.patch("jobs", job._id, { status: "completed" });

    // Every assignee gets a payout row; missing quotes fall back to their cost rate.
    const existing = await jobPayouts(ctx, inv.jobId);
    if (job) {
      for (const rid of job.assigneeIds) {
        if (existing.some((p) => p.resourceId === rid)) continue;
        const r = await ctx.db.get("resources", rid);
        if (!r) continue;
        const row = {
          rateType: "hourly" as const,
          rate: r.hourlyCost ?? 0,
          quotedHours: job.estimatedHours,
          reimbursements: reimbursementsFor(inv.expenses, rid),
          deductions: [],
        };
        await ctx.db.insert("payouts", {
          ...row,
          type: "job",
          resourceId: rid,
          payeeName: r.name,
          jobId: job._id,
          date: job.date,
          description: `${job.customerName} · ${job.date}`,
          category: "Job",
          net: payoutNet(row),
          status: "quoted",
          createdBy: me._id,
        });
      }
    }
    for (const p of await jobPayouts(ctx, inv.jobId)) {
      if (p.status !== "quoted") continue;
      const actualHours = p.actualHours ?? (p.rateType === "hourly" ? t.billableHours : undefined);
      const next = { ...p, actualHours, reimbursements: p.resourceId ? reimbursementsFor(inv.expenses, p.resourceId) : p.reimbursements };
      await ctx.db.patch("payouts", p._id, {
        status: "approved",
        actualHours,
        reimbursements: next.reimbursements,
        net: payoutNet(next),
      });
    }
    await log(ctx, inv.leadId, me._id, `Invoice INV-${inv.number} issued · ${t.total.toFixed(2)} (${t.billableHours} billable hrs)`);
    return null;
  },
});

/** Back to draft for corrections; approved (unpaid) payouts return to quoted. */
export const reopenInvoice = mutation({
  args: { token: v.string(), invoiceId: v.id("invoices") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireStaffMutation(ctx, args.token, ["operations"]);
    const inv = await ctx.db.get("invoices", args.invoiceId);
    if (!inv) throw new ConvexError("Invoice not found.");
    if (inv.status !== "issued" && inv.status !== "paid") throw new ConvexError("Only issued invoices can be reopened.");
    await ctx.db.patch("invoices", inv._id, { status: "draft", paidAt: undefined, updatedBy: me._id });
    for (const p of await jobPayouts(ctx, inv.jobId)) {
      if (p.status === "approved") await ctx.db.patch("payouts", p._id, { status: "quoted" });
    }
    await log(ctx, inv.leadId, me._id, `Invoice INV-${inv.number} reopened for changes`);
    return null;
  },
});

export const voidInvoice = mutation({
  args: { token: v.string(), invoiceId: v.id("invoices") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireStaffMutation(ctx, args.token, ["operations"]);
    const inv = await ctx.db.get("invoices", args.invoiceId);
    if (!inv) throw new ConvexError("Invoice not found.");
    if (inv.status === "void") return null;
    await ctx.db.patch("invoices", inv._id, { status: "void", updatedBy: me._id });
    for (const p of await jobPayouts(ctx, inv.jobId)) {
      if (p.status === "approved") await ctx.db.patch("payouts", p._id, { status: "quoted" });
    }
    await log(ctx, inv.leadId, me._id, `Invoice INV-${inv.number} voided`);
    return null;
  },
});

/** Record a customer payment (deposit, card, transfer…) against an invoice. */
export const recordPayment = mutation({
  args: { token: v.string(), invoiceId: v.id("invoices"), payment: invoicePayment },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireStaffMutation(ctx, args.token, ["operations"]);
    const inv = await ctx.db.get("invoices", args.invoiceId);
    if (!inv) throw new ConvexError("Invoice not found.");
    if (inv.status === "void") throw new ConvexError("This invoice is void.");
    if (inv.payments.length >= MAX_PAYMENTS) throw new ConvexError("Too many payments on one invoice.");
    const amount = num(args.payment.amount, -1_000_000, 1_000_000);
    if (!amount) throw new ConvexError("Enter an amount.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(args.payment.date)) throw new ConvexError("Pick the payment date.");
    const payments = [...inv.payments, { date: args.payment.date, amount, method: text(args.payment.method, 40), note: text(args.payment.note, 200) }];
    const t = computeInvoice({ ...inv, payments });
    const settle = inv.status === "issued" && t.balance <= 0;
    const unsettle = inv.status === "paid" && t.balance > 0;
    await ctx.db.patch("invoices", inv._id, {
      payments,
      updatedBy: me._id,
      ...(settle ? { status: "paid" as const, paidAt: Date.now() } : {}),
      ...(unsettle ? { status: "issued" as const, paidAt: undefined } : {}),
    });
    await log(ctx, inv.leadId, me._id, `Payment ${amount.toFixed(2)} (${args.payment.method || "—"}) on INV-${inv.number}${settle ? " · paid in full" : ""}`);
    return null;
  },
});
