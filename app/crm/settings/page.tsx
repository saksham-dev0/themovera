"use client";

import type { ReactNode } from "react";
import { PageHeader } from "@/components/crm/CrmShell";
import { Icon, type IconName } from "@/components/crm/icons";
import { useSession } from "@/components/crm/session";
import { setPref, usePref } from "@/components/crm/theme";
import { Btn, Panel, initials } from "@/components/crm/ui";
import { PREFS, PRESETS, type PrefName } from "@/lib/crm/prefs";

const ROLE_LABEL = { admin: "Admin", sales: "Sales", operations: "Operations" } as const;

/** Account and appearance settings (Panelo-style preferences). Open to every role. */
export default function SettingsPage() {
  const { me, logout } = useSession();
  const [mode, setMode] = usePref("mode");
  const [preset, setPreset] = usePref("preset");
  const [font, setFont] = usePref("font");
  const [width, setWidth] = usePref("width");
  const [sidebar, setSidebar] = usePref("sidebar");

  const reset = () => (Object.keys(PREFS) as PrefName[]).forEach((n) => setPref(n, PREFS[n].fallback as never));

  return (
    <>
      <PageHeader
        title="Settings"
        sub="Your account and how the CRM looks on this device."
        actions={
          <Btn variant="secondary" onClick={reset}>
            Reset to defaults
          </Btn>
        }
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-5">
          <Panel title="Theme" sub="Light, dark, or follow your device.">
            <Options>
              {(["light", "dark", "system"] as const).map((m) => (
                <Option key={m} selected={mode === m} onSelect={() => setMode(m)} label={{ light: "Light", dark: "Dark", system: "System" }[m]}>
                  <ModePreview mode={m} />
                </Option>
              ))}
            </Options>
          </Panel>

          <Panel title="Accent" sub="Recolours buttons, links, highlights and the hero card.">
            <Options cols="sm:grid-cols-2 lg:grid-cols-4">
              {PRESETS.map((p) => (
                <Option key={p.id} selected={preset === p.id} onSelect={() => setPreset(p.id)} label={p.name} note={p.note}>
                  <div className="flex h-16 items-center justify-center gap-1.5 rounded-lg bg-crm-fill">
                    <span className="h-7 w-7 rounded-full ring-2 ring-crm-surface" style={{ background: p.swatch }} />
                    <span className="h-2 w-12 rounded-full opacity-40" style={{ background: p.swatch }} />
                  </div>
                </Option>
              ))}
            </Options>
          </Panel>

          <Panel title="Font" sub="The interface typeface.">
            <Options>
              {(
                [
                  ["inter", "Inter", "var(--font-crm-inter)"],
                  ["geist", "Geist", "var(--font-crm-geist)"],
                  ["hanken", "Hanken Grotesk", "var(--font-ods-sans)"],
                ] as const
              ).map(([id, name, family]) => (
                <Option key={id} selected={font === id} onSelect={() => setFont(id)} label={name}>
                  <div className="flex h-16 items-center justify-center rounded-lg bg-crm-fill text-[28px] font-semibold tracking-tight text-crm-ink" style={{ fontFamily: family }}>
                    Aa
                  </div>
                </Option>
              ))}
            </Options>
          </Panel>

          <Panel title="Layout">
            <div className="flex flex-col divide-y divide-crm-border">
              <Setting icon="layout" title="Content width" sub="Centred caps pages at 1400px on wide screens.">
                <Choice value={width} onChange={setWidth} items={[["centered", "Centred"], ["full", "Full width"]]} />
              </Setting>
              <Setting icon="panel" title="Sidebar" sub="Collapse it for more room. Also in ⌘K.">
                <Choice value={sidebar} onChange={setSidebar} items={[["expanded", "Shown"], ["collapsed", "Hidden"]]} />
              </Setting>
            </div>
          </Panel>
        </div>

        <aside className="flex flex-col gap-5">
          <Panel title="Profile">
            <div className="flex items-center gap-3">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-crm-accent-tint text-base font-semibold text-crm-accent-deep">
                {initials(me.name)}
              </span>
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-[15px] font-semibold text-crm-ink">{me.name}</span>
                <span className="truncate text-[13px] text-crm-ink-400">{me.email}</span>
              </div>
            </div>
            <dl className="m-0 mt-4 flex flex-col gap-2 border-t border-crm-border pt-4 text-[13px]">
              <div className="flex justify-between gap-3">
                <dt className="text-crm-ink-400">Role</dt>
                <dd className="m-0 font-medium text-crm-ink">{ROLE_LABEL[me.role]}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-crm-ink-400">Status</dt>
                <dd className="m-0 flex items-center gap-1.5 font-medium text-crm-ink">
                  <span className={`h-1.5 w-1.5 rounded-full ${me.active ? "bg-crm-green" : "bg-crm-ink-400"}`} />
                  {me.active ? "Active" : "Inactive"}
                </dd>
              </div>
            </dl>
            <p className="m-0 mt-4 text-xs text-crm-ink-400">Name, email and role are managed by an admin in Team.</p>
          </Panel>
          <Panel title="Session">
            <p className="m-0 mb-3 text-[13px] text-crm-ink-600">Sign out of the CRM on this device.</p>
            <Btn variant="danger" onClick={logout} className="w-full">
              <Icon name="logout" size={15} />
              Sign out
            </Btn>
          </Panel>
        </aside>
      </div>
    </>
  );
}

