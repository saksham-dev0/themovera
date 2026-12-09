"use client";

/*
 * CRM design system — Panelo look (paneloui.com, MIT).
 * A live reference: every example below renders the real CRM primitives from
 * components/crm/ui.tsx with the real `crm-*` tokens, so it cannot drift from
 * the app. Theme, accent preset and font are the same preferences as the CRM.
 */
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { BarRow, List, Row, iconLink } from "@/components/crm/dashboards/shared";
import { ICON_NAMES, Icon } from "@/components/crm/icons";
import { usePref } from "@/components/crm/theme";
import {
  BigStat,
  Btn,
  Chip,
  Drawer,
  Empty,
  Field,
  FilterButton,
  HeroStat,
  Loading,
  Modal,
  Notice,
  NumberInput,
  Panel,
  SearchInput,
  Segmented,
  SelectInput,
  Spinner,
  Stat,
  Tabs,
  TextArea,
  TextInput,
  linkBtn,
  metaChip,
  panelLink,
} from "@/components/crm/ui";
import { ESTIMATE_STATUSES, JOB_STATUSES, LEAD_STATUSES } from "@/lib/crm/constants";
import { PRESETS } from "@/lib/crm/prefs";

const SECTIONS = [
  ["foundations", "Foundations"],
  ["colour", "Colour"],
  ["type", "Typography"],
  ["shape", "Radius & elevation"],
  ["buttons", "Buttons"],
  ["inputs", "Inputs"],
  ["navigation", "Tabs & filters"],
  ["status", "Status chips"],
  ["cards", "Cards & stats"],
  ["lists", "Lists"],
  ["feedback", "Feedback"],
  ["overlays", "Overlays"],
  ["icons", "Icons"],
  ["layout", "Layout"],
  ["rules", "Rules"],
] as const;

type Swatch = { token: string; use: string; ring?: boolean };
const COLOURS: { group: string; note: string; items: Swatch[] }[] = [
  {
    group: "Surfaces",
    note: "Chrome sits behind the inset; pages sit on ground; content sits on surface.",
    items: [
      { token: "sidebar", use: "App chrome behind the inset card", ring: true },
      { token: "sidebar-accent", use: "Active / hover nav item" },
      { token: "ground", use: "Page background inside the inset", ring: true },
      { token: "surface", use: "Cards, inputs, dialogs", ring: true },
      { token: "fill", use: "Subtle fills, tab track, chips" },
      { token: "fill-2", use: "Hover fill, nested track" },
      { token: "hover", use: "Row hover" },
      { token: "border", use: "Hairlines, card and input borders" },
      { token: "line", use: "Stronger border, dashed empty states" },
    ],
  },
  {
    group: "Text",
    note: "Three steps. Never lighter than ink-400 for anything a person must read.",
    items: [
      { token: "ink", use: "Primary text, values, titles" },
      { token: "ink-600", use: "Secondary text, labels, nav" },
      { token: "ink-400", use: "Tertiary text, hints, placeholders" },
    ],
  },
  {
    group: "Accent",
    note: "Re-tinted by the preset. One primary action per view.",
    items: [
      { token: "accent", use: "Primary button, selection, focus ring" },
      { token: "accent-hover", use: "Primary button hover" },
      { token: "accent-deep", use: "Accent text on a tint" },
      { token: "accent-tint", use: "Selected filter, new-lead chip" },
      { token: "on-accent", use: "Text and icons on accent fills", ring: true },
      { token: "hero", use: "The one highlight card per page" },
    ],
  },
  {
    group: "Status",
    note: "Solid for dots and bars, -bg + -fg for chips and notices.",
    items: [
      { token: "green", use: "Booked, completed, success dot" },
      { token: "green-bg", use: "Success chip / notice fill" },
      { token: "green-fg", use: "Success text" },
      { token: "amber", use: "Waiting, sent, warning dot" },
      { token: "amber-bg", use: "Warning chip / notice fill" },
      { token: "amber-fg", use: "Warning text" },
      { token: "red", use: "Lost, unassigned, error dot" },
      { token: "red-bg", use: "Error chip / notice fill" },
      { token: "red-fg", use: "Error text, danger button" },
    ],
  },
];

