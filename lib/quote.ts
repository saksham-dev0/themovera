/**
 * Sales quotations: shape, inventory catalogue, arrival windows and the pricing
 * maths. Shared by the CRM wizard (live total) and Convex (the stored total is
 * always recomputed on the server with `quoteTotals`).
 */

export const ARRIVAL_WINDOWS = ["7am – 9am", "9am – 11am", "11am – 1pm", "1pm – 3pm", "3pm – 5pm", "5pm – 7pm"] as const;

export const TRUCK_SIZES = ["Small", "Medium", "Large", "Extra large"] as const;

/** Everyday furniture by room: counted only, priced through labour and the base price. */
export const INVENTORY_CATALOG: { room: string; items: string[] }[] = [
  {
    room: "Living room",
    items: ["3-seater sofa", "2-seater sofa", "Corner / modular sofa", "Armchair", "Recliner", "Coffee table", "Side table", "TV unit", "TV", "Bookshelf", "Display cabinet", "Rug", "Floor lamp"],
  },
  { room: "Dining", items: ["Dining table", "Dining chair", "Buffet / sideboard", "Bar stool", "Hutch"] },
  { room: "Kitchen", items: ["Fridge", "Fridge (double door)", "Freezer", "Microwave", "Dishwasher", "Kitchen trolley"] },
  {
    room: "Bedroom",
    items: ["King bed", "Queen bed", "Double bed", "Single bed", "Bunk bed", "Cot", "Mattress only", "Bedside table", "Chest of drawers", "Dresser", "Wardrobe (2-door)", "Wardrobe (3-door)", "Mirror"],
  },
  { room: "Study / office", items: ["Desk", "Office chair", "Filing cabinet", "Bookcase", "Computer / monitor", "Printer"] },
  { room: "Laundry", items: ["Washing machine", "Dryer", "Laundry basket", "Ironing board"] },
  { room: "Outdoor & garage", items: ["Outdoor table", "Outdoor chair", "BBQ", "Bicycle", "Lawn mower", "Tool chest", "Shelving unit", "Pot plant"] },
  { room: "Boxes & packing", items: ["Small box", "Medium box", "Large box", "Wardrobe box", "Suitcase", "Storage tub"] },
];

/** Heavy or delicate items that usually carry a surcharge each. */
export const SPECIAL_ITEMS = ["Upright piano", "Grand piano", "Pool table", "Spa / hot tub", "Safe", "Gym equipment", "Treadmill", "Aquarium", "Artwork / large mirror", "Antique furniture", "Marble table", "Motorbike"] as const;

export type ExtraStop = { suburb: string; price: number };
export type InventoryLine = { room: string; item: string; qty: number };
export type SpecialLine = { item: string; qty: number; price: number };
/** An item not in the catalogue, typed in by sales and priced each. */
export type OtherLine = { item: string; qty: number; price: number };

export type QuoteMove = {
  customerName: string;
  phone: string;
  email: string;
  moveDate: string; // YYYY-MM-DD
  movingFrom: string;
  movingTo: string;
  arrivalWindow: string;
  propertyType: string;
  bedrooms: string;
  pickupAccess: string;
  dropoffAccess: string;
  preferredTime: string;
  packingHelp: string;
  notes: string;
};

export type QuoteLabour = {
  crew: number;
  /** true: the crew count includes the driver; false: a driver comes on top. */
  driverIncluded: boolean;
  truckSize: string;
  trucks: number;
  pricing: "hourly" | "fixed";
  hourlyRate: number;
  /** Estimated hours on the job itself. */
  hours: number;
  /** Call-out: travel from and back to the depot, billed at the hourly rate. */
  callOutHours: number;
  /** Least hours charged; job + call-out is rounded up to this. */
  minHours: number;
  fixedPrice: number;
  /** Full packing service, charged separately from the move. */
  packing: boolean;
  packingHours: number;
  packingRate: number;
  stairsFee: number;
  heavyItemFee: number;
};

export const DEFAULT_CALL_OUT_HOURS = 0.5;
export const DEFAULT_MIN_HOURS = 2;

export type QuoteStorage = { required: boolean; size: string; weeks: number; weeklyRate: number; handlingFee: number };

export type QuoteFinal = {
  basePrice: number;
  discount: number;
  /** Platform fee added on top, as a % of the price after discount. Default 5. */
  platformFeePercent: number;
  /** Paid by the customer before movers are sent out. */
  deposit: number;
  validDays: number;
  notes: string;
};

export const DEFAULT_PLATFORM_FEE_PERCENT = 5;

export type QuoteDraft = {
  move: QuoteMove;
  extraStops: ExtraStop[];
  inventory: InventoryLine[];
  specialItems: SpecialLine[];
  otherItems: OtherLine[];
  labour: QuoteLabour;
  storage: QuoteStorage;
  final: QuoteFinal;
};

