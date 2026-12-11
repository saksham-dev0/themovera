"use client";

import Link from "next/link";
import { useEffect, useId, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { Icon, type IconName } from "./icons";

/*
 * The CRM page kit, after Panelo Pro (paneloui.com · panelo-crm-template).
 * Every screen takes its surfaces, controls and type from here so they can't drift.
 *
 * Ground   grey behind sidebar + top bar        Sheet  the inset white page
 * Type     22px page title · 14px rows · 13.5px nav/inputs · 12.5px chips/meta
 * Greys    ink at an alpha: fills, hover rows, hairlines on crm-border
 * Colour   only status, people and labels carry colour (tone tokens)
 * Depth    flat: hairline rings, no card shadows; one shadow for popups
 * Motion   cubic-bezier(0.23,1,0.32,1) responses, press scale 0.97
 */

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export const focusRing = "outline-none focus-visible:ring-2 focus-visible:ring-crm-accent/60";
export const press = "transition-[background-color,color,opacity,scale,box-shadow] duration-150 ease-out active:scale-[0.97] motion-reduce:transition-none";
export const popup = "shadow-[0_12px_32px_-8px_rgb(0_0_0/0.18),0_2px_6px_rgb(0_0_0/0.06)]";

/* ─────────────────────────── buttons ─────────────────────────── */

type BtnVariant = "primary" | "accent" | "outline" | "ghost";
const BTN: Record<BtnVariant, string> = {
  /** The one primary action on a surface: solid ink. */
  primary: "bg-crm-ink text-crm-surface hover:opacity-85",
  accent: "bg-crm-accent text-crm-on-accent hover:bg-crm-accent-hover",
  outline: "border border-crm-border bg-crm-surface text-crm-ink hover:bg-crm-fill",
  ghost: "text-crm-ink-600 hover:bg-crm-fill hover:text-crm-ink",
};

export function Btn({
  variant = "primary",
  icon,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; icon?: IconName }) {
  return (
    <button
      type="button"
      {...rest}
      className={cx(
        "inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 text-[13px] font-medium disabled:pointer-events-none disabled:opacity-50",
        BTN[variant],
        press,
        focusRing,
        className,
      )}
    >
      {icon && <Icon name={icon} size={15} />}
      {children}
    </button>
  );
}

export function IconBtn({ icon, label, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...rest}
      className={cx(
        "grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-crm-ink-400 hover:bg-crm-fill hover:text-crm-ink",
        press,
        focusRing,
        className,
      )}
    >
      <Icon name={icon} size={16} />
    </button>
  );
}

/* ─────────────────────────── page chrome ─────────────────────────── */

/** Page padding inside the sheet. Width follows the "content width" preference. */
export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("crm-content mx-auto w-full max-w-[1240px] px-4 pt-7 pb-10 sm:px-6", className)}>{children}</div>;
}

/** 22px title + one-line description, actions on the right. */
export function PageHeader({ title, description, actions }: { title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
      <div className="min-w-0">
        <h1 className="m-0 text-[22px] leading-7 font-semibold tracking-tight text-crm-ink">{title}</h1>
        {description && <p className="m-0 mt-1.5 text-[15px] leading-6 text-crm-ink-600">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-1.5">{actions}</div>}
    </div>
  );
}

export const countSquare =
  "grid h-6 min-w-6 place-items-center rounded-md bg-crm-fill px-1.5 text-[12.5px] tabular-nums text-crm-ink-400";

/** Section heading: 14px title, count square, quiet link to the screen behind it. */
export function SectionHead({ title, count, href, linkLabel = "View all", children }: { title: string; count?: number; href?: string; linkLabel?: string; children?: ReactNode }) {
  return (
    <div className="flex min-h-10 items-center gap-2 pb-2">
      <h2 className="m-0 text-[14px] leading-5 font-medium text-crm-ink">{title}</h2>
      {count !== undefined && <span className={countSquare}>{count}</span>}
      {children}
      {href && (
        <Link
          href={href}
          className={cx("group/link ms-auto -me-2 flex h-8 shrink-0 items-center gap-1 rounded-md px-2 text-[13px] whitespace-nowrap text-crm-ink-400 hover:text-crm-ink", press, focusRing)}
        >
          {linkLabel}
          <Icon name="arrowRight" size={14} className="transition-transform duration-150 group-hover/link:translate-x-0.5" />
        </Link>
      )}
    </div>
  );
}

/** A flat white card on a hairline ring. */
export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx("rounded-xl bg-crm-surface p-4 ring-1 ring-crm-border", className)}>{children}</section>;
}

