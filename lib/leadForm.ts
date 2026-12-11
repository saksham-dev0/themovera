/**
 * Move-detail questions asked by the website's step-two form. The CRM's
 * "New lead" form asks the same ones from this list, so the two never drift.
 */
export const MOVE_DETAIL_SELECTS = [
  {
    name: "propertyType",
    label: "Property type",
    options: ["House", "Apartment / unit", "Townhouse", "Office / commercial", "Storage unit"],
  },
  {
    name: "bedrooms",
    label: "Size of move",
    options: ["Single item", "Studio / 1 bedroom", "2 bedrooms", "3 bedrooms", "4 bedrooms", "5+ bedrooms"],
  },
  {
    name: "pickupAccess",
    label: "Pickup access",
    options: ["Ground floor", "Stairs — 1 level", "Stairs — 2+ levels", "Lift available"],
  },
  {
    name: "dropoffAccess",
    label: "Drop-off access",
    options: ["Ground floor", "Stairs — 1 level", "Stairs — 2+ levels", "Lift available"],
  },
  {
    name: "preferredTime",
    label: "Preferred start time",
    options: ["Morning (7am – 11am)", "Midday (11am – 2pm)", "Afternoon (2pm – 6pm)", "Flexible"],
  },
  {
    name: "packingHelp",
    label: "Packing help needed?",
    options: ["No — I'll pack myself", "Fragile items only", "Full packing service", "Not sure yet"],
  },
] as const;

/** How a manually added lead reached us (stored in `quoteRequests.source`). */
export const MANUAL_LEAD_SOURCES = ["Phone call", "Email", "Walk-in", "Referral", "Social media", "Repeat customer", "Other"] as const;
