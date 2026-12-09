/** Labels, colour coding and presets used across the /crm dashboard. */

export type LeadStatus = "new" | "contacted" | "quoted" | "follow_up" | "scheduled" | "booked" | "lost";
export type TimeSlot = "early" | "morning" | "midday" | "afternoon" | "evening";
export type JobStatus = "unassigned" | "assigned" | "confirmed" | "in_progress" | "completed" | "cancelled";
export type EstimateStatus = "draft" | "sent" | "accepted" | "declined";
export type ResourceKind = "trucker" | "subcontractor" | "crew";
export type Role = "admin" | "sales" | "operations";

export const LEAD_STATUSES: { id: LeadStatus; label: string; dot: string; chip: string; col: string }[] = [
  { id: "new", label: "New", dot: "bg-crm-accent", chip: "bg-crm-accent-tint text-crm-accent-deep border-crm-accent-tint", col: "border-t-crm-accent" },
  { id: "contacted", label: "Contacted", dot: "bg-indigo-500", chip: "bg-indigo-50 text-indigo-800 border-indigo-50 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-transparent", col: "border-t-indigo-500" },
  { id: "quoted", label: "Quote sent", dot: "bg-crm-amber", chip: "bg-crm-amber-bg text-crm-amber-fg border-crm-amber-bg", col: "border-t-crm-amber" },
  { id: "follow_up", label: "Follow-up", dot: "bg-orange-500", chip: "bg-orange-50 text-orange-800 border-orange-50 dark:bg-orange-500/15 dark:text-orange-300 dark:border-transparent", col: "border-t-orange-500" },
  { id: "scheduled", label: "Scheduled", dot: "bg-violet-500", chip: "bg-violet-50 text-violet-800 border-violet-50 dark:bg-violet-500/15 dark:text-violet-300 dark:border-transparent", col: "border-t-violet-500" },
  { id: "booked", label: "Closed – Booked", dot: "bg-crm-green", chip: "bg-crm-green-bg text-crm-green-fg border-crm-green-bg", col: "border-t-crm-green" },
  { id: "lost", label: "Closed – Lost", dot: "bg-crm-red", chip: "bg-crm-red-bg text-crm-red-fg border-crm-red-bg", col: "border-t-crm-red" },
];

export const leadStatusMeta = (s: LeadStatus) => LEAD_STATUSES.find((x) => x.id === s) ?? LEAD_STATUSES[0];

export const LOST_REASONS = [
  "Price too high",
  "Booked another mover",
  "Date unavailable",
  "No response",
  "Move cancelled / postponed",
  "Out of service area",
  "Other",
];

/** Colour-coded job windows — shown on the schedule board and job cards. */
export const TIME_SLOTS: { id: TimeSlot; label: string; window: string; start: string; card: string; dot: string; text: string }[] = [
  { id: "early", label: "Early morning", window: "6–8am", start: "06:00", card: "bg-indigo-50 border-indigo-300 dark:bg-indigo-500/10 dark:border-indigo-500/40", dot: "bg-indigo-500", text: "text-indigo-900 dark:text-indigo-200" },
  { id: "morning", label: "Morning", window: "8–11am", start: "08:00", card: "bg-crm-amber-bg border-crm-amber/50", dot: "bg-crm-amber", text: "text-crm-amber-fg" },
  { id: "midday", label: "Midday", window: "11am–1pm", start: "11:00", card: "bg-orange-50 border-orange-300 dark:bg-orange-500/10 dark:border-orange-500/40", dot: "bg-orange-500", text: "text-orange-900 dark:text-orange-200" },
  { id: "afternoon", label: "Afternoon", window: "1–4pm", start: "13:00", card: "bg-crm-accent-tint border-crm-accent/40", dot: "bg-crm-accent", text: "text-crm-accent-deep" },
  { id: "evening", label: "Evening", window: "4–7pm", start: "16:00", card: "bg-purple-50 border-purple-300 dark:bg-purple-500/10 dark:border-purple-500/40", dot: "bg-purple-600", text: "text-purple-900 dark:text-purple-200" },
];

export const slotMeta = (s: TimeSlot) => TIME_SLOTS.find((x) => x.id === s) ?? TIME_SLOTS[1];

export const JOB_STATUSES: { id: JobStatus; label: string; chip: string }[] = [
  { id: "unassigned", label: "Unassigned", chip: "bg-crm-red-bg text-crm-red-fg border-crm-red-bg" },
  { id: "assigned", label: "Assigned", chip: "bg-crm-accent-tint text-crm-accent-deep border-crm-accent-tint" },
  { id: "confirmed", label: "Crew confirmed", chip: "bg-indigo-50 text-indigo-800 border-indigo-50 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-transparent" },
  { id: "in_progress", label: "In progress", chip: "bg-crm-amber-bg text-crm-amber-fg border-crm-amber-bg" },
  { id: "completed", label: "Completed", chip: "bg-crm-green-bg text-crm-green-fg border-crm-green-bg" },
  { id: "cancelled", label: "Cancelled", chip: "bg-crm-fill text-crm-ink-400 border-crm-fill" },
];

