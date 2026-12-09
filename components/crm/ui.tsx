"use client";

import {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
  useEffect,
  useId,
  useState,
} from "react";
import { Icon, type IconName } from "./icons";

/**
 * CRM controls in the Panelo style (paneloui.com): shadcn-like 36px controls
 * (32px small) with 8px radius and a hairline + xs shadow, 12px-radius cards
 * on a tinted ground, segmented tabs, pill filters, one accent for the primary
 * action. Every colour is a `crm-*` token, so modes and presets all work.
 */

type BtnVariant = "primary" | "secondary" | "ghost" | "danger" | "outline";
const btnVariants: Record<BtnVariant, string> = {
  primary:
    "bg-crm-accent text-crm-on-accent border-transparent hover:bg-crm-accent-hover shadow-crm-xs bg-linear-to-b from-white/[0.08] to-transparent",
  secondary: "bg-crm-surface text-crm-ink border-crm-border hover:bg-crm-fill shadow-crm-xs",
  outline: "bg-transparent text-crm-ink border-crm-border hover:bg-crm-fill",
  ghost: "bg-transparent text-crm-ink-600 border-transparent hover:bg-crm-fill hover:text-crm-ink",
  danger: "bg-crm-surface text-crm-red-fg border-crm-border shadow-crm-xs hover:border-crm-red/40 hover:bg-crm-red-bg",
};

export function Btn({
  variant = "primary",
  size = "md",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: "sm" | "md" }) {
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border font-medium leading-none transition-[background-color,border-color,box-shadow] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none whitespace-nowrap outline-none focus-visible:ring-[3px] focus-visible:ring-crm-accent/30 [&_svg]:shrink-0 ${
        size === "sm" ? "h-8 px-3 text-[13px]" : "h-9 px-3.5 text-sm"
      } ${btnVariants[variant]} ${className}`}
      {...props}
    />
  );
}

/** Shared link-button look (for <a>/<Link> that behave like a secondary button). */
export const linkBtn =
  "inline-flex h-8 items-center gap-1.5 rounded-lg border border-crm-border bg-crm-surface px-3 text-[13px] font-medium text-crm-ink no-underline shadow-crm-xs transition-colors hover:bg-crm-fill";

const field =
  "w-full min-w-0 h-9 rounded-lg border border-crm-border bg-crm-surface px-3 font-sans text-sm text-crm-ink shadow-crm-xs outline-none transition-[border-color,box-shadow] placeholder:text-crm-ink-400 focus:border-crm-accent focus:ring-[3px] focus:ring-crm-accent/20 disabled:opacity-60 disabled:bg-crm-fill";

export function TextInput({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${field} ${className}`} {...props} />;
}

/** Search field with a leading icon (mockup header search). */
export function SearchInput({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={`relative flex min-w-0 items-center ${className}`}>
      <Icon name="search" size={15} className="pointer-events-none absolute left-3 text-crm-ink-400" />
      <span className="sr-only">{props["aria-label"] ?? props.placeholder ?? "Search"}</span>
      <input type="search" className={`${field} pl-9`} {...props} />
    </label>
  );
}

export function TextArea({ className = "", ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`${field} h-auto py-2 resize-y ${className}`} {...props} />;
}

/**
 * Native select with the browser arrow removed and our own chevron pinned to
 * the right edge, vertically centred — so every dropdown lines up.
 */
