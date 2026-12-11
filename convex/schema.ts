import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

/** Extra move detail gathered on the step-2 page after the quote request. */
export const stepTwoDetails = v.object({
  propertyType: v.string(),
  bedrooms: v.string(),
  pickupAccess: v.string(),
  dropoffAccess: v.string(),
  preferredTime: v.string(),
  packingHelp: v.string(),
  specialItems: v.string(),
  notes: v.string(),
});

// ─────────────────────────── CRM validators ───────────────────────────

export const leadStatus = v.union(
  v.literal("new"),
  v.literal("contacted"),
  v.literal("quoted"),
  v.literal("follow_up"),
  v.literal("scheduled"), // survey / call-back / move scheduled with customer
  v.literal("booked"), // closed — won
  v.literal("completed"), // job done and the invoice paid
  v.literal("lost"), // closed — lost
);

export const staffRole = v.union(v.literal("admin"), v.literal("sales"), v.literal("operations"), v.literal("accounts"));

export const activityKind = v.union(
  v.literal("note"),
  v.literal("call"),
  v.literal("email"),
  v.literal("sms"),
  v.literal("status"),
  v.literal("system"),
);

export const resourceKind = v.union(
  v.literal("trucker"),
  v.literal("subcontractor"),
  v.literal("crew"),
);

export const timeSlot = v.union(
  v.literal("early"), // 6–8am
  v.literal("morning"), // 8–11am
  v.literal("midday"), // 11am–1pm
  v.literal("afternoon"), // 1–4pm
  v.literal("evening"), // 4–7pm
);

export const jobStatus = v.union(
  v.literal("unassigned"),
  v.literal("assigned"),
  v.literal("confirmed"),
  v.literal("in_progress"),
  v.literal("completed"),
  v.literal("cancelled"),
);

export const estimateStatus = v.union(
  v.literal("draft"),
  v.literal("sent"),
  v.literal("accepted"),
  v.literal("declined"),
);

const accessDetails = v.object({
  address: v.string(),
  propertyType: v.string(),
  bedrooms: v.string(),
  floor: v.number(),
  access: v.string(), // "Ground", "Stairs", "Lift"
  parkingMetres: v.number(),
});

export const estimateMoveInfo = v.object({
  customerName: v.string(),
  phone: v.string(),
  email: v.string(),
  moveType: v.string(),
  moveDate: v.string(),
  timeSlot,
  pickup: accessDetails,
  dropoff: accessDetails,
  extraStops: v.number(),
  distanceKm: v.number(),
  notes: v.string(),
});

export const estimateInventoryItem = v.object({
  room: v.string(),
  name: v.string(),
  qty: v.number(),
  cubicMetres: v.number(), // per item
  special: v.boolean(), // fragile / heavy / needs extra handling
});

export const estimateLine = v.object({
  name: v.string(),
  qty: v.number(),
  unitPrice: v.number(),
});

export const estimateLabour = v.object({
  crewSize: v.number(),
  trucks: v.number(),
  truckSize: v.string(),
  hourlyRate: v.number(),
  estimatedHours: v.number(),
  minimumHours: v.number(),
  travelHours: v.number(),
  packingHours: v.number(),
  packingRate: v.number(),
  stairFee: v.number(),
  heavyItemFee: v.number(),
});

export const estimateStorage = v.object({
  required: v.boolean(),
  units: v.number(),
  weeks: v.number(),
  weeklyRate: v.number(),
  handlingFee: v.number(),
});

/**
 * Final-quote settings. Hourly rate, crew, trucks and hours live on `labour`
 * (one source of truth) and are edited from the quotation step too.
 */
export const estimateQuotation = v.object({
  pricingType: v.union(v.literal("hourly"), v.literal("fixed")),
  movingFee: v.number(), // call-out / travel fee
  fuelLevy: v.number(),
  fixedPrice: v.number(),
  extraFees: v.array(estimateLine),
  discount: v.number(),
  discountType: v.union(v.literal("amount"), v.literal("percent")),
  includeGst: v.boolean(),
  depositPercent: v.number(),
  validDays: v.number(),
  hoursSpread: v.number(), // ± hours shown as a range
  terms: v.string(),
});

