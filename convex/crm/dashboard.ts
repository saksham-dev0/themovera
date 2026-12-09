import { v } from "convex/values";
import { query, type QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { requireStaff } from "./session";
import { computeQuote } from "./quoteMath";

/**
 * Role dashboards. `today` (Melbourne YYYY-MM-DD) and `now` come from the
 * browser — queries must not read the clock. Each reads a bounded window of
 * recent rows, which is plenty for a single-branch removalist.
 */

const DAY = 86_400_000;
const SLOT_ORDER = ["early", "morning", "midday", "afternoon", "evening"];
const OPEN = (s: string) => s !== "booked" && s !== "lost";

/** Melbourne-local YYYY-MM-DD for an epoch ms. */
function ymd(ms: number) {
  return new Date(ms).toLocaleDateString("en-CA", { timeZone: "Australia/Melbourne" });
}

/** YYYY-MM-DD plus n days (calendar arithmetic, timezone-free). */
function addDays(day: string, n: number) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function prevMonth(month: string) {
  const [y, m] = month.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

const bySlot = (a: Doc<"jobs">, b: Doc<"jobs">) =>
  SLOT_ORDER.indexOf(a.timeSlot) - SLOT_ORDER.indexOf(b.timeSlot) || (a.startTime ?? "").localeCompare(b.startTime ?? "");

async function resourceNames(ctx: QueryCtx) {
  const all = await ctx.db.query("resources").take(500);
  return { all, name: new Map(all.map((r) => [r._id, r.name])) };
}

/** Booked leads that have no live (non-cancelled) job yet. */
async function readyLeads(ctx: QueryCtx) {
  const booked = await ctx.db
    .query("quoteRequests")
    .withIndex("by_crmStatus", (q) => q.eq("crmStatus", "booked"))
    .order("desc")
    .take(300);
  const out: Doc<"quoteRequests">[] = [];
  for (const lead of booked) {
    const jobs = await ctx.db
      .query("jobs")
      .withIndex("by_leadId", (q) => q.eq("leadId", lead._id))
      .take(10);
    if (!jobs.some((j) => j.status !== "cancelled")) out.push(lead);
  }
  return out;
}

function jobCard(j: Doc<"jobs">, names: Map<Id<"resources">, string>) {
  return {
    _id: j._id,
    leadId: j.leadId,
    date: j.date,
    timeSlot: j.timeSlot,
    startTime: j.startTime ?? null,
    status: j.status,
    customerName: j.customerName,
    customerPhone: j.customerPhone,
    pickupAddress: j.pickupAddress,
    dropoffAddress: j.dropoffAddress,
    crewSize: j.crewSize,
    trucks: j.trucks,
    truckSize: j.truckSize ?? null,
    estimatedHours: j.estimatedHours,
    opsNotes: j.opsNotes ?? null,
    assignees: j.assigneeIds.map((id) => names.get(id) ?? "Removed"),
  };
}

// ─────────────────────────────── Admin: business overview ───────────────────────────────

export const overview = query({
  args: { token: v.string(), today: v.string(), weekEnd: v.string(), now: v.number() },
  handler: async (ctx, args) => {
    await requireStaff(ctx, args.token, ["admin"]);
    const leads = await ctx.db.query("quoteRequests").order("desc").take(1000);
    const jobs = await ctx.db
      .query("jobs")
      .withIndex("by_date", (q) => q.gte("date", args.today).lte("date", args.weekEnd))
      .take(500);
    const estimates = await ctx.db.query("estimates").order("desc").take(300);
    const staff = await ctx.db.query("staff").take(200);

    const month = args.today.slice(0, 7);
    const lastMonth = prevMonth(month);
    const statusCounts: Record<string, number> = {};
    const sourceCounts: Record<string, number> = {};
    const lostReasons: Record<string, number> = {};
    const team = new Map<string, { leads: number; booked: number; value: number; closed: number }>();
    let newToday = 0;
    let new7 = 0;
    let new30 = 0;
    let booked30 = 0;
    let closed30 = 0;
    let bookedValue30 = 0;
    let revenueMonth = 0;
    let revenueLastMonth = 0;
    let bookedMonth = 0;
    let overdueFollowUps = 0;
    let uncontacted = 0;
    let unownedOpen = 0;
    let pipelineValue = 0;
    let responseSum = 0;
    let responseN = 0;

    for (const l of leads) {
      const status = l.crmStatus ?? "new";
      statusCounts[status] = (statusCounts[status] ?? 0) + 1;
      const age = args.now - l._creationTime;
      if (age < DAY) newToday++;
      if (age < 7 * DAY) new7++;
      if (age < 30 * DAY) {
        new30++;
        const src = l.source ?? "website";
        sourceCounts[src] = (sourceCounts[src] ?? 0) + 1;
        if (status === "booked") {
          booked30++;
          bookedValue30 += l.estimatedValue ?? 0;
        }
        if (status === "booked" || status === "lost") closed30++;
        if (status === "lost") {
          const r = l.lostReason || "No reason given";
          lostReasons[r] = (lostReasons[r] ?? 0) + 1;
        }
        const key = l.ownerId ?? "none";
        const row = team.get(key) ?? { leads: 0, booked: 0, value: 0, closed: 0 };
        row.leads++;
        if (status === "booked") {
          row.booked++;
          row.value += l.estimatedValue ?? 0;
        }
        if (status === "booked" || status === "lost") row.closed++;
        team.set(key, row);
      }
      if (status === "booked") {
        const changed = ymd(l.statusChangedAt ?? l._creationTime).slice(0, 7);
        if (changed === month) {
          revenueMonth += l.estimatedValue ?? 0;
          bookedMonth++;
        } else if (changed === lastMonth) revenueLastMonth += l.estimatedValue ?? 0;
      }
      if (status === "new") uncontacted++;
      if (OPEN(status)) {
        pipelineValue += l.estimatedValue ?? 0;
        if (!l.ownerId) unownedOpen++;
        if (l.nextFollowUp && l.nextFollowUp < args.today) overdueFollowUps++;
      }
      if (l.firstContactAt) {
        responseSum += l.firstContactAt - l._creationTime;
        responseN++;
      }
    }

    const live = jobs.filter((j) => j.status !== "cancelled");
    const todayJobs = live.filter((j) => j.date === args.today).sort(bySlot);
    const openQuotes = estimates.filter((e) => e.status === "sent");
    const staffName = new Map(staff.map((s) => [s._id as string, s.name]));
    const ready = await readyLeads(ctx);

    return {
      newToday,
      new7,
      new30,
      uncontacted,
      unownedOpen,
      overdueFollowUps,
      pipelineValue,
      conversionRate: closed30 ? Math.round((booked30 / closed30) * 100) : null,
      booked30,
      bookedValue30,
      revenueMonth,
      revenueLastMonth,
      bookedMonth,
      avgResponseMins: responseN ? Math.round(responseSum / responseN / 60000) : null,
      statusCounts,
      sourceCounts,
      lostReasons: Object.entries(lostReasons).sort((a, b) => b[1] - a[1]),
      team: [...team.entries()]
        .map(([id, r]) => ({
          id,
          name: id === "none" ? "Unassigned" : (staffName.get(id) ?? "Former staff"),
          ...r,
          winRate: r.closed ? Math.round((r.booked / r.closed) * 100) : null,
        }))
        .sort((a, b) => b.value - a.value || b.booked - a.booked),
      readyToSchedule: ready.length,
      jobsToday: todayJobs.length,
      jobsWeek: live.length,
      unassignedJobs: live.filter((j) => j.status === "unassigned" || j.assigneeIds.length === 0).length,
      openQuotes: openQuotes.length,
      openQuotesValue: openQuotes.reduce((s, e) => s + computeQuote(e).total, 0),
      activeStaff: staff.filter((s) => s.active).length,
      todayJobs: todayJobs.map((j) => ({
        _id: j._id,
        customerName: j.customerName,
        timeSlot: j.timeSlot,
        status: j.status,
        pickupAddress: j.pickupAddress,
        assignees: j.assigneeIds.length,
      })),
      recentLeads: leads.slice(0, 6).map((l) => ({
        _id: l._id,
        name: l.name,
        movingFrom: l.movingFrom,
        status: l.crmStatus ?? "new",
        _creationTime: l._creationTime,
      })),
    };
  },
});

// ─────────────────────────────── Sales desk ───────────────────────────────

/**
 * A salesperson's day: their follow-ups, new leads to claim, quotes to chase,
 * their customers moving soon and crew availability for selling dates.
 * Sales staff see their own leads (plus unclaimed ones); admins see everyone's.
 */
export const sales = query({
  args: { token: v.string(), today: v.string(), now: v.number() },
  handler: async (ctx, args) => {
    const me = await requireStaff(ctx, args.token, ["sales"]);
    const all = me.role === "admin";
    const mine = (l: Doc<"quoteRequests">) => all || l.ownerId === me._id;

    const leads = await ctx.db.query("quoteRequests").order("desc").take(1000);
    const month = args.today.slice(0, 7);
    const statusCounts: Record<string, number> = {};
    let open = 0;
    let pipelineValue = 0;
    let dueToday = 0;
    let overdue = 0;
    let bookedMonth = 0;
    let bookedMonthValue = 0;
    let booked30 = 0;
    let closed30 = 0;
    let responseSum = 0;
    let responseN = 0;
    const followUps: Doc<"quoteRequests">[] = [];
    const fresh: Doc<"quoteRequests">[] = [];

    for (const l of leads) {
      const status = l.crmStatus ?? "new";
      if (status === "new" && (!l.ownerId || mine(l))) fresh.push(l);
      if (!mine(l)) continue;
      statusCounts[status] = (statusCounts[status] ?? 0) + 1;
      if (OPEN(status)) {
        open++;
        pipelineValue += l.estimatedValue ?? 0;
        if (l.nextFollowUp && l.nextFollowUp <= args.today) {
          followUps.push(l);
          if (l.nextFollowUp === args.today) dueToday++;
          else overdue++;
        }
      }
      if (status === "booked" && ymd(l.statusChangedAt ?? l._creationTime).slice(0, 7) === month) {
        bookedMonth++;
        bookedMonthValue += l.estimatedValue ?? 0;
      }
      if (args.now - l._creationTime < 30 * DAY) {
        if (status === "booked") booked30++;
        if (status === "booked" || status === "lost") closed30++;
        if (l.firstContactAt) {
          responseSum += l.firstContactAt - l._creationTime;
          responseN++;
        }
      }
    }

    // Quotes waiting on the customer.
    const sent = await ctx.db
      .query("estimates")
      .withIndex("by_status", (q) => q.eq("status", "sent"))
      .take(200);
    const chase = [];
    for (const e of sent) {
      const lead = await ctx.db.get("quoteRequests", e.leadId);
      if (!all && e.createdBy !== me._id && lead?.ownerId !== me._id) continue;
      chase.push({
        _id: e._id,
        leadId: e.leadId,
        number: e.number,
        customerName: e.moveInfo.customerName,
        phone: lead?.phone ?? e.moveInfo.phone ?? "",
        moveDate: e.moveInfo.moveDate,
        total: computeQuote(e).total,
        sentAt: e.sentAt ?? e._creationTime,
      });
    }
    chase.sort((a, b) => a.sentAt - b.sentAt);

    // Next 14 days: my customers' moves + how busy each day is.
    const horizon = addDays(args.today, 13);
    const jobs = await ctx.db
      .query("jobs")
      .withIndex("by_date", (q) => q.gte("date", args.today).lte("date", horizon))
      .take(1000);
    const live = jobs.filter((j) => j.status !== "cancelled");
    const resources = await ctx.db
      .query("resources")
      .withIndex("by_active", (q) => q.eq("active", true))
      .take(500);
    const capacity = Math.max(1, resources.filter((r) => r.kind !== "crew").length || resources.length);
    const days = Array.from({ length: 14 }, (_, i) => addDays(args.today, i)).map((date) => {
      const dayJobs = live.filter((j) => j.date === date);
      return { date, jobs: dayJobs.length, crews: new Set(dayJobs.flatMap((j) => j.assigneeIds)).size };
    });
    const upcoming = [];
    for (const j of live.filter((j) => j.date <= addDays(args.today, 6)).sort((a, b) => a.date.localeCompare(b.date) || bySlot(a, b))) {
      if (!all) {
        const lead = await ctx.db.get("quoteRequests", j.leadId);
        if (lead?.ownerId !== me._id) continue;
      }
      upcoming.push({ _id: j._id, leadId: j.leadId, date: j.date, timeSlot: j.timeSlot, status: j.status, customerName: j.customerName, pickupAddress: j.pickupAddress });
      if (upcoming.length >= 8) break;
    }

    const lite = (l: Doc<"quoteRequests">) => ({
      _id: l._id,
      _creationTime: l._creationTime,
      reference: l.reference ?? null,
      name: l.name,
      phone: l.phone,
      movingFrom: l.movingFrom,
      moveDate: l.moveDate,
      status: l.crmStatus ?? "new",
      ownerId: l.ownerId ?? null,
      nextFollowUp: l.nextFollowUp ?? null,
      estimatedValue: l.estimatedValue ?? null,
    });

    return {
      scope: all ? ("all" as const) : ("mine" as const),
      open,
      pipelineValue,
      dueToday,
      overdue,
      bookedMonth,
      bookedMonthValue,
      winRate: closed30 ? Math.round((booked30 / closed30) * 100) : null,
      avgResponseMins: responseN ? Math.round(responseSum / responseN / 60000) : null,
      statusCounts,
      followUps: followUps
        .sort((a, b) => (a.nextFollowUp ?? "").localeCompare(b.nextFollowUp ?? ""))
        .slice(0, 10)
        .map(lite),
      newLeads: fresh.length,
      fresh: fresh.slice(0, 8).map(lite),
      quotesOut: chase.length,
      quotesOutValue: chase.reduce((s, q) => s + q.total, 0),
      chase: chase.slice(0, 8),
      upcoming,
      availability: { capacity, days },
    };
  },
});

// ─────────────────────────────── Operations desk ───────────────────────────────

/**
 * Dispatch view: today's run sheet, jobs needing crew, booked moves waiting to
 * be scheduled, jobs to close out, crew on/off today and the week's load.
 */
export const operations = query({
  args: { token: v.string(), today: v.string() },
  handler: async (ctx, args) => {
    await requireStaff(ctx, args.token, ["operations"]);
    const from = addDays(args.today, -7);
    const to = addDays(args.today, 13);
    const jobs = await ctx.db
      .query("jobs")
      .withIndex("by_date", (q) => q.gte("date", from).lte("date", to))
      .take(1000);
    const live = jobs.filter((j) => j.status !== "cancelled");
    const { all: resources, name } = await resourceNames(ctx);
    const active = resources.filter((r) => r.active);

    const today = live.filter((j) => j.date === args.today).sort(bySlot);
    const next7End = addDays(args.today, 6);
    const week = live.filter((j) => j.date >= args.today && j.date <= next7End);
    const needsCrew = week
      .filter((j) => j.assigneeIds.length === 0 || j.status === "unassigned")
      .sort((a, b) => a.date.localeCompare(b.date) || bySlot(a, b));
    const closeOut = live
      .filter((j) => j.date < args.today && j.status !== "completed")
      .sort((a, b) => a.date.localeCompare(b.date));
    const unconfirmed = week.filter((j) => j.status === "assigned" && j.date <= addDays(args.today, 2));

    const busyToday = new Map<Id<"resources">, number>();
    for (const j of today) for (const id of j.assigneeIds) busyToday.set(id, (busyToday.get(id) ?? 0) + 1);

    const ready = await readyLeads(ctx);

    return {
      jobsToday: today.length,
      inProgress: today.filter((j) => j.status === "in_progress").length,
      completedToday: today.filter((j) => j.status === "completed").length,
      jobsWeek: week.length,
      trucksToday: today.reduce((s, j) => s + j.trucks, 0),
      crewToday: today.reduce((s, j) => s + j.crewSize, 0),
      hoursToday: today.reduce((s, j) => s + j.estimatedHours, 0),
      today: today.map((j) => jobCard(j, name)),
      needsCrew: needsCrew.slice(0, 10).map((j) => jobCard(j, name)),
      needsCrewCount: needsCrew.length,
      unconfirmed: unconfirmed.slice(0, 10).map((j) => jobCard(j, name)),
      closeOut: closeOut.slice(0, 10).map((j) => jobCard(j, name)),
      closeOutCount: closeOut.length,
      ready: ready.slice(0, 8).map((l) => ({
        _id: l._id,
        name: l.name,
        phone: l.phone,
        moveDate: l.moveDate,
        movingFrom: l.movingFrom,
        movingTo: l.movingTo ?? "",
      })),
      readyCount: ready.length,
      crew: active
        .map((r) => ({ _id: r._id, name: r.name, kind: r.kind, phone: r.phone, jobs: busyToday.get(r._id) ?? 0 }))
        .sort((a, b) => b.jobs - a.jobs || a.name.localeCompare(b.name)),
      load: Array.from({ length: 7 }, (_, i) => addDays(args.today, i)).map((date) => {
        const d = week.filter((j) => j.date === date);
        return {
          date,
          jobs: d.length,
          unassigned: d.filter((j) => j.assigneeIds.length === 0).length,
          trucks: d.reduce((s, j) => s + j.trucks, 0),
        };
      }),
      activeResources: active.length,
    };
  },
});
