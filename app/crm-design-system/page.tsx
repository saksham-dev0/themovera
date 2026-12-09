import type { Metadata } from "next";
import { PaneloDesignSystem } from "@/components/crm/design-system/PaneloDesignSystem";
import { crmFontVars } from "@/lib/crm/fonts";
import { prefsInitScript } from "@/lib/crm/prefs";

// Internal reference for building the CRM UI — never index it.
export const metadata: Metadata = {
  title: "CRM Design System | Movera (internal)",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export default function CrmDesignSystemPage() {
  return (
    // Same root and preferences as /crm, so tokens, modes and presets match the app.
    <div
      id="crm-root"
      className={`crm-root flex min-h-screen flex-1 flex-col ${crmFontVars}`}
      style={{ background: "var(--color-crm-ground)" }}
      suppressHydrationWarning
    >
      <script dangerouslySetInnerHTML={{ __html: prefsInitScript }} />
      <PaneloDesignSystem />
    </div>
  );
}