/** Row on hairlines (Issue Tracker rhythm). */
export const rowClass = "group/row flex min-h-11 items-center gap-3 border-b border-crm-border py-2 last:border-b-0";

/* ─────────────────────────── stats ─────────────────────────── */

export type Stat = {
  label: string;
  value: string;
  icon: IconName;
  href?: string;
  delta?: string;
  /** "up" reads green, "down" red, "flat" grey. Use `good` to flip meaning (e.g. overdue going down is good). */
  trend?: "up" | "down" | "flat";
  good?: boolean;
  since?: string;
  bars?: number[];
};

/** Thin bars, oldest to newest; the last (now) is ink. */
export function Sparkbars({ bars }: { bars: number[] }) {
  const max = Math.max(...bars, 1);
  return (
    <span aria-hidden className="hidden h-8 shrink-0 items-end gap-[3px] select-none sm:flex">
      {bars.map((h, i) => (
        <span key={i} className={cx("w-[2.5px] rounded-[2px]", i === bars.length - 1 ? "bg-crm-ink" : "bg-crm-ink/15")} style={{ height: `${Math.max(8, (h / max) * 100)}%` }} />
      ))}
    </span>
  );
}

function StatBody({ s }: { s: Stat }) {
  const good = s.good ?? s.trend === "up";
  const tone = s.trend === "flat" || !s.trend ? "text-crm-ink-400" : good ? "text-crm-green-fg" : "text-crm-red-fg";
  return (
    <>
      <span className="flex items-center gap-2 text-[13px] text-crm-ink-400">
        <Icon name={s.icon} size={16} className="shrink-0 text-crm-ink-600" />
        <span className="min-w-0 flex-1 truncate">{s.label}</span>
        {s.href && <Icon name="arrowUpRight" size={15} className="opacity-0 transition-opacity group-hover:opacity-100" />}
      </span>
      <span className="flex items-end justify-between gap-3">
        <span className="min-w-0 truncate text-[26px] leading-8 font-semibold tracking-tight tabular-nums text-crm-ink">{s.value}</span>
        {s.bars && <Sparkbars bars={s.bars} />}
      </span>
      {(s.delta || s.since) && (
        <span className="truncate text-[12.5px] text-crm-ink-400">
          {s.delta && <span className={cx("font-medium tabular-nums", tone)}>{s.delta}</span>} {s.since}
        </span>
      )}
    </>
  );
}

const statCard = "group flex min-w-0 flex-col gap-3 rounded-xl bg-crm-surface p-4 ring-1 ring-crm-border";

export function StatCards({ stats }: { stats: Stat[] }) {
  return (
    <section aria-label="Key figures" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {stats.map((s) =>
        s.href ? (
          <Link key={s.label} href={s.href} className={cx(statCard, "hover:ring-crm-line", press, focusRing)}>
            <StatBody s={s} />
          </Link>
        ) : (
          <div key={s.label} className={statCard}>
            <StatBody s={s} />
          </div>
        ),
      )}
    </section>
  );
}

