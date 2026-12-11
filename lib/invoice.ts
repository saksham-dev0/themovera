import { labourBreakdown, money, storageTotal, type QuoteDraft } from "./quote";

/**
 * Job invoices (Operations → Invoice). One per scheduled job: a timesheet, the
 * client's charges (what the customer pays) and the crew's charges (what we
 * pay crew and sub-contractors). Shared by the wizard and the server, which
 * recomputes totals on every save.
 */

export const CLIENT_ADDITIONS = ["Extra floor charge", "Unmentioned item", "Toll charges", "Other"] as const;
export const CLIENT_DEDUCTIONS = ["Damage claim", "Crew bonus from client", "Other"] as const;
export const CREW_ADDITIONS = ["Fuel charge", "Extra truck", "Packing materials", "Dump fee", "Equipment hired", "Other"] as const;
export const CREW_DEDUCTIONS = ["Damage claim", "Fuel advance", "Other"] as const;

export const INVOICE_LIMITS = { labour: 40, items: 100, adjustments: 50 } as const;

export type Timesheet = {
  /** "HH:MM", 24h. */
  startTime: string;
  jobHours: number;
  breakMinutes: number;
  callOutHours: number;
  /** Least hours charged (from the quote). */
  minHours: number;
};

/** One person or sub-contractor team. `useTimesheet`: hours follow the timesheet. */
export type LabourLine = { name: string; rate: number; hours: number; useTimesheet: boolean };
/** A charge carried over from the quote (stairs, heavy items, packing, …). */
export type ItemLine = { label: string; amount: number };
/** An extra charge or a deduction: a kind from the lists above, a note, an amount. */
export type Adjustment = {
  kind: string;
  note: string;
  amount: number;
  /** Crew charges only: the labour line name it belongs to. Empty = the whole job (split evenly). */
  person?: string;
};

export type InvoiceDraft = {
  timesheet: Timesheet;
  client: {
    labour: LabourLine[];
    items: ItemLine[];
    additions: Adjustment[];
    deductions: Adjustment[];
    /** Added on top, like the quote; spread over the lines on the customer's invoice. */
    platformFeePercent: number;
    depositPaid: number;
    notes: string;
  };
  crew: {
    labour: LabourLine[];
    additions: Adjustment[];
    deductions: Adjustment[];
    notes: string;
  };
};

const hrs = (n: number) => (Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0);

/** Hours charged: job hours − break + call-out, at least the minimum. */
export function billableHours(t: Timesheet) {
  const worked = hrs(Math.max(0, hrs(t.jobHours) - hrs(t.breakMinutes) / 60) + hrs(t.callOutHours));
  return Math.max(worked, hrs(t.minHours));
}

export const lineHours = (l: LabourLine, t: Timesheet) => (l.useTimesheet ? billableHours(t) : hrs(l.hours));
export const lineAmount = (l: LabourLine, t: Timesheet) => money(money(l.rate) * lineHours(l, t));
const sum = (xs: number[]) => money(xs.reduce((a, x) => a + x, 0));

export type ClientTotals = {
  labour: number;
  items: number;
  additions: number;
  deductions: number;
  subtotal: number;
  platformFee: number;
  total: number;
  depositPaid: number;
  balance: number;
};

export function clientTotals(d: InvoiceDraft): ClientTotals {
  const c = d.client;
  const labour = sum(c.labour.map((l) => lineAmount(l, d.timesheet)));
  const items = sum(c.items.map((i) => money(i.amount)));
  const additions = sum(c.additions.map((a) => money(a.amount)));
  const gross = money(labour + items + additions);
  const deductions = Math.min(gross, sum(c.deductions.map((a) => money(a.amount))));
  const subtotal = money(gross - deductions);
  const pct = Math.min(100, Math.max(0, Number.isFinite(c.platformFeePercent) ? c.platformFeePercent : 0));
  const platformFee = money((subtotal * pct) / 100);
  const total = money(subtotal + platformFee);
  const depositPaid = Math.min(money(c.depositPaid), total);
  return { labour, items, additions, deductions, subtotal, platformFee, total, depositPaid, balance: money(total - depositPaid) };
}

export type CrewTotals = { labour: number; additions: number; deductions: number; total: number };

export function crewTotals(d: InvoiceDraft): CrewTotals {
  const labour = sum(d.crew.labour.map((l) => lineAmount(l, d.timesheet)));
  const additions = sum(d.crew.additions.map((a) => money(a.amount)));
  const gross = money(labour + additions);
  const deductions = Math.min(gross, sum(d.crew.deductions.map((a) => money(a.amount))));
  return { labour, additions, deductions, total: money(gross - deductions) };
}

/* ───────────── Starting point from the quote, schedule and roster ───────────── */