const TYPE: { name: string; cls: string; spec: string; sample: string }[] = [
  { name: "Display number", cls: "text-[32px] font-semibold leading-none tracking-tight tabular-nums", spec: "32 / semibold / tight / tabular", sample: "$48,920" },
  { name: "Page title", cls: "text-2xl font-semibold tracking-tight", spec: "24 / semibold / tight", sample: "Sales pipeline" },
  { name: "Stat value", cls: "text-2xl font-semibold leading-none tracking-tight tabular-nums", spec: "24 / semibold / tabular", sample: "128" },
  { name: "Dialog title", cls: "text-base font-semibold tracking-[-0.01em]", spec: "16 / semibold", sample: "Assign lead" },
  { name: "Nav item", cls: "text-[15px] font-medium tracking-[-0.02em]", spec: "15 / medium", sample: "Operations" },
  { name: "Panel title", cls: "text-sm font-semibold", spec: "14 / semibold", sample: "Upcoming moves" },
  { name: "Body", cls: "text-sm", spec: "14 / regular (base)", sample: "Two-bedroom apartment, Richmond to Brunswick." },
  { name: "Control / small", cls: "text-[13px] font-medium", spec: "13 / medium", sample: "Filter by source" },
  { name: "Caption", cls: "text-xs text-crm-ink-400", spec: "12 / regular / ink-400", sample: "Updated 4 minutes ago" },
];

const RADII = [
  ["rounded-md", "6px", "Tab triggers, chips in tracks"],
  ["rounded-lg", "8px", "Buttons, inputs, nav items"],
  ["rounded-xl", "12px", "Cards, dialogs, option tiles"],
  ["rounded-2xl", "16px", "Inset content card"],
  ["rounded-full", "999px", "Status chips, filter pills, avatars"],
] as const;

const SHADOWS = [
  ["shadow-crm-xs", "Cards, buttons, inputs"],
  ["shadow-crm-sm", "Active tab, hero card"],
  ["shadow-crm-md", "Raised menus"],
  ["shadow-crm-pop", "Popovers"],
  ["shadow-crm-dialog", "Dialogs, drawer, ⌘K"],
] as const;

