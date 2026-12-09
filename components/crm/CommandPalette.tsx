"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon, type IconName } from "./icons";

export type Command = { id: string; label: string; group: string; icon: IconName; hint?: string; run: () => void } | {
  id: string;
  label: string;
  group: string;
  icon: IconName;
  hint?: string;
  href: string;
};

/**
 * ⌘K palette (Panelo's search dialog, without cmdk): type to filter,
 * arrow keys to move, Enter to run. Opens from the sidebar button or ⌘K / Ctrl+K.
 */
export function CommandPalette({ commands, open, onOpenChange }: { commands: Command[]; open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (open) requestAnimationFrame(() => input.current?.focus());
  }, [open]);

  const term = query.trim().toLowerCase();
  const results = useMemo(
    () => (term ? commands.filter((c) => `${c.label} ${c.group} ${c.hint ?? ""}`.toLowerCase().includes(term)) : commands),
    [commands, term],
  );
  const active = Math.min(index, Math.max(0, results.length - 1));

  if (!open) return null;

  const close = () => {
    onOpenChange(false);
    setQuery("");
    setIndex(0);
  };
  const run = (c: Command) => {
    close();
    if ("href" in c) router.push(c.href);
    else c.run();
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = (active + (e.key === "ArrowDown" ? 1 : -1) + results.length) % Math.max(1, results.length);
      setIndex(next);
      list.current?.querySelector<HTMLElement>(`[data-index="${next}"]`)?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" && results[active]) {
      e.preventDefault();
      run(results[active]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      close();
    }
  };

  const groups = [...new Set(results.map((c) => c.group))];

  return (
    <div className="animate-crm-fade fixed inset-0 z-[60] flex items-start justify-center bg-black/50 p-4 pt-[12vh]" onMouseDown={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search"
        className="animate-crm-pop w-full max-w-lg overflow-hidden rounded-xl border border-crm-border bg-crm-surface shadow-crm-dialog"
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <div className="flex items-center gap-2 border-b border-crm-border px-3.5">
          <Icon name="search" size={16} className="shrink-0 text-crm-ink-400" />
          <input
            ref={input}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIndex(0);
            }}
            placeholder="Search pages and actions…"
            aria-label="Search pages and actions"
            className="h-12 w-full bg-transparent text-sm text-crm-ink outline-none placeholder:text-crm-ink-400"
          />
          <kbd className="rounded border border-crm-border bg-crm-fill px-1.5 py-0.5 text-[11px] font-medium text-crm-ink-400">Esc</kbd>
        </div>
        <div ref={list} className="max-h-[50vh] overflow-y-auto p-1.5">
          {results.length === 0 && <p className="m-0 py-8 text-center text-sm text-crm-ink-400">No results for “{query}”.</p>}
          {groups.map((g) => (
            <div key={g} className="pb-1">
              <div className="px-2 pb-1 pt-2 text-xs font-medium text-crm-ink-400">{g}</div>
              {results.map((c, i) =>
                c.group !== g ? null : (
                  <button
                    key={c.id}
                    type="button"
                    data-index={i}
                    onMouseMove={() => setIndex(i)}
                    onClick={() => run(c)}
                    className={`flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2 text-left text-sm transition-colors ${
                      i === active ? "bg-crm-fill text-crm-ink" : "text-crm-ink-600"
                    }`}
                  >
                    <Icon name={c.icon} size={16} className="shrink-0 text-crm-ink-400" />
                    <span className="flex-1 truncate">{c.label}</span>
                    {c.hint && <span className="text-xs text-crm-ink-400">{c.hint}</span>}
                    {i === active && <Icon name="enter" size={14} className="text-crm-ink-400" />}
                  </button>
                ),
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
