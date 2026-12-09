/**
 * Pure invoice + payout maths shared by the Convex backend and the /crm UI, so
 * the totals operations sees while filling in a job sheet are exactly what
 * gets saved, printed and booked to accounts. Framework-free.
 */
import type { Infer } from "convex/values";
import type { invoiceExpense, invoiceLine, invoicePayment, invoiceTimesheet, payoutDeduction } from "../schema";
import { GST_RATE, billableIncrement, round2 } from "./quoteMath";

export type Timesheet = Infer<typeof invoiceTimesheet>;
export type InvoiceLine = Infer<typeof invoiceLine>;
export type InvoiceExpense = Infer<typeof invoiceExpense>;
export type InvoicePayment = Infer<typeof invoicePayment>;
export type Deduction = Infer<typeof payoutDeduction>;

export type InvoiceData = {
  pricingType: "hourly" | "fixed";
  hourlyRate: number;
  fixedPrice: number;
  timesheet: Timesheet;
  calloutFee: number;
  fuelLevy: number;
  lines: InvoiceLine[];
  expenses: InvoiceExpense[];
  discount: number;
  includeGst: boolean;
  payments: InvoicePayment[];
};

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function validTime(t: string) {
  return HHMM.test(t);
}

/** Hours between two HH:MM times; a finish before the start rolls past midnight. */
export function hoursBetween(start: string, finish: string) {
  if (!validTime(start) || !validTime(finish)) return 0;
  const [sh, sm] = start.split(":").map(Number);
  const [fh, fm] = finish.split(":").map(Number);
  let mins = fh * 60 + fm - (sh * 60 + sm);
  if (mins < 0) mins += 24 * 60;
  return round2(mins / 60);
}

export type InvoiceTotals = {
  /** Clock-on to clock-off. */
  elapsedHours: number;
  breakHours: number;
  /** elapsed − breaks: what the crew actually worked. */
  workedHours: number;
  /** Worked time rounded up to 30 min, with the minimum applied. */
  movingHours: number;
  /** movingHours + call-out hours — what the hourly rate is charged on. */
  billableHours: number;
  labour: number;
  calloutFee: number;
  fuelLevy: number;
  linesTotal: number;
  rechargedExpenses: number;
  subtotal: number;
  discount: number;
  /** Revenue after discount, before GST. */
  net: number;
  gst: number;
  total: number;
  paid: number;
  balance: number;
  /** All expenses incurred on the job (recharged or not). */
  expensesTotal: number;
};

export function computeInvoice(d: InvoiceData): InvoiceTotals {
  const ts = d.timesheet;
  const elapsedHours = hoursBetween(ts.startTime, ts.finishTime);
  const breakHours = round2(Math.max(0, ts.breakMinutes) / 60);
  const workedHours = round2(Math.max(0, elapsedHours - breakHours));
  const movingHours = elapsedHours > 0 ? Math.max(ts.minimumHours, billableIncrement(workedHours)) : 0;
  const billableHours = round2(movingHours + (movingHours > 0 ? ts.callOutHours : 0));

  const labour = d.pricingType === "fixed" ? d.fixedPrice : round2(billableHours * d.hourlyRate);
  const linesTotal = round2(d.lines.reduce((s, l) => s + l.qty * l.unitPrice, 0));
  const rechargedExpenses = round2(d.expenses.filter((e) => e.recharge).reduce((s, e) => s + e.amount, 0));
  const expensesTotal = round2(d.expenses.reduce((s, e) => s + e.amount, 0));
  const calloutFee = d.pricingType === "fixed" ? 0 : d.calloutFee;

  const subtotal = round2(labour + calloutFee + d.fuelLevy + linesTotal + rechargedExpenses);
  const discount = round2(Math.min(subtotal, Math.max(0, d.discount)));
  const net = round2(subtotal - discount);
  const gst = d.includeGst ? round2(net * GST_RATE) : 0;
  const total = round2(net + gst);
  const paid = round2(d.payments.reduce((s, p) => s + p.amount, 0));

  return {
    elapsedHours,
    breakHours,
    workedHours,
    movingHours,
    billableHours,
    labour,
    calloutFee,
    fuelLevy: d.fuelLevy,
    linesTotal,
    rechargedExpenses,
    subtotal,
    discount,
    net,
    gst,
    total,
    paid,
    balance: round2(total - paid),
    expensesTotal,
  };
}

export type PayoutInput = {
  rateType: "hourly" | "fixed";
  rate: number;
  quotedHours: number;
  actualHours?: number;
  reimbursements: number;
  deductions: Deduction[];
};

/** Gross pay: hourly × (actual, else quoted) hours, or the fixed price. */
export function payoutGross(p: Pick<PayoutInput, "rateType" | "rate" | "quotedHours" | "actualHours">) {
  if (p.rateType === "fixed") return round2(p.rate);
  return round2(p.rate * (p.actualHours ?? p.quotedHours));
}

export function deductionsTotal(ds: Deduction[]) {
  return round2(ds.reduce((s, d) => s + d.amount, 0));
}

/** What the payee receives for one job row. */
export function payoutNet(p: PayoutInput) {
  return round2(payoutGross(p) + p.reimbursements - deductionsTotal(p.deductions));
}

/** Expenses a given sub-contractor paid out of pocket on this job. */
export function reimbursementsFor(expenses: InvoiceExpense[], resourceId: string) {
  return round2(expenses.filter((e) => e.paidByResourceId === resourceId).reduce((s, e) => s + e.amount, 0));
}