/** Horizontal bar split into parts. */
export function SplitBar({ parts }: { parts: { label: string; value: number; className: string }[] }) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  return (
    <div>
      <div className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full">
        {parts.map((p) => (
          <span key={p.label} className={p.className} style={{ width: `${(p.value / total) * 100}%` }} />
        ))}
      </div>
      <ul className="m-0 mt-3 flex list-none flex-wrap gap-x-4 gap-y-1.5 p-0 text-[12.5px] text-crm-ink-400">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-1.5">
            <span className={cx("size-2 rounded-full", p.className)} />
            {p.label} <span className="font-medium tabular-nums text-crm-ink">{p.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Simple column chart; the last column (current period) is accent. */
export function Columns({ data, format = (n) => String(n), height = 160 }: { data: { label: string; value: number }[]; format?: (n: number) => string; height?: number }) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="flex items-end gap-2" style={{ height }} role="img" aria-label={data.map((d) => `${d.label} ${format(d.value)}`).join(", ")}>
      {data.map((d, i) => (
        <div key={d.label} className="group/col flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
          <span className="text-[11px] tabular-nums text-crm-ink-400 opacity-0 transition-opacity group-hover/col:opacity-100">{format(d.value)}</span>
          <span
            className={cx("w-full max-w-9 rounded-md", i === data.length - 1 ? "bg-crm-accent" : "bg-crm-ink/10 group-hover/col:bg-crm-ink/20")}
            style={{ height: `${Math.max(3, (d.value / max) * 100)}%` }}
          />
          <span className="text-[11.5px] text-crm-ink-400">{d.label}</span>
        </div>
      ))}
    </div>
  );
}

export function Progress({ value, className = "bg-crm-accent" }: { value: number; className?: string }) {
  return (
    <span className="block h-1.5 w-full overflow-hidden rounded-full bg-crm-fill">
      <span className={cx("block h-full rounded-full", className)} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </span>
  );
}

/* ─────────────────────────── chips, people ─────────────────────────── */

export type Tone = "grey" | "green" | "amber" | "red" | "blue" | "violet" | "cyan" | "accent";
const TONE: Record<Tone, string> = {
  grey: "bg-crm-fill text-crm-ink-600",
  green: "bg-crm-green-bg text-crm-green-fg",
  amber: "bg-crm-amber-bg text-crm-amber-fg",
  red: "bg-crm-red-bg text-crm-red-fg",
  blue: "bg-crm-blue-bg text-crm-blue-fg",
  violet: "bg-crm-violet-bg text-crm-violet-fg",
  cyan: "bg-crm-cyan-bg text-crm-cyan-fg",
  accent: "bg-crm-accent-tint text-crm-accent-deep",
};
const DOT: Record<Tone, string> = {
  grey: "bg-crm-ink-400",
  green: "bg-crm-green",
  amber: "bg-crm-amber",
  red: "bg-crm-red",
  blue: "bg-crm-blue",
  violet: "bg-crm-violet",
  cyan: "bg-crm-cyan",
  accent: "bg-crm-accent",
};

export function Chip({ tone = "grey", dot, children }: { tone?: Tone; dot?: boolean; children: ReactNode }) {
  return (
    <span className={cx("inline-flex h-[22px] shrink-0 items-center gap-1.5 rounded-md px-1.5 text-[12px] font-medium whitespace-nowrap", TONE[tone])}>
      {dot && <span className={cx("size-1.5 rounded-full", DOT[tone])} />}
      {children}
    </span>
  );
}

export const dotClass = (tone: Tone) => DOT[tone];

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

const FACE_TONES: Tone[] = ["blue", "violet", "green", "cyan", "amber"];

/** Initials on a tone tile; the tone is stable per name. */
export function Face({ name, size = "size-7", className }: { name: string; size?: string; className?: string }) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const tone = FACE_TONES[h % FACE_TONES.length];
  return (
    <span aria-hidden className={cx("grid shrink-0 place-items-center rounded-[7px] text-[11px] font-semibold", TONE[tone], size, className)}>
      {initials(name)}
    </span>
  );
}