export type RosterRate = { label: string; hourlyRate: number; people: number };

/** "7am – 9am" → "07:00". */
function windowStartTime(w: string) {
  const m = /^(\d{1,2})(am|pm)/i.exec(w.trim());
  if (!m) return "07:00";
  const h = (Number(m[1]) % 12) + (m[2].toLowerCase() === "pm" ? 12 : 0);
  return `${String(h).padStart(2, "0")}:00`;
}

/**
 * Labour lines for the scheduled crew. Rate: the roster's rate when set,
 * otherwise the quote's team rate split per person (so the team still adds up
 * to what was quoted). A fixed-price quote becomes one fixed line.
 */
function labourLines(q: QuoteDraft, crew: string[], roster: RosterRate[]): LabourLine[] {
  const l = q.labour;
  if (l.pricing === "fixed") return [{ name: "Moving labour (fixed price)", rate: money(l.fixedPrice), hours: 1, useTimesheet: false }];
  const entries = crew.map((name) => {
    const r = roster.find((x) => x.label.toLowerCase() === name.toLowerCase());
    return { name, rosterRate: r?.hourlyRate ?? 0, people: Math.max(1, r?.people ?? 1) };
  });
  const people = entries.reduce((a, e) => a + e.people, 0) || Math.max(1, l.crew);
  const perPerson = money(l.hourlyRate / people);
  if (entries.length === 0) return [{ name: "Moving labour", rate: money(l.hourlyRate), hours: 0, useTimesheet: true }];
  return entries.map((e) => ({
    name: e.people > 1 ? `${e.name} (${e.people} movers)` : e.name,
    rate: e.rosterRate > 0 ? e.rosterRate : money(perPerson * e.people),
    hours: 0,
    useTimesheet: true,
  }));
}

export function defaultInvoice(p: { quote: QuoteDraft; arrivalWindow: string; crew: string[]; roster: RosterRate[]; depositPaid: number }): InvoiceDraft {
  const q = p.quote;
  const l = q.labour;
  const lb = labourBreakdown(l);
  const items: ItemLine[] = [];
  const add = (label: string, amount: number) => {
    if (money(amount) > 0) items.push({ label, amount: money(amount) });
  };
  add("Base price", q.final.basePrice);
  if (l.packing) add(`Packing service (${l.packingHours} hrs)`, lb.packing);
  add("Stairs fee", lb.stairs);
  add("Heavy item fee", lb.heavy);
  q.extraStops.forEach((s, i) => add(`Extra stop: ${s.suburb || `Stop ${i + 1}`}`, s.price));
  for (const s of q.specialItems) if (s.qty > 0) add(`${s.item} × ${s.qty}`, s.qty * s.price);
  for (const s of q.otherItems) add(`${s.item} × ${s.qty}`, s.qty * s.price);
  if (q.storage.required) add(`Storage${q.storage.size ? ` (${q.storage.size})` : ""}`, storageTotal(q.storage));

  const labour = labourLines(q, p.crew, p.roster);
  return {
    timesheet: {
      startTime: windowStartTime(p.arrivalWindow),
      jobHours: hrs(l.hours),
      breakMinutes: 0,
      callOutHours: hrs(l.callOutHours),
      minHours: l.pricing === "hourly" ? hrs(l.minHours) : 0,
    },
    client: {
      labour,
      items,
      additions: [],
      deductions: q.final.discount > 0 ? [{ kind: "Other", note: "Discount from quote", amount: money(q.final.discount) }] : [],
      platformFeePercent: q.final.platformFeePercent,
      depositPaid: money(p.depositPaid),
      notes: "",
    },
    crew: { labour: labour.map((x) => ({ ...x })), additions: [], deductions: [], notes: "" },
  };
}

/** "07:00" + 4.5 → "11:30am". */
export function endTimeLabel(start: string, hours: number) {
  const m = /^(\d{2}):(\d{2})$/.exec(start);
  if (!m) return "";
  const mins = Number(m[1]) * 60 + Number(m[2]) + Math.round(hours * 60);
  const h = Math.floor(mins / 60) % 24;
  const mm = mins % 60;
  return `${((h + 11) % 12) + 1}:${String(mm).padStart(2, "0")}${h < 12 ? "am" : "pm"}`;
}

export function startTimeLabel(start: string) {
  return endTimeLabel(start, 0);
}

/* ───────────── What the customer sees ───────────── */

export type CustomerLine = { label: string; detail?: string; amount: number };

/**
 * The customer's invoice lines. Like the quote PDF, the platform fee is never
 * named: it's spread over every line (and rate), and any rounding cents go on
 * the largest charge, so charges − deductions = total exactly.
 */