// ─────────────────────────── Billing & accounts ───────────────────────────

export const invoiceStatus = v.union(
  v.literal("draft"),
  v.literal("issued"), // sent to the customer, balance owing
  v.literal("paid"),
  v.literal("void"),
);

/** What actually happened on the day — filled in from the crew's job sheet. */
export const invoiceTimesheet = v.object({
  startTime: v.string(), // HH:MM — crew arrived / clock on
  finishTime: v.string(), // HH:MM — job finished / clock off
  breakMinutes: v.number(), // unpaid breaks taken by the crew
  callOutHours: v.number(), // depot-to-site travel billed at the hourly rate
  minimumHours: v.number(),
});

export const invoiceLine = v.object({
  name: v.string(),
  qty: v.number(),
  unitPrice: v.number(),
});

/** Out-of-pocket job costs: tolls, parking, fuel, materials bought on the day. */
export const invoiceExpense = v.object({
  name: v.string(),
  amount: v.number(),
  /** Passed on to the customer as an invoice line. */
  recharge: v.boolean(),
  /** Set when a sub-contractor paid it — reimbursed on their payout. */
  paidByResourceId: v.optional(v.id("resources")),
});

export const invoicePayment = v.object({
  date: v.string(), // YYYY-MM-DD
  amount: v.number(),
  method: v.string(), // Card, Bank transfer, Cash, Deposit…
  note: v.string(),
});

export const payoutStatus = v.union(
  v.literal("quoted"), // sub-contractor's price for an upcoming job
  v.literal("approved"), // job done, amount final — owed
  v.literal("paid"),
  v.literal("void"),
);

export const payoutDeduction = v.object({
  reason: v.string(),
  amount: v.number(),
});

// ─────────────────────────── Sales quotations ───────────────────────────
// Mirrors the QuoteDraft type in lib/quote.ts.

export const quotationStatus = v.union(v.literal("draft"), v.literal("ready"));

const labourLine = v.object({ name: v.string(), rate: v.number(), hours: v.number(), useTimesheet: v.boolean() });
const adjustment = v.object({ kind: v.string(), note: v.string(), amount: v.number(), person: v.optional(v.string()) });
export const invoiceDraft = v.object({
  timesheet: v.object({ startTime: v.string(), jobHours: v.number(), breakMinutes: v.number(), callOutHours: v.number(), minHours: v.number() }),
  client: v.object({
    labour: v.array(labourLine),
    items: v.array(v.object({ label: v.string(), amount: v.number() })),
    additions: v.array(adjustment),
    deductions: v.array(adjustment),
    platformFeePercent: v.number(),
    depositPaid: v.number(),
    notes: v.string(),
  }),
  crew: v.object({
    labour: v.array(labourLine),
    additions: v.array(adjustment),
    deductions: v.array(adjustment),
    notes: v.string(),
  }),
});