export const jobStatusMeta = (s: JobStatus) => JOB_STATUSES.find((x) => x.id === s) ?? JOB_STATUSES[0];

export const ESTIMATE_STATUSES: { id: EstimateStatus; label: string; chip: string }[] = [
  { id: "draft", label: "Draft", chip: "bg-crm-fill text-crm-ink-600 border-crm-fill" },
  { id: "sent", label: "Sent", chip: "bg-crm-amber-bg text-crm-amber-fg border-crm-amber-bg" },
  { id: "accepted", label: "Accepted", chip: "bg-crm-green-bg text-crm-green-fg border-crm-green-bg" },
  { id: "declined", label: "Declined", chip: "bg-crm-red-bg text-crm-red-fg border-crm-red-bg" },
];

export const estimateStatusMeta = (s: EstimateStatus) =>
  ESTIMATE_STATUSES.find((x) => x.id === s) ?? ESTIMATE_STATUSES[0];

export const RESOURCE_KINDS: { id: ResourceKind; label: string; icon: "truck" | "handshake" | "hardHat" }[] = [
  { id: "trucker", label: "Trucker", icon: "truck" },
  { id: "subcontractor", label: "Sub-contractor", icon: "handshake" },
  { id: "crew", label: "In-house crew", icon: "hardHat" },
];

export const LEAD_SOURCES = ["website", "landing-page", "phone", "google-ads", "referral", "repeat", "walk-in", "manual"];

// ─────────────────────────── Quotation presets ───────────────────────────

/** Common household items with typical volumes (m³). */
export const ITEM_LIBRARY: Record<string, { name: string; m3: number }[]> = {
  "Living room": [
    { name: "3-seater sofa", m3: 1.4 },
    { name: "2-seater sofa", m3: 1.0 },
    { name: "Armchair", m3: 0.6 },
    { name: "Coffee table", m3: 0.3 },
    { name: "TV (up to 65\")", m3: 0.3 },
    { name: "TV unit", m3: 0.5 },
    { name: "Bookshelf", m3: 0.6 },
    { name: "Rug (rolled)", m3: 0.15 },
  ],
  "Dining & kitchen": [
    { name: "Dining table (6 seat)", m3: 0.9 },
    { name: "Dining chair", m3: 0.2 },
    { name: "Fridge (large)", m3: 1.0 },
    { name: "Fridge (small)", m3: 0.5 },
    { name: "Washing machine", m3: 0.5 },
    { name: "Dryer", m3: 0.5 },
    { name: "Microwave", m3: 0.1 },
    { name: "Bar stool", m3: 0.15 },
  ],
  Bedroom: [
    { name: "Queen bed + mattress", m3: 1.6 },
    { name: "King bed + mattress", m3: 2.0 },
    { name: "Single bed + mattress", m3: 0.9 },
    { name: "Bedside table", m3: 0.2 },
    { name: "Chest of drawers", m3: 0.6 },
    { name: "Wardrobe (freestanding)", m3: 1.4 },
    { name: "Dresser / tallboy", m3: 0.7 },
    { name: "Cot", m3: 0.5 },
  ],
  "Office & study": [
    { name: "Desk", m3: 0.7 },
    { name: "Office chair", m3: 0.3 },
    { name: "Filing cabinet", m3: 0.4 },
    { name: "Computer + monitor", m3: 0.2 },
  ],
  "Outdoor & garage": [
    { name: "Outdoor setting (table + 4)", m3: 1.2 },
    { name: "BBQ", m3: 0.6 },
    { name: "Bicycle", m3: 0.4 },
    { name: "Lawn mower", m3: 0.4 },
    { name: "Tool box / shelving", m3: 0.4 },
  ],
  "Boxes & misc": [
    { name: "Box (small/book)", m3: 0.04 },
    { name: "Box (medium)", m3: 0.07 },
    { name: "Box (large)", m3: 0.1 },
    { name: "Wardrobe box", m3: 0.3 },
    { name: "Plastic tub", m3: 0.08 },
    { name: "Suitcase", m3: 0.1 },
  ],
  "Special items": [
    { name: "Piano (upright)", m3: 1.5 },
    { name: "Pool table", m3: 2.0 },
    { name: "Gym equipment / treadmill", m3: 1.0 },
    { name: "Safe", m3: 0.4 },
    { name: "Artwork / mirror", m3: 0.1 },
    { name: "Aquarium", m3: 0.5 },
  ],
};