function Options({ children, cols = "sm:grid-cols-3" }: { children: ReactNode; cols?: string }) {
  return (
    <div role="radiogroup" className={`grid grid-cols-1 gap-3 ${cols}`}>
      {children}
    </div>
  );
}

function Option({
  selected,
  onSelect,
  label,
  note,
  children,
}: {
  selected: boolean;
  onSelect: () => void;
  label: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`flex cursor-pointer flex-col gap-2.5 rounded-xl border bg-crm-surface p-2 text-left transition-[border-color,box-shadow] outline-none focus-visible:ring-[3px] focus-visible:ring-crm-accent/30 ${
        selected ? "border-crm-accent ring-1 ring-crm-accent" : "border-crm-border hover:border-crm-line"
      }`}
    >
      {children}
      <span className="flex items-center gap-2 px-1 pb-0.5">
        <span
          className={`grid h-4 w-4 shrink-0 place-items-center rounded-full border ${selected ? "border-crm-accent bg-crm-accent text-crm-on-accent" : "border-crm-line"}`}
        >
          {selected && <Icon name="check" size={10} strokeWidth={3} />}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="text-[13px] font-medium text-crm-ink">{label}</span>
          {note && <span className="truncate text-xs text-crm-ink-400">{note}</span>}
        </span>
      </span>
    </button>
  );
}

/** Miniature of the app in a given mode. */
function ModePreview({ mode }: { mode: "light" | "dark" | "system" }) {
  const pane = (dark: boolean) => (
    <div className={`flex h-full flex-1 gap-1 p-1.5 ${dark ? "bg-[#161618]" : "bg-[#f4f4f5]"}`}>
      <div className="flex w-1/4 flex-col gap-1 pt-1">
        {[0, 1, 2].map((i) => (
          <span key={i} className={`h-1 rounded-full ${dark ? "bg-white/20" : "bg-black/15"}`} />
        ))}
      </div>
      <div className={`flex flex-1 flex-col gap-1 rounded-md p-1.5 ${dark ? "bg-[#202024]" : "bg-white"}`}>
        <span className={`h-1.5 w-1/2 rounded-full ${dark ? "bg-white/40" : "bg-black/30"}`} />
        <span className="h-1.5 w-1/3 rounded-full bg-crm-accent" />
        <span className={`mt-auto h-4 rounded ${dark ? "bg-white/10" : "bg-black/5"}`} />
      </div>
    </div>
  );
  return (
    <div className="flex h-16 overflow-hidden rounded-lg border border-crm-border">
      {mode === "system" ? (
        <>
          {pane(false)}
          {pane(true)}
        </>
      ) : (
        pane(mode === "dark")
      )}
    </div>
  );
}

function Setting({ icon, title, sub, children }: { icon: IconName; title: string; sub: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-crm-border bg-crm-fill text-crm-ink-600">
        <Icon name={icon} size={16} />
      </span>
      <div className="mr-auto flex min-w-0 flex-col">
        <span className="text-sm font-medium text-crm-ink">{title}</span>
        <span className="text-[13px] text-crm-ink-400">{sub}</span>
      </div>
      {children}
    </div>
  );
}

function Choice<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: [T, string][] }) {
  return (
    <div role="radiogroup" className="inline-flex gap-0.5 rounded-lg bg-crm-fill p-[3px]">
      {items.map(([id, label]) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={value === id}
          onClick={() => onChange(id)}
          className={`h-[30px] cursor-pointer rounded-md px-3 text-[13px] font-medium transition-colors ${
            value === id ? "bg-crm-surface text-crm-ink shadow-crm-sm" : "text-crm-ink-600 hover:text-crm-ink"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
