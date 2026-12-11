"use client";

import type { ReactNode } from "react";
import { Icon } from "../icons";
import { IconBtn, countSquare, cx, focusRing } from "../ui";

/** Tab bar with counts, as on Leads and Jobs. */
export function Tabs<T extends string>({ label, value, onChange, tabs }: { label: string; value: T; onChange: (v: T) => void; tabs: { id: T; label: string; count: number | null }[] }) {
  return (
    <nav aria-label={label} className="-mb-px flex min-w-0 gap-4 overflow-x-auto">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          aria-pressed={value === t.id}
          onClick={() => onChange(t.id)}
          className={cx(
            "flex h-10 shrink-0 cursor-pointer items-center gap-1.5 border-b-2 text-[13.5px] transition-colors",
            value === t.id ? "border-crm-ink font-medium text-crm-ink" : "border-transparent text-crm-ink-400 hover:text-crm-ink",
            focusRing,
          )}
        >
          {t.label}
          <span className={cx(countSquare, "h-5 min-w-5 text-[11.5px]")}>{t.count ?? "–"}</span>
        </button>
      ))}
    </nav>
  );
}

export function SearchBox({ value, onChange, placeholder, label }: { value: string; onChange: (v: string) => void; placeholder: string; label: string }) {
  return (
    <label className="mb-2 flex h-8 w-full items-center gap-2 rounded-lg border border-crm-border bg-crm-surface px-2.5 focus-within:border-crm-accent sm:w-64">
      <Icon name="search" size={14} className="text-crm-ink-400" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className="min-w-0 flex-1 bg-transparent text-[13px] text-crm-ink placeholder:text-crm-ink-400 focus:outline-none"
      />
    </label>
  );
}

/** Side panel: overlays below xl, sits beside the list from xl. */
export function SidePanel({ label, heading, width = "w-[min(26rem,100%)]", onClose, children }: { label: string; heading: ReactNode; width?: string; onClose: () => void; children: ReactNode }) {
  return (
    <aside
      aria-label={label}
      className={cx("animate-crm-fade absolute inset-y-0 right-0 z-20 flex flex-col border-l border-crm-border bg-crm-surface shadow-crm-dialog xl:static xl:z-auto xl:shadow-none", width)}
    >
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-crm-border px-3">
        <span className="text-[13px] font-medium text-crm-ink-600">{heading}</span>
        <IconBtn icon="x" label="Close" onClick={onClose} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5">{children}</div>
    </aside>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5 first:mt-0">
      <h3 className="m-0 mb-1.5 text-[12px] font-medium text-crm-ink-400">{title}</h3>
      {children}
    </section>
  );
}

/** Label / value rows; empty values are skipped. */
export function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="m-0 grid grid-cols-[7rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[13px]">
      {rows
        .filter(([, v]) => v !== "" && v !== null && v !== undefined)
        .map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-crm-ink-400">{k}</dt>
            <dd className="m-0 break-words text-crm-ink">{v}</dd>
          </div>
        ))}
    </dl>
  );
}

/** Money line: label left, amount right. */
export function MoneyRow({ label, detail, amount, strong, muted }: { label: ReactNode; detail?: ReactNode; amount: string; strong?: boolean; muted?: boolean }) {
  return (
    <div className={cx("flex items-start justify-between gap-3 py-1.5 text-[13px]", strong && "border-t border-crm-border pt-2.5 font-semibold")}>
      <span className="min-w-0">
        <span className={muted ? "text-crm-ink-400" : "text-crm-ink"}>{label}</span>
        {detail && <span className="block text-[12px] font-normal text-crm-ink-400">{detail}</span>}
      </span>
      <span className={cx("shrink-0 tabular-nums", muted ? "text-crm-ink-400" : "text-crm-ink")}>{amount}</span>
    </div>
  );
}
