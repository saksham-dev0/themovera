import { emptyDraft, type QuoteDraft } from "@/lib/quote";

/**
 * Unsaved quote work kept in this browser, so a reload (or a crash, or a
 * closed tab) never loses it. One entry per quote, or per lead for a quote
 * that hasn't been saved yet. Cleared when the quote is saved to the server.
 */
type Stored = { draft: QuoteDraft; at: number };

const PREFIX = "crm-quote-draft:";
/** Entries older than this are dropped instead of restored. */
const MAX_AGE_MS = 1000 * 60 * 60 * 24 * 30;

export const localKey = (quoteId: string | undefined, leadId: string) => (quoteId ? `${PREFIX}${quoteId}` : `${PREFIX}new:${leadId}`);

/**
 * Fit any draft (browser copy, server copy, or state from before an update) to
 * the current shape: missing fields get defaults, retired fields are dropped.
 */
export function normalize(raw: unknown): QuoteDraft | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const base = emptyDraft();
  // Only fields the current shape knows survive, so a retired field (e.g. old GST) can't reach the server.
  const obj = <T extends object>(def: T, v: unknown): T => {
    if (!v || typeof v !== "object" || Array.isArray(v)) return def;
    const src = v as Record<string, unknown>;
    const out = { ...def } as Record<string, unknown>;
    for (const k of Object.keys(def)) if (k in src && typeof src[k] === typeof out[k]) out[k] = src[k];
    return out as T;
  };
  const arr = <T,>(v: unknown, def: T[]): T[] => (Array.isArray(v) ? (v as T[]) : def);
  return {
    move: obj(base.move, r.move),
    extraStops: arr(r.extraStops, base.extraStops),
    inventory: arr(r.inventory, base.inventory),
    specialItems: arr(r.specialItems, base.specialItems),
    otherItems: arr(r.otherItems, base.otherItems),
    labour: obj(base.labour, r.labour),
    storage: obj(base.storage, r.storage),
    final: obj(base.final, r.final),
  };
}

export function readLocal(key: string): Stored | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { draft?: unknown; at?: unknown };
    const draft = normalize(parsed.draft);
    const at = typeof parsed.at === "number" ? parsed.at : 0;
    if (!draft || Date.now() - at > MAX_AGE_MS) {
      window.localStorage.removeItem(key);
      return null;
    }
    return { draft, at };
  } catch {
    return null;
  }
}

export function writeLocal(key: string, draft: QuoteDraft) {
  try {
    window.localStorage.setItem(key, JSON.stringify({ draft, at: Date.now() } satisfies Stored));
  } catch {
    // Storage full or blocked (private mode): the quote still saves to the server normally.
  }
}

export function clearLocal(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch {}
}