/** Starter inventories for "Load typical inventory". */
export const TYPICAL_INVENTORY: Record<string, [room: string, name: string, qty: number][]> = {
  "Studio / 1 bedroom": [
    ["Living room", "2-seater sofa", 1],
    ["Living room", "TV unit", 1],
    ["Living room", "TV (up to 65\")", 1],
    ["Dining & kitchen", "Fridge (small)", 1],
    ["Dining & kitchen", "Dining chair", 2],
    ["Bedroom", "Queen bed + mattress", 1],
    ["Bedroom", "Bedside table", 2],
    ["Bedroom", "Chest of drawers", 1],
    ["Boxes & misc", "Box (medium)", 15],
  ],
  "2 bedrooms": [
    ["Living room", "3-seater sofa", 1],
    ["Living room", "Armchair", 1],
    ["Living room", "Coffee table", 1],
    ["Living room", "TV unit", 1],
    ["Living room", "TV (up to 65\")", 1],
    ["Dining & kitchen", "Dining table (6 seat)", 1],
    ["Dining & kitchen", "Dining chair", 4],
    ["Dining & kitchen", "Fridge (large)", 1],
    ["Dining & kitchen", "Washing machine", 1],
    ["Bedroom", "Queen bed + mattress", 2],
    ["Bedroom", "Bedside table", 3],
    ["Bedroom", "Chest of drawers", 2],
    ["Boxes & misc", "Box (medium)", 25],
    ["Boxes & misc", "Box (large)", 10],
  ],
  "3 bedrooms": [
    ["Living room", "3-seater sofa", 1],
    ["Living room", "2-seater sofa", 1],
    ["Living room", "Coffee table", 1],
    ["Living room", "TV unit", 1],
    ["Living room", "TV (up to 65\")", 2],
    ["Living room", "Bookshelf", 1],
    ["Dining & kitchen", "Dining table (6 seat)", 1],
    ["Dining & kitchen", "Dining chair", 6],
    ["Dining & kitchen", "Fridge (large)", 1],
    ["Dining & kitchen", "Washing machine", 1],
    ["Dining & kitchen", "Dryer", 1],
    ["Bedroom", "King bed + mattress", 1],
    ["Bedroom", "Queen bed + mattress", 1],
    ["Bedroom", "Single bed + mattress", 1],
    ["Bedroom", "Bedside table", 4],
    ["Bedroom", "Chest of drawers", 3],
    ["Office & study", "Desk", 1],
    ["Office & study", "Office chair", 1],
    ["Outdoor & garage", "Outdoor setting (table + 4)", 1],
    ["Boxes & misc", "Box (medium)", 35],
    ["Boxes & misc", "Box (large)", 15],
  ],
  "4 bedrooms": [
    ["Living room", "3-seater sofa", 2],
    ["Living room", "Armchair", 2],
    ["Living room", "Coffee table", 1],
    ["Living room", "TV unit", 2],
    ["Living room", "TV (up to 65\")", 2],
    ["Living room", "Bookshelf", 2],
    ["Dining & kitchen", "Dining table (6 seat)", 1],
    ["Dining & kitchen", "Dining chair", 8],
    ["Dining & kitchen", "Fridge (large)", 2],
    ["Dining & kitchen", "Washing machine", 1],
    ["Dining & kitchen", "Dryer", 1],
    ["Bedroom", "King bed + mattress", 1],
    ["Bedroom", "Queen bed + mattress", 2],
    ["Bedroom", "Single bed + mattress", 1],
    ["Bedroom", "Bedside table", 6],
    ["Bedroom", "Chest of drawers", 4],
    ["Bedroom", "Wardrobe (freestanding)", 1],
    ["Office & study", "Desk", 1],
    ["Office & study", "Office chair", 1],
    ["Outdoor & garage", "Outdoor setting (table + 4)", 1],
    ["Outdoor & garage", "BBQ", 1],
    ["Boxes & misc", "Box (medium)", 50],
    ["Boxes & misc", "Box (large)", 20],
  ],
};
TYPICAL_INVENTORY["5+ bedrooms"] = [
  ...TYPICAL_INVENTORY["4 bedrooms"],
  ["Bedroom", "Queen bed + mattress", 1],
  ["Bedroom", "Bedside table", 2],
  ["Bedroom", "Chest of drawers", 1],
  ["Boxes & misc", "Box (medium)", 20],
];