/* ─────────────────────────── states ─────────────────────────── */

/** Two centred lines, no illustration, no card. */
export function EmptyState({ icon, title, description, action }: { icon?: IconName; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1 px-6 py-16 text-center">
      {icon && (
        <span className="mb-3 grid size-10 place-items-center rounded-xl bg-crm-fill text-crm-ink-400">
          <Icon name={icon} size={18} />
        </span>
      )}
      <p className="m-0 text-[14px] font-medium text-crm-ink">{title}</p>
      {description && <p className="m-0 max-w-sm text-[13px] text-crm-ink-400">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Spinner({ size = 16 }: { size?: number }) {
  return <span aria-hidden className="inline-block animate-spin rounded-full border-2 border-crm-line border-t-crm-ink" style={{ width: size, height: size }} />;
}

/** Segmented control (Panelo "pill you're on lifts to white"). */
export function Segmented<T extends string>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: { id: T; label: string }[]; label?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex h-8 items-center gap-0.5 rounded-lg bg-crm-fill p-0.5">
      {items.map((it) => {
        const on = it.id === value;
        return (
          <button
            key={it.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(it.id)}
            className={cx(
              "h-7 cursor-pointer rounded-md px-2.5 text-[13px]",
              on ? "bg-crm-surface font-medium text-crm-ink shadow-[0_1px_2px_rgb(0_0_0/0.08),0_0_0_0.5px_rgb(0_0_0/0.06)]" : "text-crm-ink-600 hover:text-crm-ink",
              press,
              focusRing,
            )}
          >
            {it.label}
          </button>
        );
      })}
    </div>
  );
}

/* ─────────────────────────── forms ─────────────────────────── */

export function Field({ label, required, children, className }: { label: string; required?: boolean; children: (id: string) => ReactNode; className?: string }) {
  const id = useId();
  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-[13px] font-medium text-crm-ink">
        {label}
        {required && <span className="ms-0.5 text-crm-red-fg">*</span>}
      </label>
      {children(id)}
    </div>
  );
}

export function TextInput({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...rest}
      className={cx(
        "h-9 w-full rounded-lg border border-crm-border bg-crm-surface px-3 text-[13.5px] text-crm-ink placeholder:text-crm-ink-400 focus:border-crm-accent focus:ring-2 focus:ring-crm-accent/20 focus:outline-none",
        className,
      )}
    />
  );
}

const inputBase =
  "w-full rounded-lg border border-crm-border bg-crm-surface px-3 text-[13.5px] text-crm-ink placeholder:text-crm-ink-400 focus:border-crm-accent focus:ring-2 focus:ring-crm-accent/20 focus:outline-none";

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className="relative block">
      <select {...rest} className={cx(inputBase, "h-9 cursor-pointer appearance-none pr-8", className)}>
        {children}
      </select>
      <Icon name="chevron-down" size={14} className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-crm-ink-400" />
    </span>
  );
}

export function TextArea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...rest} className={cx(inputBase, "min-h-20 resize-y py-2 leading-5", className)} />;
}

/** Centred modal: dimmed ground, Esc / backdrop closes, body scrolls, footer sticks. */
export function Dialog({ title, description, onClose, footer, children, width = "max-w-[640px]" }: { title: string; description?: string; onClose: () => void; footer?: ReactNode; children: ReactNode; width?: string }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto px-4 py-[6vh]">
      <button type="button" aria-label="Close" className="animate-crm-fade fixed inset-0 cursor-default bg-black/30" onClick={onClose} />
      <div role="dialog" aria-modal aria-label={title} className={cx("animate-crm-pop relative flex max-h-[88vh] w-full flex-col overflow-hidden rounded-2xl bg-crm-surface ring-1 ring-crm-border", popup, width)}>
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-crm-border px-5 py-4">
          <div>
            <h2 className="m-0 text-[16px] font-semibold tracking-tight text-crm-ink">{title}</h2>
            {description && <p className="m-0 mt-0.5 text-[13px] text-crm-ink-400">{description}</p>}
          </div>
          <IconBtn icon="x" label="Close" onClick={onClose} className="-me-1.5 -mt-1" />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">{children}</div>
        {footer && <div className="flex shrink-0 items-center justify-end gap-2 border-t border-crm-border bg-crm-hover px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="flex items-start gap-2 rounded-lg bg-crm-red-bg px-3 py-2.5 text-[13px] text-crm-red-fg">
      <Icon name="alert" size={15} className="mt-px shrink-0" />
      {children}
    </div>
  );
}

