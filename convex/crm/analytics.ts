import { v } from "convex/values";
import { query } from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import { requireStaff } from "./session";
import { computeInvoice } from "./invoiceMath";
import { computeQuote } from "./quoteMath";

/**
 * Team performance for the admin's Team › Analytics tab: per person, how many
 * leads they worked, closed (won / lost), the value they booked, what was
 * invoiced and collected on their customers, their activity and commission.
 * Range is inclusive YYYY-MM-DD in Melbourne time, passed from the browser.
 */

function ymd(ms: number) {
  return new Date(ms).toLocaleDateString("en-CA", { timeZone: "Australia/Melbourne" });
}

function monthsBack(to: string, n: number) {
  const [y, m] = to.split("-").map(Number);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (n - 1 - i), 1));
    return d.toISOString().slice(0, 7);
  });
}

type Row = {
  staffId: string;
  name: string;
  role: string;
  active: boolean;
  commissionRate: number;
  assigned: number;
  contacted: number;
  responseSum: number;
  responseN: number;
  won: number;
  lost: number;
  wonValue: number;
  openLeads: number;
  openValue: number;
  quotesSent: number;
  quotesAccepted: number;
  quotesDeclined: number;
  quotedValue: number;
  calls: number;
  emails: number;
  sms: number;
  notes: number;
  invoiced: number;
  invoicedCount: number;
  collected: number;
  jobsScheduled: number;
  invoicesIssued: number;
  invoicesIssuedValue: number;
  lostReasons: Record<string, number>;
  trend: Record<string, number>;
};