export function customerView(d: InvoiceDraft, fmt: (n: number) => string) {
  const t = clientTotals(d);
  const c = d.client;
  const k = 1 + Math.min(100, Math.max(0, c.platformFeePercent || 0)) / 100;
  const up = (n: number) => money(n * k);
  const charges: CustomerLine[] = [
    ...c.labour.map((l) => ({ label: l.name || "Labour", detail: `${lineHours(l, d.timesheet)} hrs at ${fmt(up(l.rate))}/hr`, amount: up(lineAmount(l, d.timesheet)) })),
    ...c.items.map((i) => ({ label: i.label || "Charge", amount: up(i.amount) })),
    ...c.additions.map((a) => ({ label: a.kind === "Other" ? a.note || "Other" : a.kind, detail: a.kind === "Other" ? undefined : a.note || undefined, amount: up(a.amount) })),
  ].filter((r) => r.amount > 0);
  const deductions: CustomerLine[] = c.deductions
    .map((a) => ({ label: a.kind === "Other" ? a.note || "Deduction" : a.kind, detail: a.kind === "Other" ? undefined : a.note || undefined, amount: up(a.amount) }))
    .filter((r) => r.amount > 0);
  const gross = charges.reduce((a, r) => a + r.amount, 0);
  const deductionTotal = money(Math.min(deductions.reduce((a, r) => a + r.amount, 0), gross));
  const drift = money(t.total + deductionTotal) - gross;
  if (charges.length && Math.abs(drift) >= 0.005) {
    const big = charges.reduce((a, r) => (r.amount > a.amount ? r : a), charges[0]);
    big.amount = Math.round((big.amount + drift) * 100) / 100;
  }
  const subtotal = Math.round(charges.reduce((a, r) => a + r.amount, 0) * 100) / 100;
  return { charges, deductions, subtotal, deductionTotal, total: t.total, depositPaid: t.depositPaid, balance: t.balance };
}

/* ───────────── Crew pay per person ───────────── */

export type Payee = {
  name: string;
  lines: { hours: number; rate: number; amount: number }[];
  labour: number;
  additions: { label: string; amount: number; shared: boolean }[];
  deductions: { label: string; amount: number; shared: boolean }[];
  total: number;
};

/** Display label for a charge or deduction ("Other" shows its reason). */
export const adjustmentLabel = (a: Adjustment) => (a.kind === "Other" ? a.note || "Other" : a.note ? `${a.kind} · ${a.note}` : a.kind);

/** Splits an amount into n parts that add back up to the cent (earlier parts take the spare cents). */
function splitCents(amount: number, n: number): number[] {
  const cents = Math.round(amount * 100);
  const base = Math.floor(cents / n);
  return Array.from({ length: n }, (_, i) => (base + (i < cents - base * n ? 1 : 0)) / 100);
}

/** The crew labour line names, merged by name, in order. Empty names count as "Crew". */
export function payeeNames(d: InvoiceDraft): string[] {
  return [...new Set(d.crew.labour.map((l) => l.name.trim() || "Crew"))];
}

/**
 * What each crew member or sub-contractor is owed for this job: their labour,
 * plus extras and minus deductions marked for them. Charges for the whole job
 * (or for someone no longer on the job) are split evenly between everyone.
 * Nobody goes below $0.
 */
export function crewPayees(d: InvoiceDraft): Payee[] {
  const names = payeeNames(d);
  if (names.length === 0) return [];
  const payees: Payee[] = names.map((name) => ({ name, lines: [], labour: 0, additions: [], deductions: [], total: 0 }));
  const byName = new Map(payees.map((p) => [p.name, p]));
  for (const l of d.crew.labour) {
    const amount = lineAmount(l, d.timesheet);
    if (amount <= 0) continue;
    const p = byName.get(l.name.trim() || "Crew")!;
    p.lines.push({ hours: lineHours(l, d.timesheet), rate: money(l.rate), amount });
    p.labour = money(p.labour + amount);
  }
  const assign = (list: Adjustment[], key: "additions" | "deductions") => {
    for (const a of list) {
      const amount = money(a.amount);
      if (amount <= 0) continue;
      const owner = a.person ? byName.get(a.person) : undefined;
      if (owner) {
        owner[key].push({ label: adjustmentLabel(a), amount, shared: false });
      } else {
        splitCents(amount, payees.length).forEach((part, i) => {
          if (part > 0) payees[i][key].push({ label: adjustmentLabel(a), amount: part, shared: true });
        });
      }
    }
  };
  assign(d.crew.additions, "additions");
  assign(d.crew.deductions, "deductions");
  for (const p of payees) {
    const plus = p.additions.reduce((a, x) => a + x.amount, 0);
    const minus = p.deductions.reduce((a, x) => a + x.amount, 0);
    p.total = Math.max(0, money(p.labour + plus - minus));
  }
  return payees;
}
