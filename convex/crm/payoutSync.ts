import type { MutationCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import { crewPayees } from "../../lib/invoice";

/**
 * Keeps jobInvoices.crewPaidAt in step with crewPayouts: set once everyone
 * owed money on the job has a payout, cleared when someone new is owed (e.g.
 * operations adds a person) or a payout is undone.
 */
export async function syncCrewPaid(ctx: MutationCtx, invoiceId: Id<"jobInvoices">) {
  const inv = await ctx.db.get("jobInvoices", invoiceId);
  if (inv === null) return;
  const owed = crewPayees(inv.draft).filter((p) => p.total > 0);
  const payouts = await ctx.db
    .query("crewPayouts")
    .withIndex("by_quoteId", (x) => x.eq("quoteId", inv.quoteId))
    .take(200);
  const paid = new Set(payouts.map((p) => p.payee));
  const allPaid = owed.length > 0 && owed.every((p) => paid.has(p.name));
  if (allPaid && inv.crewPaidAt === undefined) {
    await ctx.db.patch("jobInvoices", inv._id, { crewPaidAt: Math.max(...payouts.map((p) => p.paidAt)) });
  } else if (!allPaid && inv.crewPaidAt !== undefined) {
    await ctx.db.patch("jobInvoices", inv._id, { crewPaidAt: undefined });
  }
}
