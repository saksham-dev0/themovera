import { ARRIVAL_WINDOWS } from "@/lib/quote";

/** Local-date helpers for the schedule calendar. Dates are "YYYY-MM-DD". */

export const toYmd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function fromYmd(ymd: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

export function addDays(d: Date, n: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

/** Monday of the week containing `d` (Australian weeks start Monday). */
export function weekStart(d: Date) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return addDays(x, -((x.getDay() + 6) % 7));
}

/** "7am – 9am" → 7, "1pm – 3pm" → 13. */
export function windowStart(w: string): number | null {
  const m = /^(\d{1,2})(am|pm)/i.exec(w.trim());
  if (!m) return null;
  const h = Number(m[1]) % 12;
  return m[2].toLowerCase() === "pm" ? h + 12 : h;
}

/** The arrival window a clicked hour falls into (nearest one outside the range). */
export function windowForHour(hour: number): string {
  let best: string = ARRIVAL_WINDOWS[0];
  for (const w of ARRIVAL_WINDOWS) if ((windowStart(w) ?? 0) <= hour) best = w;
  return best;
}

export function hourLabel(h: number) {
  const hh = ((h + 11) % 12) + 1;
  return `${hh} ${h < 12 || h === 24 ? "AM" : "PM"}`;
}

export function timeLabel(h: number) {
  const whole = Math.floor(h);
  const mins = Math.round((h - whole) * 60);
  const hh = ((whole + 11) % 12) + 1;
  return `${hh}${mins ? `:${String(mins).padStart(2, "0")}` : ""}${whole < 12 ? "am" : "pm"}`;
}
