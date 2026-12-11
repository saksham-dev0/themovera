"use client";

import { useEffect, useState } from "react";

/** Current time, refreshed every `ms` (default a minute) for "8m ago" labels. */
export function useNow(ms = 60_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return now;
}