export const team = query({
  args: { token: v.string(), from: v.string(), to: v.string() },
  handler: async (ctx, args) => {
    await requireStaff(ctx, args.token, ["admin"]);
    const inRange = (day: string) => day >= args.from && day <= args.to;
    const months = monthsBack(args.to, 6);

    const [staff, leads, estimates, invoices, jobs, activities] = await Promise.all([
      ctx.db.query("staff").take(200),
      ctx.db.query("quoteRequests").order("desc").take(3000),
      ctx.db.query("estimates").order("desc").take(1500),
      ctx.db.query("invoices").order("desc").take(1500),
      ctx.db.query("jobs").withIndex("by_date", (q) => q.gte("date", args.from).lte("date", args.to)).take(1500),
      ctx.db.query("leadActivities").order("desc").take(6000),
    ]);

    const rows = new Map<string, Row>();
    const row = (id: string): Row => {
      let r = rows.get(id);
      if (!r) {
        const s = staff.find((x) => x._id === id);
        r = {
          staffId: id,
          name: s?.name ?? (id === "none" ? "Unassigned" : "Former staff"),
          role: s?.role ?? "—",
          active: s?.active ?? false,
          commissionRate: s?.commissionRate ?? 0,
          assigned: 0,
          contacted: 0,
          responseSum: 0,
          responseN: 0,
          won: 0,
          lost: 0,
          wonValue: 0,
          openLeads: 0,
          openValue: 0,
          quotesSent: 0,
          quotesAccepted: 0,
          quotesDeclined: 0,
          quotedValue: 0,
          calls: 0,
          emails: 0,
          sms: 0,
          notes: 0,
          invoiced: 0,
          invoicedCount: 0,
          collected: 0,
          jobsScheduled: 0,
          invoicesIssued: 0,
          invoicesIssuedValue: 0,
          lostReasons: {},
          trend: Object.fromEntries(months.map((m) => [m, 0])),
        };
        rows.set(id, r);
      }
      return r;
    };
    for (const s of staff) row(s._id);

    const ownerOf = new Map<Id<"quoteRequests">, string>();
    for (const l of leads) {
      const owner = l.ownerId ?? "none";
      ownerOf.set(l._id, owner);
      const r = row(owner);
      const status = l.crmStatus ?? "new";
      if (inRange(ymd(l._creationTime))) {
        r.assigned++;
        if (l.firstContactAt) {
          r.contacted++;
          r.responseSum += l.firstContactAt - l._creationTime;
          r.responseN++;
        }
      }
      const closedDay = ymd(l.statusChangedAt ?? l._creationTime);
      if (status === "booked") {
        if (inRange(closedDay)) {
          r.won++;
          r.wonValue += l.estimatedValue ?? 0;
        }
        if (closedDay.slice(0, 7) in r.trend) r.trend[closedDay.slice(0, 7)] += l.estimatedValue ?? 0;
      } else if (status === "lost") {
        if (inRange(closedDay)) {
          r.lost++;
          const reason = l.lostReason || "No reason given";
          r.lostReasons[reason] = (r.lostReasons[reason] ?? 0) + 1;
        }
      } else {
        r.openLeads++;
        r.openValue += l.estimatedValue ?? 0;
      }
    }

    for (const e of estimates) {
      if (!e.createdBy) continue;
      const sentDay = e.sentAt ? ymd(e.sentAt) : e.status !== "draft" ? ymd(e._creationTime) : null;
      if (!sentDay || !inRange(sentDay)) continue;
      const r = row(e.createdBy);
      r.quotesSent++;
      r.quotedValue += computeQuote(e).total;
      if (e.status === "accepted") r.quotesAccepted++;
      if (e.status === "declined") r.quotesDeclined++;
    }

    for (const a of activities) {
      if (!a.staffId || !inRange(ymd(a._creationTime))) continue;
      const r = row(a.staffId);
      if (a.kind === "call") r.calls++;
      else if (a.kind === "email") r.emails++;
      else if (a.kind === "sms") r.sms++;
      else if (a.kind === "note") r.notes++;
    }

    for (const inv of invoices) {
      if (inv.status === "void" || inv.status === "draft") continue;
      const t = computeInvoice(inv);
      const owner = ownerOf.get(inv.leadId);
      if (owner) {
        const r = row(owner);
        if (inRange(inv.jobDate)) {
          r.invoiced += t.net;
          r.invoicedCount++;
        }
        for (const p of inv.payments) if (inRange(p.date)) r.collected += p.amount;
      }
      if (inv.createdBy && inv.issuedAt && inRange(ymd(inv.issuedAt))) {
        const r = row(inv.createdBy);
        r.invoicesIssued++;
        r.invoicesIssuedValue += t.total;
      }
    }

    for (const j of jobs) {
      if (j.createdBy && j.status !== "cancelled") row(j.createdBy).jobsScheduled++;
    }

    const r2 = (n: number) => Math.round(n * 100) / 100;
    const people = [...rows.values()]
      .filter((r) => r.staffId !== "none" || r.assigned + r.won + r.lost + r.openLeads > 0)
      .map((r) => {
        const closed = r.won + r.lost;
        return {
          staffId: r.staffId,
          name: r.name,
          role: r.role,
          active: r.active,
          commissionRate: r.commissionRate,
          assigned: r.assigned,
          contacted: r.contacted,
          avgResponseMins: r.responseN ? Math.round(r.responseSum / r.responseN / 60000) : null,
          won: r.won,
          lost: r.lost,
          winRate: closed ? Math.round((r.won / closed) * 100) : null,
          wonValue: r2(r.wonValue),
          avgDeal: r.won ? r2(r.wonValue / r.won) : null,
          openLeads: r.openLeads,
          openValue: r2(r.openValue),
          quotesSent: r.quotesSent,
          quotesAccepted: r.quotesAccepted,
          quotesDeclined: r.quotesDeclined,
          quotedValue: r2(r.quotedValue),
          calls: r.calls,
          emails: r.emails,
          sms: r.sms,
          notes: r.notes,
          invoiced: r2(r.invoiced),
          invoicedCount: r.invoicedCount,
          collected: r2(r.collected),
          commission: r2((r.wonValue * r.commissionRate) / 100),
          jobsScheduled: r.jobsScheduled,
          invoicesIssued: r.invoicesIssued,
          invoicesIssuedValue: r2(r.invoicesIssuedValue),
          lostReasons: Object.entries(r.lostReasons).sort((a, b) => b[1] - a[1]),
          trend: months.map((m) => ({ month: m, value: r2(r.trend[m]) })),
        };
      })
      .sort((a, b) => b.wonValue - a.wonValue || b.won - a.won || a.name.localeCompare(b.name));

    const sum = (k: "won" | "lost" | "wonValue" | "assigned" | "quotesSent" | "invoiced" | "collected" | "commission") =>
      r2(people.reduce((s, p) => s + p[k], 0));
    const won = sum("won");
    const lost = sum("lost");
    return {
      people,
      totals: {
        assigned: sum("assigned"),
        won,
        lost,
        winRate: won + lost ? Math.round((won / (won + lost)) * 100) : null,
        wonValue: sum("wonValue"),
        quotesSent: sum("quotesSent"),
        invoiced: sum("invoiced"),
        collected: sum("collected"),
        commission: sum("commission"),
      },
      months,
    };
  },
});
