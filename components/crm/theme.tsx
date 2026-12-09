"use client";

import { useCallback, useSyncExternalStore } from "react";
import { PREFS, PREFS_EVENT, PREFS_KEY, type PrefName, type PrefValue } from "@/lib/crm/prefs";

/**
 * CRM preferences (mode, accent preset, font, content width, sidebar).
 * The source of truth is the data attribute on #crm-root (set before paint by
 * prefsInitScript); writes update the attribute and localStorage together.
 */
const root = () => document.getElementById("crm-root");

function subscribe(cb: () => void) {
  window.addEventListener(PREFS_EVENT, cb);
  return () => window.removeEventListener(PREFS_EVENT, cb);
}

function readPref<N extends PrefName>(name: N): PrefValue<N> {
  const spec = PREFS[name];
  const raw = root()?.getAttribute(spec.attribute);
  return ((spec.options as readonly string[]).includes(raw ?? "") ? raw : spec.fallback) as PrefValue<N>;
}

function paintMode() {
  const r = root();
  if (!r) return;
  const mode = r.getAttribute(PREFS.mode.attribute);
  const dark = mode === "dark" || (mode === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  r.classList.toggle("crm-dark", dark);
}

export function setPref<N extends PrefName>(name: N, value: PrefValue<N>) {
  root()?.setAttribute(PREFS[name].attribute, value);
  if (name === "mode") paintMode();
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}") || {};
    saved[name] = value;
    localStorage.setItem(PREFS_KEY, JSON.stringify(saved));
  } catch {}
  window.dispatchEvent(new Event(PREFS_EVENT));
}

export function usePref<N extends PrefName>(name: N) {
  const value = useSyncExternalStore(
    subscribe,
    () => readPref(name),
    () => PREFS[name].fallback as PrefValue<N>,
  );
  const set = useCallback((v: PrefValue<N>) => setPref(name, v), [name]);
  return [value, set] as const;
}