export const LIMITS = { extraStops: 10, inventory: 300, specialItems: 50, otherItems: 50 } as const;

export function emptyDraft(move: Partial<QuoteMove> = {}): QuoteDraft {
  return {
    move: {
      customerName: "",
      phone: "",
      email: "",
      moveDate: "",
      movingFrom: "",
      movingTo: "",
      arrivalWindow: ARRIVAL_WINDOWS[0],
      propertyType: "",
      bedrooms: "",
      pickupAccess: "",
      dropoffAccess: "",
      preferredTime: "",
      packingHelp: "",
      notes: "",
      ...move,
    },
    extraStops: [],
    inventory: [],
    specialItems: [],
    otherItems: [],
    labour: { crew: 2, driverIncluded: true, truckSize: TRUCK_SIZES[1], trucks: 1, pricing: "hourly", hourlyRate: 0, hours: 0, callOutHours: DEFAULT_CALL_OUT_HOURS, minHours: DEFAULT_MIN_HOURS, fixedPrice: 0, packing: false, packingHours: 0, packingRate: 0, stairsFee: 0, heavyItemFee: 0 },
    storage: { required: false, size: "", weeks: 0, weeklyRate: 0, handlingFee: 0 },
    final: { basePrice: 0, discount: 0, platformFeePercent: DEFAULT_PLATFORM_FEE_PERCENT, deposit: 0, validDays: 14, notes: "" },
  };
}

/** Finite, non-negative, cents-rounded. */
export const money = (n: number) => (Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0);

const hrs = (n: number) => (Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0);

export type LabourBreakdown = {
  /** Job hours + call-out, before the minimum. */
  workedHours: number;
  /** Hours charged: worked hours, or the minimum when that's higher. */
  billableHours: number;
  minApplied: boolean;
  /** Moving labour: billable hours × rate, or the fixed price. */
  moving: number;
  packing: number;
  stairs: number;
  heavy: number;
  total: number;
};

/** All labour charges: moving (job + call-out, at least the minimum) + packing + stairs + heavy items. */
export function labourBreakdown(l: QuoteLabour): LabourBreakdown {
  const workedHours = hrs(hrs(l.hours) + hrs(l.callOutHours));
  const billableHours = Math.max(workedHours, hrs(l.minHours));
  const minApplied = l.pricing === "hourly" && billableHours > workedHours;
  const moving = l.pricing === "hourly" ? money(money(l.hourlyRate) * billableHours) : money(l.fixedPrice);
  const packing = l.packing ? money(money(l.packingRate) * hrs(l.packingHours)) : 0;
  const stairs = money(l.stairsFee);
  const heavy = money(l.heavyItemFee);
  return { workedHours, billableHours, minApplied, moving, packing, stairs, heavy, total: money(moving + packing + stairs + heavy) };
}

export function labourTotal(l: QuoteLabour) {
  return labourBreakdown(l).total;
}

export function storageTotal(s: QuoteStorage) {
  return s.required ? money(s.weeks * s.weeklyRate + s.handlingFee) : 0;
}

export type QuoteTotals = {
  base: number;
  extraStops: number;
  specialItems: number;
  otherItems: number;
  labour: number;
  storage: number;
  subtotal: number;
  discount: number;
  platformFee: number;
  total: number;
  /** Deposit due before the move (never more than the total). */
  deposit: number;
  /** Left to pay after the deposit. */
  balance: number;
};

export function quoteTotals(d: QuoteDraft): QuoteTotals {
  const base = money(d.final.basePrice);
  const extraStops = money(d.extraStops.reduce((a, s) => a + money(s.price), 0));
  const specialItems = money(d.specialItems.reduce((a, s) => a + Math.max(0, Math.round(s.qty)) * money(s.price), 0));
  const otherItems = money(d.otherItems.reduce((a, s) => a + Math.max(0, Math.round(s.qty)) * money(s.price), 0));
  const labour = labourTotal(d.labour);
  const storage = storageTotal(d.storage);
  const subtotal = money(base + extraStops + specialItems + otherItems + labour + storage);
  const discount = Math.min(money(d.final.discount), subtotal);
  const afterDiscount = money(subtotal - discount);
  const pct = Math.min(100, Math.max(0, Number.isFinite(d.final.platformFeePercent) ? d.final.platformFeePercent : 0));
  const platformFee = money((afterDiscount * pct) / 100);
  const total = money(afterDiscount + platformFee);
  const deposit = Math.min(money(d.final.deposit), total);
  return { base, extraStops, specialItems, otherItems, labour, storage, subtotal, discount, platformFee, total, deposit, balance: money(total - deposit) };
}

export const audCents = (n: number) => `$${n.toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