export const quotationDraft = v.object({
  move: v.object({
    customerName: v.string(),
    phone: v.string(),
    email: v.string(),
    moveDate: v.string(),
    movingFrom: v.string(),
    movingTo: v.string(),
    arrivalWindow: v.string(),
    propertyType: v.string(),
    bedrooms: v.string(),
    pickupAccess: v.string(),
    dropoffAccess: v.string(),
    preferredTime: v.string(),
    packingHelp: v.string(),
    notes: v.string(),
  }),
  extraStops: v.array(v.object({ suburb: v.string(), price: v.number() })), // capped server-side
  inventory: v.array(v.object({ room: v.string(), item: v.string(), qty: v.number() })),
  specialItems: v.array(v.object({ item: v.string(), qty: v.number(), price: v.number() })),
  otherItems: v.array(v.object({ item: v.string(), qty: v.number(), price: v.number() })),
  labour: v.object({
    crew: v.number(),
    driverIncluded: v.boolean(),
    truckSize: v.string(),
    trucks: v.number(),
    pricing: v.union(v.literal("hourly"), v.literal("fixed")),
    hourlyRate: v.number(),
    hours: v.number(), // estimated job hours
    callOutHours: v.number(), // depot travel, billed at the hourly rate
    minHours: v.number(), // job + call-out is charged at least this
    fixedPrice: v.number(),
    packing: v.boolean(), // full packing service, charged separately
    packingHours: v.number(),
    packingRate: v.number(),
    stairsFee: v.number(),
    heavyItemFee: v.number(),
  }),
  storage: v.object({
    required: v.boolean(),
    size: v.string(),
    weeks: v.number(),
    weeklyRate: v.number(),
    handlingFee: v.number(),
  }),
  final: v.object({
    basePrice: v.number(),
    discount: v.number(),
    platformFeePercent: v.number(), // % added on top of the price after discount
    deposit: v.number(), // paid before movers are sent out
    validDays: v.number(),
    notes: v.string(),
  }),
});


