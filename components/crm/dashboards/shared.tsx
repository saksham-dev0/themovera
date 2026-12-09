"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { shortDate } from "@/lib/crm/format";

export function greeting(now: number, name: string) {
  const h = Number(new Date(now).toLocaleString("en-AU", { hour: "numeric", hour12: false, timeZone: "Australia/Melbourne" }));
  return `${h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"}, ${name.split(" ")[0]}`;
}

export function todayLabel(now: number) {
  return new Date(now).toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long", timeZone: "Australia/Melbourne" });
}

/** Compact response-time label: 45m, 3h. */
export function mins(n: number | null) {
  if (n === null) return "—";
  return n < 120 ? `${n}m` : `${Math.round(n / 60)}h`;
}

/** Days between two YYYY-MM-DD strings (b − a). */
export function dayDiff(a: string, b: string) {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
}

/** "Today", "Tomorrow", "Yesterday", "3 days ago", or a short date. */
export function relDay(date: string, today: string) {
  const d = dayDiff(today, date);
  if (d === 0) return "Today";
  if (d === 1) return "Tomorrow";
  if (d === -1) return "Yesterday";
  if (d < 0 && d > -8) return `${-d} days ago`;
  return shortDate(date);
}

export function weekday(date: string) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-AU", { weekday: "short", timeZone: "UTC" });
}

/** Label / bar / value row used for pipelines, sources and loads. */
export function BarRow({
  label,
  dot,
  value,
  max,
  bar = "bg-crm-accent",
  href,
  right,
  labelWidth = 150,
}: {
  label: ReactNode;
  dot?: string;
  value: number;
  max: number;
  bar?: string;
  href?: string;
  right?: ReactNode;
  labelWidth?: number;
}) {
  const body = (
    <>
      <span className="flex min-w-0 items-center gap-2 text-[13px] text-crm-ink-600">
        {dot && <span className={`h-2 w-2 shrink-0 rounded-[2px] ${dot}`} />}
        <span className="truncate">{label}</span>
      </span>
      <span className="h-2 overflow-hidden rounded-full bg-crm-fill">
        <span className={`block h-full rounded-full ${bar}`} style={{ width: `${Math.min(100, (value / Math.max(1, max)) * 100)}%` }} />
      </span>
      <span className="text-right text-[13px] font-semibold tabular-nums text-crm-ink">{right ?? value}</span>
    </>
  );
  const cls = "-mx-2 grid items-center gap-3 rounded-lg px-2 py-1.5 no-underline";
  const style = { gridTemplateColumns: `${labelWidth}px 1fr 56px` };
  return href ? (
    <Link href={href} className={`${cls} transition-colors hover:bg-crm-hover`} style={style}>
      {body}
    </Link>
  ) : (
    <div className={cls} style={style}>
      {body}
    </div>
  );
}

/** One row in a panel list: optional leading block, two lines of text, trailing bits. */
export function Row({ lead, title, sub, trail, href }: { lead?: ReactNode; title: ReactNode; sub?: ReactNode; trail?: ReactNode; href?: string }) {
  const text = (
    <>
      {lead}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-sm font-medium text-crm-ink">{title}</span>
        {sub && <span className="truncate text-xs text-crm-ink-600">{sub}</span>}
      </div>
    </>
  );
  // The trail (call/text links, buttons) sits beside the row link, never inside it:
  // HTML doesn't allow <a> or <button> nested in an <a>.
  return (
    <li className="-mx-2 flex items-center gap-2 rounded-lg border-t border-crm-fill px-2 transition-colors first:border-t-0 has-[>a:hover]:bg-crm-hover">
      {href ? (
        <Link href={href} className="flex min-w-0 flex-1 items-center gap-3 py-2.5 no-underline">
          {text}
        </Link>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-3 py-2.5">{text}</div>
      )}
      {trail && <div className="flex shrink-0 items-center gap-2">{trail}</div>}
    </li>
  );
}

export function List({ children }: { children: ReactNode }) {
  return <ul className="m-0 flex list-none flex-col p-0">{children}</ul>;
}

export function Nothing({ children }: { children: ReactNode }) {
  return <p className="m-0 py-6 text-center text-[13px] text-crm-ink-600">{children}</p>;
}

/** Small square icon button used for call / text links in lists. */
export const iconLink =
  "grid h-8 w-8 place-items-center rounded-lg border border-crm-border bg-crm-surface text-crm-ink-600 no-underline transition-colors hover:bg-crm-hover hover:text-crm-ink";
