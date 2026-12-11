import type { Tone } from "@/components/crm/ui";

export const aud = (n: number) => `$${n.toLocaleString("en-AU", { maximumFractionDigits: 0 })}`;

/** Lead statuses as stored in `quoteRequests.crmStatus` (missing = "new"). */
export type LeadStatus = "new" | "contacted" | "quoted" | "follow_up" | "scheduled" | "booked" | "completed" | "lost";

export const LEAD_STATUS: Record<LeadStatus, { label: string; tone: Tone }> = {
  new: { label: "New", tone: "blue" },
  contacted: { label: "Contacted", tone: "violet" },
  quoted: { label: "Quoted", tone: "amber" },
  follow_up: { label: "Follow-up", tone: "red" },
  scheduled: { label: "Scheduled", tone: "cyan" },
  booked: { label: "Booked", tone: "accent" },
  completed: { label: "Completed", tone: "green" },
  lost: { label: "Lost", tone: "grey" },
};

/** Which website form a lead came from. Main-site form leads carry no source. */
export function sourceLabel(source: string | null) {
  if (!source) return "Website quote form";
  const words = source.replace(/[-_]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** "2026-12-14" → "Sat 14 Dec 2026" (local date, no timezone shift). */
export function moveDateLabel(ymd: string, withYear = true) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return ymd || "—";
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}) });
}

/** Compact age: "now", "8m", "3h", "2d", then a date. */
export function ago(ts: number, now = Date.now()) {
  const s = Math.max(0, (now - ts) / 1000);
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d`;
  return new Date(ts).toLocaleDateString("en-AU", { day: "numeric", month: "short" });
}

/** "just now", "5m ago", "3d ago", or "on 12 Dec" once it's over a week. */
export function agoText(ts: number, now = Date.now()) {
  const a = ago(ts, now);
  return a === "now" ? "just now" : /^\d+[mhd]$/.test(a) ? `${a} ago` : `on ${a}`;
}

export function dateTimeLabel(ts: number) {
  return new Date(ts).toLocaleString("en-AU", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
}

export function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Monday 00:00 of the current week. */
export function startOfWeek() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

/** Last n month labels ending with the current month: ["Jul", …, "Dec"]. */
export function lastMonths(n: number) {
  const now = new Date();
  return Array.from({ length: n }, (_, i) => new Date(now.getFullYear(), now.getMonth() - (n - 1 - i), 1).toLocaleDateString("en-AU", { month: "short" }));
}

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