export default defineSchema({
  feedback: defineTable({
    name: v.string(),
    email: v.string(),
    comment: v.string(),
    mediaStorageId: v.optional(v.id("_storage")),
    mediaType: v.optional(v.union(v.literal("image"), v.literal("video"))),
  }),

  /** Formal complaints raised from the home-page footer grievance form. */
  grievances: defineTable({
    name: v.string(),
    email: v.string(),
    phone: v.string(),
    altPhone: v.optional(v.string()),
    address: v.string(),
    city: v.string(),
    state: v.string(),
    postcode: v.optional(v.string()),
    pickupAddress: v.string(),
    dropoffAddress: v.string(),
    pickupDate: v.string(),
    deliveryDate: v.optional(v.string()),
    bookingNumber: v.optional(v.string()),
    issueType: v.union(
      v.literal("Damage"),
      v.literal("Overcharged"),
      v.literal("Delay"),
      v.literal("Cancellation"),
      v.literal("Movers Behaviour"),
      v.literal("Other"),
    ),
    comments: v.string(),
    /** Customer ticked the "everything above is true" declaration. */
    declarationAccepted: v.boolean(),
    attachmentStorageId: v.optional(v.id("_storage")),
    attachmentName: v.optional(v.string()),
  }),

  quoteRequests: defineTable({
    name: v.string(),
    phone: v.string(),
    email: v.string(),
    moveDate: v.string(),
    movingFrom: v.string(),
    movingTo: v.optional(v.string()),
    source: v.optional(v.string()),
    thankYouEmailSent: v.optional(v.boolean()),

    // Sales reference — one incrementing number per customer, reused by step 2
    // so the sales team sees both emails under the same job.
    reference: v.optional(v.number()),
    // Random secret returned to the browser after step 1; step 2 must present
    // it to attach details, so a document id alone cannot be used to write.
    stepTwoToken: v.optional(v.string()),

    ipAddress: v.optional(v.string()),
    userAgent: v.optional(v.string()),

    stepTwo: v.optional(stepTwoDetails),
    stepTwoCompletedAt: v.optional(v.number()),

    // ── CRM (sales) fields. Optional so existing website leads stay valid;
    // a lead with no crmStatus is treated as "new".
    crmStatus: v.optional(leadStatus),
    ownerId: v.optional(v.id("staff")),
    estimatedValue: v.optional(v.number()),
    nextFollowUp: v.optional(v.string()), // YYYY-MM-DD
    lostReason: v.optional(v.string()),
    /** Free-text explanation the salesperson writes when a lead is dropped. */
    lostNote: v.optional(v.string()),
    statusChangedAt: v.optional(v.number()),
    firstContactAt: v.optional(v.number()),
    crmNotes: v.optional(v.string()),
    /** Set when a staff member keyed the lead in from the CRM (not the website). */
    createdById: v.optional(v.id("staff")),
  })
    .index("by_reference", ["reference"])
    .index("by_token", ["stepTwoToken"])
    .index("by_crmStatus", ["crmStatus"])
    .index("by_ownerId", ["ownerId"]),

  // ─────────────────────────────── CRM ───────────────────────────────

  /** Office users of the /crm dashboard. */
  staff: defineTable({
    name: v.string(),
    email: v.string(), // lower-cased
    role: staffRole,
    passwordHash: v.string(),
    passwordSalt: v.string(),
    active: v.boolean(),
    /** Sales commission, % of booked value (team analytics + accounts). */
    commissionRate: v.optional(v.number()),
    failedLogins: v.optional(v.number()),
    lockedUntil: v.optional(v.number()),
    lastLoginAt: v.optional(v.number()),
    createdAt: v.optional(v.number()),
    /** Last time the welcome (sign-in) email went out. */
    welcomedAt: v.optional(v.number()),
  }).index("by_email", ["email"]),

  /** Login sessions. The token is a 256-bit random string held by the browser. */
  sessions: defineTable({
    staffId: v.id("staff"),
    token: v.string(),
    expiresAt: v.number(),
  })
    .index("by_token", ["token"])
    .index("by_staffId", ["staffId"]),

  /** Timeline of everything that happened to a lead (notes, calls, status changes). */
  leadActivities: defineTable({
    leadId: v.id("quoteRequests"),
    staffId: v.optional(v.id("staff")),
    kind: activityKind,
    body: v.string(),
  }).index("by_leadId", ["leadId"]),

  /** Truckers, sub-contractors and in-house crew that jobs are assigned to. */
  resources: defineTable({
    name: v.string(),
    kind: resourceKind,
    phone: v.string(),
    email: v.optional(v.string()),
    abn: v.optional(v.string()),
    truckSize: v.optional(v.string()),
    crewSize: v.optional(v.number()),
    hourlyCost: v.optional(v.number()),
    notes: v.optional(v.string()),
    active: v.boolean(),
  }).index("by_active", ["active"]),

  /** A booked move scheduled by operations. */
  jobs: defineTable({
    leadId: v.id("quoteRequests"),
    estimateId: v.optional(v.id("estimates")),
    date: v.string(), // YYYY-MM-DD
    timeSlot,
    startTime: v.optional(v.string()), // HH:MM
    status: jobStatus,
    assigneeIds: v.array(v.id("resources")), // a handful at most
    crewSize: v.number(),
    trucks: v.number(),
    truckSize: v.optional(v.string()),
    estimatedHours: v.number(),
    pickupAddress: v.string(),
    dropoffAddress: v.string(),
    customerName: v.string(),
    customerPhone: v.string(),
    opsNotes: v.optional(v.string()),
    createdBy: v.optional(v.id("staff")),
  })
    .index("by_date", ["date"])
    .index("by_leadId", ["leadId"])
    .index("by_status", ["status"]),

  /** Step-by-step quotation built in the Actions tab. */
  estimates: defineTable({
    leadId: v.id("quoteRequests"),
    number: v.number(),
    status: estimateStatus,
    step: v.number(), // furthest step reached, 0-5
    moveInfo: estimateMoveInfo,
    inventory: v.array(estimateInventoryItem), // capped server-side
    materials: v.array(estimateLine),
    labour: estimateLabour,
    storage: estimateStorage,
    quotation: estimateQuotation,
    sentAt: v.optional(v.number()),
    /** Why the customer rejected this quote (required when declined). */
    declineReason: v.optional(v.string()),
    createdBy: v.optional(v.id("staff")),
    updatedBy: v.optional(v.id("staff")),
  })
    .index("by_leadId", ["leadId"])
    .index("by_status", ["status"]),

  /**
   * Customer invoice for a completed job, built by operations from the job
   * sheet (start/finish, breaks, call-out, expenses). One live invoice per job.
   */
  invoices: defineTable({
    jobId: v.id("jobs"),
    leadId: v.id("quoteRequests"),
    number: v.number(),
    status: invoiceStatus,
    customerName: v.string(),
    customerEmail: v.string(),
    customerPhone: v.string(),
    pickupAddress: v.string(),
    dropoffAddress: v.string(),
    jobDate: v.string(), // YYYY-MM-DD
    pricingType: v.union(v.literal("hourly"), v.literal("fixed")),
    hourlyRate: v.number(),
    fixedPrice: v.number(),
    crewSize: v.number(),
    trucks: v.number(),
    truckSize: v.string(),
    timesheet: invoiceTimesheet,
    calloutFee: v.number(), // flat call-out / travel fee
    fuelLevy: v.number(),
    lines: v.array(invoiceLine), // materials + fees, capped server-side
    expenses: v.array(invoiceExpense), // capped server-side
    discount: v.number(), // dollars
    includeGst: v.boolean(),
    payments: v.array(invoicePayment), // deposit + final payments, capped
    dueDays: v.number(),
    notes: v.string(),
    issuedAt: v.optional(v.number()),
    paidAt: v.optional(v.number()),
    createdBy: v.optional(v.id("staff")),
    updatedBy: v.optional(v.id("staff")),
  })
    .index("by_jobId", ["jobId"])
    .index("by_leadId", ["leadId"])
    .index("by_status", ["status"]),

  /**
   * Accounts payable. A "job" row is a sub-contractor / crew member's quote
   * for one job that becomes an approved payout once the job is invoiced; an
   * "adjustment" row is a manual bonus, commission, advance or deduction.
   * Settling a payee marks all their approved rows paid.
   */
  payouts: defineTable({
    type: v.union(v.literal("job"), v.literal("adjustment")),
    resourceId: v.optional(v.id("resources")),
    staffId: v.optional(v.id("staff")),
    payeeName: v.string(),
    jobId: v.optional(v.id("jobs")),
    date: v.string(), // YYYY-MM-DD (job date or adjustment date)
    description: v.string(),
    category: v.string(), // Job, Bonus, Commission, Advance, Damage, …
    rateType: v.union(v.literal("hourly"), v.literal("fixed")),
    rate: v.number(), // $/hr, or the fixed job price
    quotedHours: v.number(),
    actualHours: v.optional(v.number()),
    reimbursements: v.number(),
    deductions: v.array(payoutDeduction), // capped server-side
    /** Final signed amount: gross + reimbursements − deductions (negative = owed to us). */
    net: v.number(),
    status: payoutStatus,
    paidAt: v.optional(v.number()),
    paidMethod: v.optional(v.string()),
    paidRef: v.optional(v.string()),
    createdBy: v.optional(v.id("staff")),
  })
    .index("by_resourceId", ["resourceId"])
    .index("by_staffId", ["staffId"])
    .index("by_jobId", ["jobId"])
    .index("by_status", ["status"]),

  /** Named atomic counters. Currently just the sales reference sequence. */
  /** Sales quotes built in the CRM's 5-step quote wizard. */
  quotations: defineTable({
    leadId: v.id("quoteRequests"),
    number: v.number(),
    status: quotationStatus,
    draft: quotationDraft,
    /** Recomputed on the server from `draft` on every save (lib/quote.ts). */
    total: v.number(),
    createdBy: v.id("staff"),
    updatedBy: v.id("staff"),
    updatedAt: v.number(),
    /** Last time the PDF was emailed to the customer, and to whom. */
    sentAt: v.optional(v.number()),
    sentTo: v.optional(v.string()),
    sentBy: v.optional(v.id("staff")),
    /** Deposit received (Follow-ups → "Mark as paid"). Unset while unpaid. */
    depositPaidAt: v.optional(v.number()),
    depositPaidAmount: v.optional(v.number()),
    depositPaidMethod: v.optional(v.string()),
    depositPaidBy: v.optional(v.id("staff")),
    /** Operations schedule for the booked job (Jobs → Schedule). */
    schedule: v.optional(
      v.object({
        date: v.string(), // YYYY-MM-DD
        arrivalWindow: v.string(),
        crew: v.array(v.string()), // names: picked from the Crews roster or typed in
        trucks: v.array(v.string()), // names/regos until fleet is its own records
        notes: v.string(),
        scheduledBy: v.id("staff"),
        scheduledAt: v.number(),
      }),
    ),
  })
    .index("by_leadId", ["leadId"])
    .index("by_status_and_depositPaidAt", ["status", "depositPaidAt"])
    .index("by_depositPaidAt", ["depositPaidAt"]),

  /** Operations invoice for a scheduled job (Operations → Invoice). One per quote. */
  /** One payment to one crew member or sub-contractor for one job. */
  crewPayouts: defineTable({
    quoteId: v.id("quotations"),
    invoiceId: v.id("jobInvoices"),
    /** Labour line name on the invoice's crew charges. */
    payee: v.string(),
    amount: v.number(),
    method: v.string(),
    note: v.string(),
    paidAt: v.number(),
    paidBy: v.id("staff"),
  })
    .index("by_quoteId", ["quoteId"])
    .index("by_payee", ["payee"])
    .index("by_paidAt", ["paidAt"]),

  jobInvoices: defineTable({
    quoteId: v.id("quotations"),
    number: v.number(),
    status: v.union(v.literal("draft"), v.literal("final")),
    draft: invoiceDraft,
    /** Recomputed on the server from `draft` on every save (lib/invoice.ts). */
    clientTotal: v.number(),
    crewTotal: v.number(),
    createdBy: v.id("staff"),
    updatedBy: v.id("staff"),
    updatedAt: v.number(),
    /** Last time the PDF was emailed to the customer, and to whom. */
    sentAt: v.optional(v.number()),
    sentTo: v.optional(v.string()),
    sentBy: v.optional(v.id("staff")),
    /** Customer paid the invoice: the job is completed. */
    paidAt: v.optional(v.number()),
    paidAmount: v.optional(v.number()),
    paidMethod: v.optional(v.string()),
    paidBy: v.optional(v.id("staff")),
    /** Set once every person on the job has been paid (see crewPayouts). */
    crewPaidAt: v.optional(v.number()),
  })
    .index("by_quoteId", ["quoteId"])
    .index("by_paidAt", ["paidAt"])
    .index("by_status_and_paidAt", ["status", "paidAt"])
    .index("by_crewPaidAt", ["crewPaidAt"])
    .index("by_status_and_crewPaidAt", ["status", "crewPaidAt"]),

  /** Operations roster (Crews page): own crew members and sub-contractors. */
  crewMembers: defineTable({
    kind: v.union(v.literal("crew"), v.literal("subcontractor")),
    name: v.string(), // person (crew) or main contact (sub-contractor)
    phone: v.string(),
    email: v.string(),
    // Crew
    role: v.string(), // see CREW_ROLES
    employment: v.string(), // see EMPLOYMENT_TYPES
    licence: v.string(), // see LICENCE_CLASSES
    // Sub-contractor
    businessName: v.string(),
    abn: v.string(),
    teamSize: v.number(), // people they supply on a job
    ownTruck: v.boolean(),
    truckDetails: v.string(),
    insuranceExpiry: v.string(), // YYYY-MM-DD, public liability
    // Both
    hourlyRate: v.number(),
    notes: v.string(),
    active: v.boolean(),
    createdBy: v.id("staff"),
    updatedAt: v.number(),
  }).index("by_kind", ["kind"]),

  counters: defineTable({
    name: v.string(),
    value: v.number(),
  }).index("by_name", ["name"]),

  jobApplications: defineTable({
    name: v.string(),
    email: v.string(),
    phone: v.string(),
    role: v.union(v.literal("Ground Supervisor"), v.literal("Sub-Contractor"), v.literal("Other")),
    location: v.string(),
    experience: v.string(),
    hasOwnTruck: v.boolean(),
    hasAbn: v.boolean(),
    message: v.string(),
    resumeStorageId: v.optional(v.id("_storage")),
  }),
});