export function PaneloDesignSystem() {
  const [mode, setMode] = usePref("mode");
  const [preset, setPreset] = usePref("preset");
  const [font, setFont] = usePref("font");

  const [tab, setTab] = useState<"all" | "new" | "quoted">("all");
  const [seg, setSeg] = useState<"week" | "month" | "year">("week");
  const [filters, setFilters] = useState<string[]>(["Website"]);
  const [num, setNum] = useState(3);
  const [modal, setModal] = useState(false);
  const [drawer, setDrawer] = useState(false);

  return (
    <div className="mx-auto flex w-full max-w-[1400px] gap-8 px-4 py-8 sm:px-6 lg:px-8">
      <nav aria-label="Sections" className="sticky top-8 hidden h-fit w-48 shrink-0 flex-col gap-px lg:flex">
        <Link href="/crm" className="mb-4 flex items-center gap-2 px-2 text-[13px] font-medium text-crm-ink-600 no-underline hover:text-crm-ink">
          <Icon name="arrow-right" size={14} className="rotate-180" /> Back to CRM
        </Link>
        {SECTIONS.map(([id, label]) => (
          <a key={id} href={`#${id}`} className="flex h-8 items-center rounded-lg px-2 text-sm font-medium text-crm-ink-600 no-underline transition-colors hover:bg-crm-sidebar-accent hover:text-crm-ink">
            {label}
          </a>
        ))}
      </nav>

      <main className="flex min-w-0 flex-1 flex-col gap-12">
        <header className="flex flex-col gap-5">
          <div className="flex flex-col gap-1.5">
            <span className="w-fit rounded-full border border-crm-border bg-crm-surface px-2.5 py-0.5 text-xs font-medium text-crm-ink-600 shadow-crm-xs">
              Internal · Movera CRM
            </span>
            <h1 className="m-0 text-[32px] font-semibold leading-tight tracking-tight text-crm-ink">CRM design system</h1>
            <p className="m-0 max-w-2xl text-[15px] text-crm-ink-600">
              The Panelo look applied to the Movera CRM. Everything on this page is the real component from{" "}
              <code className="rounded bg-crm-fill px-1 py-0.5 text-[13px]">components/crm/ui.tsx</code>, styled only with{" "}
              <code className="rounded bg-crm-fill px-1 py-0.5 text-[13px]">crm-*</code> tokens.
            </p>
          </div>

          {/* Live preference controls: shared with the CRM. */}
          <div id="foundations" className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border border-crm-border bg-crm-surface p-4 shadow-crm-xs">
            <Control label="Theme">
              <Segmented value={mode} onChange={setMode} items={[{ id: "light", label: "Light" }, { id: "dark", label: "Dark" }, { id: "system", label: "System" }]} />
            </Control>
            <Control label="Accent">
              <div className="flex items-center gap-1.5">
                {PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPreset(p.id)}
                    aria-pressed={preset === p.id}
                    title={p.name}
                    aria-label={p.name}
                    className={`h-7 w-7 cursor-pointer rounded-full border-2 transition-[box-shadow] ${preset === p.id ? "border-crm-surface ring-2 ring-crm-accent" : "border-crm-surface ring-1 ring-crm-border"}`}
                    style={{ background: p.swatch }}
                  />
                ))}
              </div>
            </Control>
            <Control label="Font">
              <Segmented value={font} onChange={setFont} items={[{ id: "inter", label: "Inter" }, { id: "geist", label: "Geist" }, { id: "hanken", label: "Hanken" }]} />
            </Control>
            <span className="ml-auto text-xs text-crm-ink-400">Saved to this device; the CRM uses the same settings.</span>
          </div>
        </header>

        <Section id="colour" title="Colour" sub="Semantic tokens, used as Tailwind classes: bg-crm-surface, text-crm-ink-600, border-crm-border. They flip in dark mode and re-tint with the preset.">
          {COLOURS.map((g) => (
            <div key={g.group} className="flex flex-col gap-3">
              <div className="flex flex-wrap items-baseline gap-x-3">
                <h3 className="m-0 text-sm font-semibold text-crm-ink">{g.group}</h3>
                <span className="text-[13px] text-crm-ink-400">{g.note}</span>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
                {g.items.map((c) => (
                  <div key={c.token} className="flex flex-col overflow-hidden rounded-xl border border-crm-border bg-crm-surface shadow-crm-xs">
                    <div className={`h-14 ${c.ring ? "border-b border-crm-border" : ""}`} style={{ background: `var(--color-crm-${c.token})` }} />
                    <div className="flex flex-col gap-0.5 p-2.5">
                      <code className="text-[12px] font-medium text-crm-ink">crm-{c.token}</code>
                      <span className="text-xs text-crm-ink-400">{c.use}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </Section>

        <Section id="type" title="Typography" sub="Inter by default (Geist and Hanken Grotesk as options). 14px base, slight negative tracking, tabular numbers for figures.">
          <Panel pad={false}>
            <div className="divide-y divide-crm-border">
              {TYPE.map((t) => (
                <div key={t.name} className="grid items-center gap-2 px-5 py-3.5 sm:grid-cols-[180px_1fr_auto]">
                  <span className="text-[13px] font-medium text-crm-ink-600">{t.name}</span>
                  <span className={`truncate text-crm-ink ${t.cls}`}>{t.sample}</span>
                  <code className="text-xs text-crm-ink-400">{t.spec}</code>
                </div>
              ))}
            </div>
          </Panel>
        </Section>

        <Section id="shape" title="Radius & elevation" sub="Soft corners that grow with the container; shadows stay quiet and only deepen for things that float.">
          <div className="grid gap-5 lg:grid-cols-2">
            <Panel title="Radius">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {RADII.map(([cls, px, use]) => (
                  <div key={cls} className="flex flex-col gap-2">
                    <div className={`h-14 border border-crm-accent/40 bg-crm-accent-tint ${cls}`} />
                    <code className="text-[12px] font-medium text-crm-ink">
                      {cls} · {px}
                    </code>
                    <span className="text-xs text-crm-ink-400">{use}</span>
                  </div>
                ))}
              </div>
            </Panel>
            <Panel title="Elevation">
              <div className="grid grid-cols-2 gap-4 rounded-lg bg-crm-ground p-4 sm:grid-cols-3">
                {SHADOWS.map(([cls, use]) => (
                  <div key={cls} className="flex flex-col gap-2">
                    <div className={`h-14 rounded-xl bg-crm-surface ${cls}`} />
                    <code className="text-[12px] font-medium text-crm-ink">{cls}</code>
                    <span className="text-xs text-crm-ink-400">{use}</span>
                  </div>
                ))}
              </div>
            </Panel>
          </div>
        </Section>

        <Section id="buttons" title="Buttons" sub={<>36px tall (32px small), 8px radius, medium weight. <code>Btn</code> with <code>variant</code> and <code>size</code>.</>}>
          <Panel>
            <div className="flex flex-col gap-4">
              {(["md", "sm"] as const).map((size) => (
                <div key={size} className="flex flex-wrap items-center gap-2">
                  <span className="w-14 text-xs text-crm-ink-400">{size}</span>
                  <Btn size={size}>Primary</Btn>
                  <Btn size={size} variant="secondary">Secondary</Btn>
                  <Btn size={size} variant="outline">Outline</Btn>
                  <Btn size={size} variant="ghost">Ghost</Btn>
                  <Btn size={size} variant="danger">Danger</Btn>
                  <Btn size={size} disabled>Disabled</Btn>
                </div>
              ))}
              <div className="flex flex-wrap items-center gap-2 border-t border-crm-border pt-4">
                <span className="w-14 text-xs text-crm-ink-400">icons</span>
                <Btn>
                  <Icon name="plus" size={15} /> New lead
                </Btn>
                <Btn variant="secondary">
                  <Icon name="printer" size={15} /> Print
                </Btn>
                <Btn variant="secondary" aria-label="Copy" className="w-9 !px-0">
                  <Icon name="copy" size={15} />
                </Btn>
                <a href="#buttons" className={linkBtn}>
                  linkBtn <Icon name="arrow-right" size={14} />
                </a>
                <a href="#buttons" className={panelLink}>
                  panelLink <Icon name="arrow-right" size={14} />
                </a>
                <a href="#buttons" className={iconLink} aria-label="Call">
                  <Icon name="phone" size={15} />
                </a>
              </div>
            </div>
          </Panel>
        </Section>

        <Section id="inputs" title="Inputs" sub="Same height as buttons, hairline border, xs shadow, accent border plus a 3px soft ring on focus. Always wrap in Field for a label.">
          <Panel>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <Field label="Customer name">{(id) => <TextInput id={id} placeholder="Jordan Lee" />}</Field>
              <Field label="Email" hint="We send the quote here.">
                {(id) => <TextInput id={id} type="email" placeholder="jordan@example.com" />}
              </Field>
              <Field label="Disabled">{(id) => <TextInput id={id} disabled value="Read only" readOnly />}</Field>
              <Field label="Source">
                {(id) => (
                  <SelectInput id={id} defaultValue="website">
                    <option value="website">Website</option>
                    <option value="phone">Phone</option>
                    <option value="referral">Referral</option>
                  </SelectInput>
                )}
              </Field>
              <Field label="Movers">{(id) => <NumberInput id={id} value={num} onChange={setNum} min={1} suffix="people" />}</Field>
              <Field label="Hourly rate">{(id) => <NumberInput id={id} value={150} onChange={() => {}} prefix="$" suffix="/ hr" />}</Field>
              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-crm-ink">Search</span>
                <SearchInput placeholder="Search leads…" aria-label="Search leads" />
              </div>
              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-crm-ink">Small select</span>
                <SelectInput size="sm" className="!w-40" defaultValue="all" aria-label="Owner">
                  <option value="all">All owners</option>
                  <option value="me">Mine</option>
                </SelectInput>
              </div>
              <Field label="Notes" className="sm:col-span-2 xl:col-span-1">{(id) => <TextArea id={id} rows={3} placeholder="Access, stairs, parking…" />}</Field>
            </div>
          </Panel>
        </Section>

        <Section id="navigation" title="Tabs & filters" sub="Tabs and Segmented share Panelo's segmented track. Quick filters are pills; pressed ones take the accent tint.">
          <Panel>
            <div className="flex flex-col gap-5">
              <Example label="Tabs (with counts)">
                <Tabs value={tab} onChange={setTab} items={[{ id: "all", label: "All leads", badge: 42 }, { id: "new", label: "New", badge: 7 }, { id: "quoted", label: "Quoted" }]} />
              </Example>
              <Example label="Segmented">
                <Segmented value={seg} onChange={setSeg} items={[{ id: "week", label: "Week" }, { id: "month", label: "Month" }, { id: "year", label: "Year" }]} />
              </Example>
              <Example label="FilterButton">
                <div className="flex flex-wrap gap-2">
                  {["Website", "Phone", "Referral", "Google Ads"].map((f) => (
                    <FilterButton key={f} active={filters.includes(f)} onClick={() => setFilters((x) => (x.includes(f) ? x.filter((y) => y !== f) : [...x, f]))}>
                      {f}
                    </FilterButton>
                  ))}
                </div>
              </Example>
            </div>
          </Panel>
        </Section>

        <Section id="status" title="Status chips" sub={<>Tonal, fully rounded. Colours live in <code>lib/crm/constants.ts</code> so every screen agrees.</>}>
          <Panel>
            <div className="flex flex-col gap-4">
              <Example label="Lead">
                <div className="flex flex-wrap gap-2">
                  {LEAD_STATUSES.map((s) => (
                    <Chip key={s.id} className={s.chip}>
                      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
                      {s.label}
                    </Chip>
                  ))}
                </div>
              </Example>
              <Example label="Job">
                <div className="flex flex-wrap gap-2">
                  {JOB_STATUSES.map((s) => (
                    <Chip key={s.id} className={s.chip}>
                      {s.label}
                    </Chip>
                  ))}
                </div>
              </Example>
              <Example label="Quote">
                <div className="flex flex-wrap gap-2">
                  {ESTIMATE_STATUSES.map((s) => (
                    <Chip key={s.id} className={s.chip}>
                      {s.label}
                    </Chip>
                  ))}
                  <Chip className={metaChip}>
                    <Icon name="calendar" size={12} /> Fri 12 Dec
                  </Chip>
                  <Chip className={metaChip}>32 m³</Chip>
                </div>
              </Example>
            </div>
          </Panel>
        </Section>

        <Section id="cards" title="Cards & stats" sub="Panel is the workhorse card. One HeroStat per page at most; Stat for KPI rows.">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat icon="users" label="New leads" value="38" sub="+12% vs last week" tone="good" />
            <Stat icon="file" label="Quotes sent" value="21" sub="6 waiting on reply" />
            <Stat icon="clock" label="Avg. response" value="42m" sub="Target 30m" tone="warn" />
            <Stat icon="truck" label="Moves this week" value="14" />
          </div>
          <div className="grid gap-4 md:grid-cols-[1.2fr_1fr]">
            <HeroStat label="Booked revenue · December" value="$84,250" sub="31 moves confirmed" />
            <BigStat label="Unassigned jobs" value="3" sub="Two are tomorrow" tone="warn" />
          </div>
          <Panel
            title="Upcoming moves"
            sub="Next 7 days"
            actions={
              <a href="#cards" className={panelLink}>
                View all <Icon name="arrow-right" size={14} />
              </a>
            }
          >
            <p className="m-0 text-sm text-crm-ink-600">
              <code>Panel</code> takes <code>title</code>, <code>sub</code>, <code>actions</code> and <code>pad</code>. Use <code>pad=&#123;false&#125;</code> for tables and divided lists.
            </p>
          </Panel>
        </Section>

        <Section id="lists" title="Lists" sub="Bar rows for pipelines and loads; Row for people and jobs, with call / text links beside (never inside) the row link.">
          <div className="grid gap-5 lg:grid-cols-2">
            <Panel title="Pipeline">
              <div className="flex flex-col">
                {LEAD_STATUSES.slice(0, 5).map((s, i) => (
                  <BarRow key={s.id} label={s.label} dot={s.dot} value={[18, 11, 9, 6, 4][i]} max={18} />
                ))}
              </div>
            </Panel>
            <Panel title="Follow-ups">
              <List>
                {[
                  ["Jordan Lee", "Richmond → Brunswick · 2 bed"],
                  ["Priya Natarajan", "Office move · 14 desks"],
                  ["Sam Okafor", "Storage pickup · 6 m³"],
                ].map(([name, sub]) => (
                  <Row
                    key={name}
                    href="#lists"
                    lead={
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-crm-accent-tint text-[11px] font-semibold text-crm-accent-deep">
                        {name.split(" ").map((w) => w[0]).join("")}
                      </span>
                    }
                    title={name}
                    sub={sub}
                    trail={
                      <a href="#lists" className={iconLink} aria-label={`Call ${name}`}>
                        <Icon name="phone" size={15} />
                      </a>
                    }
                  />
                ))}
              </List>
            </Panel>
          </div>
        </Section>

        <Section id="feedback" title="Feedback" sub="Notices sit inline next to what they describe. Empty and loading states keep the card's shape.">
          <div className="grid gap-3 md:grid-cols-2">
            <Notice tone="error">Couldn&apos;t save the quote. Check the move date.</Notice>
            <Notice tone="warn">This job has no crew assigned yet.</Notice>
            <Notice tone="success">Quote sent to jordan@example.com.</Notice>
            <Notice tone="info">Prices include GST.</Notice>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Empty>No leads match these filters.</Empty>
            <div className="rounded-xl border border-crm-border bg-crm-surface shadow-crm-xs">
              <Loading />
              <div className="flex items-center justify-center gap-2 border-t border-crm-border py-3 text-[13px] text-crm-ink-400">
                <Spinner size={14} /> Spinner inside a button or row
              </div>
            </div>
          </div>
        </Section>

        <Section id="overlays" title="Overlays" sub="Modal for short focused tasks, Drawer for a record's detail. Both close on Esc and on a click outside.">
          <Panel>
            <div className="flex flex-wrap gap-2">
              <Btn onClick={() => setModal(true)}>Open modal</Btn>
              <Btn variant="secondary" onClick={() => setDrawer(true)}>
                Open drawer
              </Btn>
              <span className="flex items-center gap-1.5 text-[13px] text-crm-ink-400">
                ⌘K opens the command palette inside the CRM.
              </span>
            </div>
          </Panel>
        </Section>

        <Section id="icons" title="Icons" sub={<>24px grid, 2px stroke, currentColor. <code>&lt;Icon name size /&gt;</code>; use 1.8 stroke in nav and stat labels.</>}>
          <Panel>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-7 xl:grid-cols-10">
              {ICON_NAMES.map((n) => (
                <div key={n} className="flex flex-col items-center gap-2 rounded-lg px-1 py-3 text-crm-ink-600 transition-colors hover:bg-crm-fill hover:text-crm-ink">
                  <Icon name={n} size={20} />
                  <code className="max-w-full truncate text-[11px] text-crm-ink-400">{n}</code>
                </div>
              ))}
            </div>
          </Panel>
        </Section>

        <Section id="layout" title="Layout" sub="Panelo's inset layout: a 256px sidebar on the chrome colour, and pages inside a rounded card that scrolls on its own.">
          <Panel>
            <div className="flex h-56 gap-2 overflow-hidden rounded-xl bg-crm-sidebar p-2 ring-1 ring-crm-border">
              <div className="flex w-40 shrink-0 flex-col gap-1.5 p-1">
                <div className="mb-1 flex items-center gap-1.5">
                  <span className="h-5 w-5 rounded-md bg-crm-ink" />
                  <span className="h-2 w-14 rounded-full bg-crm-ink/60" />
                </div>
                <span className="h-6 rounded-md border border-crm-border bg-crm-surface" />
                {[1, 0, 0, 0, 0].map((on, i) => (
                  <span key={i} className={`flex h-6 items-center gap-1.5 rounded-md px-1.5 ${on ? "bg-crm-sidebar-accent" : ""}`}>
                    <span className={`h-3 w-3 rounded-sm ${on ? "bg-crm-accent" : "bg-crm-ink-400/50"}`} />
                    <span className="h-1.5 w-12 rounded-full bg-crm-ink-400/50" />
                  </span>
                ))}
              </div>
              <div className="flex flex-1 flex-col gap-2 rounded-xl border border-crm-border bg-crm-ground p-3">
                <span className="h-3 w-28 rounded-full bg-crm-ink/70" />
                <div className="grid grid-cols-4 gap-2">
                  {[0, 1, 2, 3].map((i) => (
                    <span key={i} className="h-12 rounded-lg border border-crm-border bg-crm-surface" />
                  ))}
                </div>
                <span className="flex-1 rounded-lg border border-crm-border bg-crm-surface" />
              </div>
            </div>
            <ul className="m-0 mt-4 grid gap-x-6 gap-y-1.5 p-0 pl-4 text-[13px] text-crm-ink-600 md:grid-cols-2">
              <li>Page content caps at 1400px (Settings → Content width: Full width lifts it).</li>
              <li>Page padding 24px desktop, 16px mobile; 20px gap between blocks.</li>
              <li>Every page opens with PageHeader: 24px title, 14px ink-400 sub, actions right.</li>
              <li>The sidebar can be hidden (Settings or ⌘K); on mobile it is a slide-out sheet.</li>
            </ul>
          </Panel>
        </Section>

        <Section id="rules" title="Rules" sub="What keeps the CRM consistent in every theme and preset.">
          <div className="grid gap-4 md:grid-cols-2">
            <Rules
              tone="do"
              items={[
                "Use crm-* tokens for every colour: bg-crm-surface, text-crm-ink-600.",
                "Use text-crm-on-accent on accent fills (Graphite and Harbor dark use dark text).",
                "Build from ui.tsx primitives before writing new markup.",
                "Keep one primary button per view; everything else is secondary or ghost.",
                "Use tabular-nums for money, counts and times.",
              ]}
            />
            <Rules
              tone="dont"
              items={[
                "No raw hex, bg-white or text-white on accent (the hero card is the one exception).",
                "No emoji in the interface.",
                "No uppercase, letter-spaced labels.",
                "Don't nest links or buttons inside a row link; put them in the trail.",
                "Don't restyle the customer-facing quote preview: it keeps the Movera brand.",
              ]}
            />
          </div>
        </Section>
      </main>

      <Modal
        open={modal}
        onClose={() => setModal(false)}
        title="Assign lead"
        footer={
          <>
            <Btn variant="secondary" onClick={() => setModal(false)}>
              Cancel
            </Btn>
            <Btn onClick={() => setModal(false)}>Assign</Btn>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <p className="m-0 text-sm text-crm-ink-600">Pick who follows up with Jordan Lee.</p>
          <Field label="Salesperson">
            {(id) => (
              <SelectInput id={id} defaultValue="a">
                <option value="a">Alex Chen</option>
                <option value="b">Morgan Riley</option>
              </SelectInput>
            )}
          </Field>
        </div>
      </Modal>

      <Drawer open={drawer} onClose={() => setDrawer(false)}>
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-crm-border bg-crm-surface px-5 py-4">
          <div className="flex flex-col">
            <span className="text-base font-semibold text-crm-ink">Jordan Lee</span>
            <span className="text-[13px] text-crm-ink-400">Richmond → Brunswick · 2 bed</span>
          </div>
          <Btn variant="ghost" size="sm" onClick={() => setDrawer(false)} aria-label="Close">
            <Icon name="x" size={16} />
          </Btn>
        </div>
        <div className="flex flex-col gap-4 p-5">
          <Notice tone="info">Drawers sit on the ground colour; their sections are Panels.</Notice>
          <Panel title="Details">
            <p className="m-0 text-sm text-crm-ink-600">Lead details, notes and history go here.</p>
          </Panel>
        </div>
      </Drawer>
    </div>
  );
}

function Section({ id, title, sub, children }: { id: string; title: string; sub: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className="flex scroll-mt-8 flex-col gap-4">
      <div className="flex flex-col gap-1 border-b border-crm-border pb-3">
        <h2 className="m-0 text-xl font-semibold tracking-tight text-crm-ink">{title}</h2>
        <p className="m-0 max-w-3xl text-sm text-crm-ink-400 [&_code]:rounded [&_code]:bg-crm-fill [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-[12px] [&_code]:text-crm-ink-600">
          {sub}
        </p>
      </div>
      {children}
    </section>
  );
}

function Control({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="text-[13px] font-medium text-crm-ink-600">{label}</span>
      {children}
    </div>
  );
}

function Example({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid items-center gap-2 sm:grid-cols-[140px_1fr]">
      <span className="text-xs text-crm-ink-400">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function Rules({ tone, items }: { tone: "do" | "dont"; items: string[] }) {
  const ok = tone === "do";
  return (
    <div className="rounded-xl border border-crm-border bg-crm-surface p-5 shadow-crm-xs">
      <div className={`mb-3 flex items-center gap-2 text-sm font-semibold ${ok ? "text-crm-green-fg" : "text-crm-red-fg"}`}>
        <span className={`grid h-5 w-5 place-items-center rounded-full ${ok ? "bg-crm-green-bg" : "bg-crm-red-bg"}`}>
          <Icon name={ok ? "check" : "x"} size={12} strokeWidth={3} />
        </span>
        {ok ? "Do" : "Don't"}
      </div>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {items.map((t) => (
          <li key={t} className="text-[13px] text-crm-ink-600">
            {t}
          </li>
        ))}
      </ul>
    </div>
  );
}