export const MATERIAL_PRESETS: { name: string; unitPrice: number }[] = [
  { name: "Small box", unitPrice: 3.5 },
  { name: "Medium box", unitPrice: 4.5 },
  { name: "Large box", unitPrice: 5.5 },
  { name: "Book / wine box", unitPrice: 4 },
  { name: "Wardrobe box", unitPrice: 18 },
  { name: "Packing tape (roll)", unitPrice: 4 },
  { name: "Bubble wrap (10 m)", unitPrice: 15 },
  { name: "Butcher's paper (bundle)", unitPrice: 20 },
  { name: "Mattress bag (queen/king)", unitPrice: 15 },
  { name: "Mattress bag (single)", unitPrice: 10 },
  { name: "Stretch wrap (roll)", unitPrice: 25 },
  { name: "TV box", unitPrice: 35 },
];

export const FEE_PRESETS: { name: string; unitPrice: number }[] = [
  { name: "Piano handling", unitPrice: 150 },
  { name: "Pool table handling", unitPrice: 200 },
  { name: "Weekend surcharge", unitPrice: 50 },
  { name: "Public holiday surcharge", unitPrice: 120 },
  { name: "Tolls", unitPrice: 15 },
  { name: "Furniture assembly / disassembly", unitPrice: 60 },
  { name: "Rubbish removal", unitPrice: 90 },
  { name: "Extra stop", unitPrice: 40 },
];

export const PROPERTY_TYPES = ["House", "Apartment / unit", "Townhouse", "Office / commercial", "Storage unit"];
export const SIZE_OPTIONS = ["Single item", "Studio / 1 bedroom", "2 bedrooms", "3 bedrooms", "4 bedrooms", "5+ bedrooms"];
export const ACCESS_OPTIONS = ["Ground", "Stairs", "Lift"];
export const MOVE_TYPES = ["Residential", "Office", "Interstate", "Single item", "Storage only"];

// ─────────────────────────── Billing & accounts ───────────────────────────

export type InvoiceStatus = "draft" | "issued" | "paid" | "void";
export type PayoutStatus = "quoted" | "approved" | "paid" | "void";

export const INVOICE_STATUSES: { id: InvoiceStatus; label: string; chip: string }[] = [
  { id: "draft", label: "Draft", chip: "bg-crm-fill text-crm-ink-600 border-crm-fill" },
  { id: "issued", label: "Awaiting payment", chip: "bg-crm-amber-bg text-crm-amber-fg border-crm-amber-bg" },
  { id: "paid", label: "Paid", chip: "bg-crm-green-bg text-crm-green-fg border-crm-green-bg" },
  { id: "void", label: "Void", chip: "bg-crm-fill text-crm-ink-400 border-crm-fill" },
];
export const invoiceStatusMeta = (s: InvoiceStatus) => INVOICE_STATUSES.find((x) => x.id === s) ?? INVOICE_STATUSES[0];

export const PAYOUT_STATUSES: { id: PayoutStatus; label: string; chip: string }[] = [
  { id: "quoted", label: "Quoted", chip: "bg-crm-fill text-crm-ink-600 border-crm-fill" },
  { id: "approved", label: "Owed", chip: "bg-crm-amber-bg text-crm-amber-fg border-crm-amber-bg" },
  { id: "paid", label: "Paid", chip: "bg-crm-green-bg text-crm-green-fg border-crm-green-bg" },
  { id: "void", label: "Void", chip: "bg-crm-fill text-crm-ink-400 border-crm-fill" },
];
export const payoutStatusMeta = (s: PayoutStatus) => PAYOUT_STATUSES.find((x) => x.id === s) ?? PAYOUT_STATUSES[0];

/** Common on-the-day costs for the job sheet. */
export const EXPENSE_PRESETS = ["Tolls", "Parking", "Fuel", "Truck hire", "Packing materials", "Tip / dump fee", "Equipment hire"];

/** Typical reasons money is held back from a sub-contractor. */
export const DEDUCTION_PRESETS = ["Damage claim", "Fuel advance", "Late arrival", "Missing paperwork", "Uniform / equipment", "Insurance excess", "Cash collected on job"];

/** Manual account adjustments (positive pays out, negative deducts). */
export const ADJUSTMENT_CATEGORIES: { label: string; sign: 1 | -1 }[] = [
  { label: "Bonus", sign: 1 },
  { label: "Commission", sign: 1 },
  { label: "Reimbursement", sign: 1 },
  { label: "Advance", sign: 1 },
  { label: "Damage deduction", sign: -1 },
  { label: "Advance recovery", sign: -1 },
  { label: "Fine / penalty", sign: -1 },
  { label: "Other deduction", sign: -1 },
];

export const PAYMENT_METHODS = ["Bank transfer", "Card", "Cash", "Deposit", "Cheque", "Other"];