export function errorText(e: unknown) {
  const data = (e as { data?: unknown })?.data;
  if (typeof data === "string") return data;
  return e instanceof Error ? e.message.replace(/^\[.*?\]\s*/, "").split("\n")[0] : "Something went wrong.";
}

/* ─────────────────────────── numbers ─────────────────────────── */

/**
 * Number box that keeps what's being typed ("12.", "") while reporting a
 * number upward. Empty reads as 0. Optional "$" prefix / unit suffix.
 */
export function NumInput({
  value,
  onChange,
  prefix,
  suffix,
  step = "any",
  min = 0,
  className,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "prefix" | "min"> & { value: number; onChange: (n: number) => void; prefix?: string; suffix?: string; min?: number }) {
  const [text, setText] = useState(value ? String(value) : "");
  const parsed = text.trim() === "" ? 0 : Number(text);
  // Show the typed text while it still means `value`; otherwise the value changed from outside.
  const shown = parsed === value ? text : value ? String(value) : "";
  return (
    <span className={cx("flex h-9 items-center rounded-lg border border-crm-border bg-crm-surface focus-within:border-crm-accent focus-within:ring-2 focus-within:ring-crm-accent/20", className)}>
      {prefix && <span className="ps-3 text-[13.5px] text-crm-ink-400">{prefix}</span>}
      <input
        {...rest}
        type="number"
        inputMode="decimal"
        step={step}
        min={min}
        value={shown}
        placeholder={rest.placeholder ?? "0"}
        onChange={(e) => {
          setText(e.target.value);
          const n = Number(e.target.value);
          onChange(e.target.value.trim() === "" || !Number.isFinite(n) ? 0 : Math.max(min, n));
        }}
        className={cx("h-full w-full min-w-0 bg-transparent text-[13.5px] tabular-nums text-crm-ink placeholder:text-crm-ink-400 focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none", prefix ? "ps-1 pe-3" : "px-3")}
      />
      {suffix && <span className="pe-3 text-[12.5px] whitespace-nowrap text-crm-ink-400">{suffix}</span>}
    </span>
  );
}

/** − n + counter for quantities. */
export function Stepper({ value, onChange, min = 0, max = 999, label }: { value: number; onChange: (n: number) => void; min?: number; max?: number; label: string }) {
  const btn = cx("grid size-7 cursor-pointer place-items-center rounded-md text-crm-ink-600 hover:bg-crm-fill hover:text-crm-ink disabled:pointer-events-none disabled:opacity-30", press, focusRing);
  return (
    <span className="inline-flex h-8 items-center gap-0.5 rounded-lg border border-crm-border bg-crm-surface px-0.5">
      <button type="button" aria-label={`Fewer ${label}`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))} className={btn}>
        <span aria-hidden className="text-[16px] leading-none">−</span>
      </button>
      <span aria-live="polite" aria-label={`${label}: ${value}`} className={cx("min-w-6 text-center text-[13px] tabular-nums", value ? "font-medium text-crm-ink" : "text-crm-ink-400")}>
        {value}
      </span>
      <button type="button" aria-label={`More ${label}`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))} className={btn}>
        <Icon name="plus" size={14} />
      </button>
    </span>
  );
}
