/**
 * CRM look-and-feel settings (Panelo-style). Each one is mirrored onto #crm-root
 * as a data attribute that CSS reads, and saved in localStorage. The init script
 * restores them before hydration so the page never flashes the wrong theme.
 */
export const PREFS = {
  mode: { attribute: "data-mode", options: ["light", "dark", "system"], fallback: "system" },
  preset: { attribute: "data-preset", options: ["default", "ember", "graphite", "harbor"], fallback: "default" },
  font: { attribute: "data-font", options: ["inter", "geist", "hanken"], fallback: "inter" },
  width: { attribute: "data-width", options: ["centered", "full"], fallback: "centered" },
  sidebar: { attribute: "data-sidebar", options: ["expanded", "collapsed"], fallback: "expanded" },
} as const;

export type PrefName = keyof typeof PREFS;
export type PrefValue<N extends PrefName> = (typeof PREFS)[N]["options"][number];

export const PREFS_KEY = "crm-prefs";
/** Pre-redesign key that held "light" | "dark"; read once as the mode. */
export const LEGACY_THEME_KEY = "crm-theme";
export const PREFS_EVENT = "crm-prefs-change";

export const PRESETS: { id: PrefValue<"preset">; name: string; swatch: string; note: string }[] = [
  { id: "default", name: "Panelo", swatch: "oklch(0.545 0.196 268)", note: "Indigo on neutral greys" },
  { id: "ember", name: "Ember", swatch: "oklch(0.62 0.19 42)", note: "Warm orange on paper white" },
  { id: "graphite", name: "Graphite", swatch: "oklch(0.24 0 0)", note: "Monochrome ink" },
  { id: "harbor", name: "Harbor", swatch: "oklch(0.55 0.11 195)", note: "Calm teal on cool greys" },
];

/** Runs inline in app/crm/layout.tsx, before hydration. Plain ES5. */
export const prefsInitScript = `(function(p){try{var r=document.getElementById("crm-root");if(!r)return;var s={};try{s=JSON.parse(localStorage.getItem("${PREFS_KEY}")||"{}")||{};}catch(e){}if(!s.mode){var l=localStorage.getItem("${LEGACY_THEME_KEY}");if(l==="light"||l==="dark")s.mode=l;}Object.keys(p).forEach(function(n){var v=s[n];r.setAttribute(p[n].attribute,p[n].options.indexOf(v)>-1?v:p[n].fallback);});var q=matchMedia("(prefers-color-scheme: dark)");var paint=function(){var m=r.getAttribute("data-mode");r.classList.toggle("crm-dark",m==="dark"||(m==="system"&&q.matches));};paint();q.addEventListener("change",function(){if(r.getAttribute("data-mode")==="system"){paint();window.dispatchEvent(new Event("${PREFS_EVENT}"));}});}catch(e){}})(${JSON.stringify(PREFS)});`;
