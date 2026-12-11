/**
 * Melbourne "today"/"now" for the CRM and the Convex server (no React, safe
 * to import from convex/). Website forms use the hook in lib/dates.ts.
 */

/** Today in Melbourne as YYYY-MM-DD, whatever timezone the code runs in. */
export function melbourneToday(now = Date.now()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Melbourne", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(now));
}

/** Current hour in Melbourne (0-24, fractional). */
export function melbourneHour(now = Date.now()) {
  const parts = new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Melbourne", hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(new Date(now));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return get("hour") + get("minute") / 60;
}

/** Timestamp of midnight at the start of a Melbourne day (YYYY-MM-DD), allowing for daylight saving. */
export function melbourneMidnight(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  const utc = Date.UTC(y, m - 1, d);
  for (const offset of [11, 10]) {
    const t = utc - offset * 3_600_000;
    if (melbourneToday(t) === ymd && melbourneHour(t) === 0) return t;
  }
  return utc - 10 * 3_600_000;
}
