"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useNow } from "@/lib/crm/useNow";
import { melbourneMidnight, melbourneToday } from "@/lib/melbourne";
import { useSession } from "../session";

/** The last `n` months (Melbourne), oldest first, each with its YYYY-MM key and start timestamp. */
function monthsBack(today: string, n: number) {
  const [y, m] = today.split("-").map(Number);
  return Array.from({ length: n }, (_, k) => {
    const i = y * 12 + (m - 1) - (n - 1 - k);
    const key = `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
    return { key, start: melbourneMidnight(`${key}-01`) };
  });
}

/** Live accounts figures for the dashboards; undefined while loading. */
export function useAccountsDashboard(months = 6) {
  const { token } = useSession();
  const today = melbourneToday(useNow());
  return useQuery(api.crm.accounts.dashboard, { token, today, months: monthsBack(today, months) });
}

export const monthShort = (key: string) => {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-AU", { month: "short" });
};