export function SelectInput({
  className = "",
  fieldClassName = "",
  size = "md",
  ...props
}: Omit<SelectHTMLAttributes<HTMLSelectElement>, "size"> & { fieldClassName?: string; size?: "sm" | "md" }) {
  const sm = size === "sm";
  return (
    <div className={`relative min-w-0 ${/(^|\s)!?w-/.test(className) ? "" : "w-full"} ${className}`}>
      <select
        className={`${field} appearance-none cursor-pointer truncate ${sm ? "!h-8 !pl-2.5 !pr-7 !text-[13px] font-medium" : "pr-9"} ${fieldClassName}`}
        {...props}
      />
      <Chevron className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-current opacity-60 ${sm ? "right-2.5" : "right-3"}`} />
    </div>
  );
}

export function Chevron({ className = "", dir = "down" }: { className?: string; dir?: "down" | "left" | "right" }) {
  const rot = dir === "left" ? "rotate-90" : dir === "right" ? "-rotate-90" : "";
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden className={`${rot} ${className}`}>
      <path d="M2.5 4.5 6 8l3.5-3.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Underline tabs: ink label + 2px accent rule on the active tab. */
export function Tabs<T extends string>({
  value,
  onChange,
  items,
}: {
  value: T;
  onChange: (v: T) => void;
  items: { id: T; label: ReactNode; badge?: number }[];
}) {
  return (
    <div className="inline-flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-lg bg-crm-fill p-[3px]" role="tablist">
      {items.map((t) => {
        const on = t.id === value;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(t.id)}
            className={`flex h-[30px] shrink-0 items-center gap-2 rounded-md px-3 text-[13px] font-medium cursor-pointer transition-colors ${
              on ? "bg-crm-surface text-crm-ink shadow-crm-sm" : "bg-transparent text-crm-ink-600 hover:text-crm-ink"
            }`}
          >
            {t.label}
            {t.badge ? (
              <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-medium leading-none tabular-nums ${on ? "bg-crm-accent-tint text-crm-accent-deep" : "bg-crm-fill-2 text-crm-ink-600"}`}>
                {t.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/** Segmented control (mockup date-range switcher). */
export function Segmented<T extends string>({
  value,
  onChange,
  items,
}: {
  value: T;
  onChange: (v: T) => void;
  items: { id: T; label: ReactNode }[];
}) {
  return (
    <div role="group" className="inline-flex gap-0.5 rounded-lg bg-crm-fill p-[3px]">
      {items.map((t) => {
        const on = t.id === value;
        return (
          <button
            key={t.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(t.id)}
            className={`h-[30px] rounded-md px-3 text-[13px] font-medium cursor-pointer transition-colors ${
              on ? "bg-crm-surface text-crm-ink shadow-crm-sm" : "bg-transparent text-crm-ink-600 hover:text-crm-ink"
            }`}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

/** Pill toggle used for quick filters (Panelo filter pill; pressed = accent tint). */
export function FilterButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium cursor-pointer shadow-crm-xs transition-colors ${
        active
          ? "border-crm-accent/30 bg-crm-accent-tint text-crm-accent-deep"
          : "border-crm-border bg-crm-surface text-crm-ink-600 hover:bg-crm-fill hover:text-crm-ink"
      }`}
    >
      {children}
    </button>
  );
}

/**
 * Number input that lets you clear and retype without snapping to 0, and
 * only reports finite numbers.
 */
export function NumberInput({
  value,
  onChange,
  step = 1,
  min = 0,
  max,
  prefix,
  suffix,
  className = "",
  ...rest
}: {
  value: number;
  onChange: (n: number) => void;
  step?: number;
  min?: number;
  max?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "min" | "max" | "step" | "prefix">) {
  const [draft, setDraft] = useState(String(value));
  const [prev, setPrev] = useState(value);
  // Follow outside changes (e.g. "Apply recommendation") without clobbering typing.
  if (value !== prev) {
    setPrev(value);
    if (Number(draft) !== value) setDraft(String(value));
  }
  return (
    <div
      className={`flex h-9 items-stretch rounded-lg border border-crm-border bg-crm-surface shadow-crm-xs transition-[border-color,box-shadow] focus-within:border-crm-accent focus-within:ring-[3px] focus-within:ring-crm-accent/20 ${className}`}
    >
      {prefix && <span className="grid place-items-center pl-3 text-sm text-crm-ink-400">{prefix}</span>}
      <input
        type="number"
        inputMode="decimal"
        step={step}
        min={min}
        max={max}
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          const n = Number(e.target.value);
          if (e.target.value !== "" && Number.isFinite(n)) onChange(n);
        }}
        onBlur={() => {
          if (draft === "" || !Number.isFinite(Number(draft))) setDraft(String(value));
        }}
        className="w-full min-w-0 bg-transparent px-2.5 first:pl-3 text-sm text-crm-ink outline-none tabular-nums"
        {...rest}
      />
      {suffix && <span className="grid place-items-center pr-3 text-xs text-crm-ink-400 whitespace-nowrap">{suffix}</span>}
    </div>
  );
}

export function Field({
  label,
  hint,
  children,
  className = "",
}: {
  label: string;
  hint?: ReactNode;
  children: (id: string) => ReactNode;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={`flex min-w-0 flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="text-sm font-medium leading-none text-crm-ink">
        {label}
      </label>
      {children(id)}
      {hint && <div className="text-xs text-crm-ink-400">{hint}</div>}
    </div>
  );
}

/** Status pill. Callers pass bg/text (and a matching border) colours. */
export function Chip({ className = "", children }: { className?: string; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${className}`}>
      {children}
    </span>
  );
}

/** Neutral meta pill (dates, sizes, counts). */
export const metaChip = "border-crm-border bg-crm-fill text-crm-ink-600";

export function Panel({
  title,
  sub,
  actions,
  children,
  className = "",
  pad = true,
}: {
  title?: ReactNode;
  sub?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  pad?: boolean;
}) {
  return (
    <section className={`min-w-0 rounded-xl border border-crm-border bg-crm-surface shadow-crm-xs ${className}`}>
      {(title || actions) && (
        <header className={`flex min-h-[52px] flex-wrap items-center gap-x-2 gap-y-1 px-5 pt-3.5 ${pad ? "pb-0" : "pb-3 border-b border-crm-border"}`}>
          {title && <h2 className="m-0 text-sm font-semibold tracking-[-0.01em] text-crm-ink">{title}</h2>}
          {sub && <span className="text-[13px] text-crm-ink-400">{sub}</span>}
          {actions && <div className="ml-auto flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={pad ? "px-5 pb-5 pt-3.5" : ""}>{children}</div>
    </section>
  );
}

/** Small "Label →" link used in panel headers. */
export const panelLink =
  "inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[13px] font-medium text-crm-ink-600 no-underline transition-colors hover:bg-crm-fill hover:text-crm-ink";

export function Stat({
  label,
  value,
  sub,
  tone = "default",
  icon,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: "default" | "warn" | "good";
  icon?: IconName;
}) {
  const subCls = tone === "warn" ? "text-crm-red-fg" : tone === "good" ? "text-crm-green-fg" : "text-crm-ink-400";
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-crm-border bg-crm-surface p-4 shadow-crm-xs">
      <span className="flex items-center gap-2 text-[13px] text-crm-ink-600">
        {icon && <Icon name={icon} size={15} strokeWidth={1.8} className="text-crm-ink-400" />}
        <span className="truncate">{label}</span>
      </span>
      <span className="text-2xl font-semibold leading-none tracking-tight tabular-nums text-crm-ink">{value}</span>
      {sub && <span className={`text-xs ${subCls}`}>{sub}</span>}
    </div>
  );
}

/** The one highlighted (dark accent) card per page. */
export function HeroStat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-xl bg-crm-hero bg-linear-to-br from-white/15 via-transparent to-black/10 px-5 py-[18px] text-white shadow-crm-sm">
      <span className="text-[13px] text-crm-hero-muted">{label}</span>
      <span className="text-[32px] font-semibold leading-none tracking-tight tabular-nums">{value}</span>
      {sub && <span className="text-xs text-crm-hero-muted">{sub}</span>}
    </div>
  );
}

/** Large stat card that sits beside a HeroStat. */
export function BigStat({ label, value, sub, tone = "default" }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "default" | "warn" }) {
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-crm-border bg-crm-surface px-5 py-[18px] shadow-crm-xs">
      <span className="text-[13px] text-crm-ink-600">{label}</span>
      <span className="text-[32px] font-semibold leading-none tracking-tight tabular-nums text-crm-ink">{value}</span>
      {sub && (
        <span className={`flex items-center gap-1.5 text-xs ${tone === "warn" ? "text-crm-amber-fg" : "text-crm-ink-600"}`}>
          {tone === "warn" && <span className="h-1.5 w-1.5 rounded-full bg-crm-amber" aria-hidden />}
          {sub}
        </span>
      )}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  wide = false,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="animate-crm-fade fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:p-10" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        className={`animate-crm-pop w-full ${wide ? "max-w-3xl" : "max-w-lg"} overflow-hidden rounded-xl border border-crm-border bg-crm-surface shadow-crm-dialog`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-5 pb-1 pt-4">
          <h3 className="m-0 text-base font-semibold tracking-[-0.01em] text-crm-ink">{title}</h3>
          <CloseBtn onClick={onClose} />
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-crm-border px-5 py-3.5">{footer}</div>}
      </div>
    </div>
  );
}

export function CloseBtn({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Close"
      className="-mr-1.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-crm-ink-400 transition-colors hover:bg-crm-fill hover:text-crm-ink cursor-pointer"
    >
      <Icon name="x" size={16} />
    </button>
  );
}

export function Drawer({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="animate-crm-fade fixed inset-0 z-40 flex justify-end bg-black/40" onMouseDown={onClose}>
      <aside
        className="animate-crm-slide h-full w-full max-w-2xl overflow-y-auto border-l border-crm-border bg-crm-ground shadow-crm-dialog sm:my-2 sm:mr-2 sm:h-[calc(100%-1rem)] sm:rounded-xl sm:border"
        onMouseDown={(e) => e.stopPropagation()}
      >
        {children}
      </aside>
    </div>
  );
}

/** Inline alert (errors / notices). */
export function Notice({ tone = "error", className = "", children }: { tone?: "error" | "success" | "info" | "warn"; className?: string; children: ReactNode }) {
  const cls =
    tone === "error"
      ? "border-crm-red/20 bg-crm-red-bg text-crm-red-fg"
      : tone === "success"
        ? "border-crm-green/25 bg-crm-green-bg text-crm-green-fg"
        : tone === "warn"
          ? "border-crm-amber/30 bg-crm-amber-bg text-crm-amber-fg"
          : "border-crm-accent/20 bg-crm-accent-tint text-crm-accent-deep";
  const icon = tone === "success" ? "check" : tone === "info" ? "eye" : "alert";
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-[13px] font-medium ${cls} ${className}`}>
      <Icon name={icon} size={15} className="mt-px shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-crm-line bg-crm-surface/60 px-4 py-12 text-center text-sm text-crm-ink-600">
      <span className="grid h-10 w-10 place-items-center rounded-lg border border-crm-border bg-crm-surface text-crm-ink-400 shadow-crm-xs">
        <Icon name="search" size={18} />
      </span>
      <div className="max-w-sm">{children}</div>
    </div>
  );
}

export function Loading() {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-crm-ink-400" role="status">
      <Spinner />
      Loading…
    </div>
  );
}

export function Spinner({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="animate-spin" aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.5" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

/** Initials for avatars. */
export function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join("") || "?"
  );
}

/** Shows Convex errors in plain words. */
export function errorText(e: unknown) {
  const data = (e as { data?: unknown })?.data;
  if (typeof data === "string") return data;
  return e instanceof Error ? e.message.replace(/^\[.*?\]\s*/, "").split("\n")[0] : "Something went wrong.";
}
