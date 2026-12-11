"use client";

import type { ReactNode } from "react";
import { Icon } from "@/components/crm/icons";
import { useSession } from "@/components/crm/session";
import { setPref, usePref } from "@/components/crm/theme";
import { Btn, Face, Page, PageHeader, SectionHead, Segmented, cx, focusRing } from "@/components/crm/ui";
import { PREFS, PRESETS, type PrefName } from "@/lib/crm/prefs";
import { ROLE_LABEL } from "@/lib/crm/roles";

/** Profile + appearance (Panelo preferences). Open to every role; saved per device. */
export default function SettingsPage() {
  const { me, logout } = useSession();
  const [mode, setMode] = usePref("mode");
  const [preset, setPreset] = usePref("preset");
  const [font, setFont] = usePref("font");
  const [width, setWidth] = usePref("width");
  const [sidebar, setSidebar] = usePref("sidebar");

  const reset = () => (Object.keys(PREFS) as PrefName[]).forEach((n) => setPref(n, PREFS[n].fallback as never));

  return (
    <Page className="max-w-[880px]">
      <PageHeader title="Settings" description="Your profile and how the CRM looks on this device." actions={<Btn variant="outline" onClick={reset}>Reset to defaults</Btn>} />

      <section className="mt-8">
        <SectionHead title="Profile" />
        <div className="flex flex-wrap items-center gap-3 rounded-xl p-4 ring-1 ring-crm-border">
          <Face name={me.name} size="size-11" className="rounded-xl text-[14px]" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[14px] font-medium text-crm-ink">{me.name}</div>
            <div className="truncate text-[13px] text-crm-ink-400">
              {me.email} · {ROLE_LABEL[me.role]}
            </div>
          </div>
          <Btn variant="outline" icon="logout" onClick={logout}>
            Sign out
          </Btn>
        </div>
      </section>

      <section className="mt-10">
        <SectionHead title="Appearance" />
        <div className="rounded-xl ring-1 ring-crm-border">
          <Row title="Theme" sub="Light, dark, or follow your device.">
            <Segmented label="Theme" value={mode} onChange={setMode} items={[{ id: "light", label: "Light" }, { id: "dark", label: "Dark" }, { id: "system", label: "System" }]} />
          </Row>
          <Row title="Accent" sub={PRESETS.find((p) => p.id === preset)?.note ?? ""}>
            <div role="radiogroup" aria-label="Accent" className="flex gap-1.5">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={preset === p.id}
                  aria-label={p.name}
                  title={p.name}
                  onClick={() => setPreset(p.id)}
                  className={cx("grid size-8 cursor-pointer place-items-center rounded-lg ring-1 ring-crm-border", preset === p.id && "ring-2 ring-crm-ink", focusRing)}
                >
                  <span className="grid size-5 place-items-center rounded-full text-white" style={{ background: p.swatch }}>
                    {preset === p.id && <Icon name="check" size={11} strokeWidth={3} />}
                  </span>
                </button>
              ))}
            </div>
          </Row>
          <Row title="Font" sub="The interface typeface.">
            <Segmented label="Font" value={font} onChange={setFont} items={[{ id: "inter", label: "Inter" }, { id: "geist", label: "Geist" }, { id: "hanken", label: "Hanken" }]} />
          </Row>
          <Row title="Content width" sub="Centred keeps pages readable on wide screens.">
            <Segmented label="Content width" value={width} onChange={setWidth} items={[{ id: "centered", label: "Centred" }, { id: "full", label: "Full" }]} />
          </Row>
          <Row title="Sidebar" sub="Collapse to an icon rail for more room.">
            <Segmented label="Sidebar" value={sidebar} onChange={setSidebar} items={[{ id: "expanded", label: "Expanded" }, { id: "collapsed", label: "Rail" }]} />
          </Row>
        </div>
      </section>
    </Page>
  );
}

function Row({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-crm-border px-4 py-3.5 last:border-b-0">
      <div className="mr-auto min-w-0">
        <div className="text-[14px] font-medium text-crm-ink">{title}</div>
        <div className="text-[13px] text-crm-ink-400">{sub}</div>
      </div>
      {children}
    </div>
  );
}
