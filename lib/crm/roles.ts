import type { IconName } from "@/components/crm/icons";

/**
 * Who sees what. Every role gets its own dashboard and its own sidebar; admin
 * sees all of it. Swap these lists and the sidebar, the ⌘K menu, the
 * breadcrumb and the page guard all follow.
 */
export type Role = "admin" | "sales" | "operations" | "accounts";
export type Desk = Exclude<Role, "admin">;

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Admin",
  sales: "Sales",
  operations: "Operations",
  accounts: "Accounts",
};

export const DESKS: Desk[] = ["sales", "operations", "accounts"];

export type NavItem = {
  /** URL segment under /crm ("" is the dashboard). */
  slug: string;
  label: string;
  icon: IconName;
  /** One line for the page header / placeholder. */
  blurb: string;
  /** Roles allowed in. Admin is always allowed. */
  roles: Desk[] | "admin-only" | "everyone";
};

export type NavGroup = { label: string; items: NavItem[] };

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "",
    items: [{ slug: "", label: "Dashboard", icon: "dashboard", blurb: "Your day at a glance.", roles: "everyone" }],
  },
  {
    label: "Sales",
    items: [
      { slug: "leads", label: "Leads", icon: "inbox", blurb: "New enquiries and where each one stands.", roles: ["sales"] },
      { slug: "quotes", label: "Quotes", icon: "file", blurb: "Estimates drafted, sent and accepted.", roles: ["sales"] },
      { slug: "follow-ups", label: "Follow-ups", icon: "phone", blurb: "Saved and sent quotes still waiting on a deposit.", roles: ["sales"] },
    ],
  },
  {
    label: "Operations",
    items: [
      { slug: "jobs", label: "Jobs", icon: "truck", blurb: "Booked moves from confirmation to completion.", roles: ["operations"] },
      { slug: "schedule", label: "Schedule", icon: "calendar", blurb: "Scheduled jobs on a calendar.", roles: ["operations"] },
      { slug: "crews", label: "Crews", icon: "hardHat", blurb: "Movers, drivers and availability.", roles: ["operations"] },
      { slug: "job-invoices", label: "Invoice", icon: "receipt", blurb: "Invoice each scheduled job: timesheet, client charges and crew charges.", roles: ["operations"] },
    ],
  },
  {
    label: "Accounts",
    items: [
      { slug: "invoices", label: "Invoices", icon: "receipt", blurb: "Paid and outstanding customer invoices.", roles: ["accounts"] },
      { slug: "payments", label: "Payments", icon: "card", blurb: "Deposits and invoice payments received from customers.", roles: ["accounts"] },
      { slug: "payouts", label: "Payouts", icon: "wallet", blurb: "Crew and sub-contractor pay for each invoiced job.", roles: ["accounts"] },
      { slug: "reports", label: "Reports", icon: "chart", blurb: "Revenue, margin, cash flow and money owed.", roles: ["accounts"] },
    ],
  },
  {
    label: "Workspace",
    items: [
      { slug: "team", label: "Team", icon: "shield", blurb: "Staff accounts and roles.", roles: "admin-only" },
      { slug: "settings", label: "Settings", icon: "settings", blurb: "Appearance and preferences.", roles: "everyone" },
    ],
  },
];

export const NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

export const href = (slug: string) => (slug ? `/crm/${slug}` : "/crm");

export function canSee(item: NavItem, role: Role) {
  if (role === "admin" || item.roles === "everyone") return true;
  if (item.roles === "admin-only") return false;
  return item.roles.includes(role);
}

/** The sidebar for one role: groups it can't use are dropped entirely. */
export function navFor(role: Role): NavGroup[] {
  return NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => canSee(i, role)) })).filter((g) => g.items.length);
}

export const itemFor = (slug: string) => NAV_ITEMS.find((i) => i.slug === slug);
