import type { Metadata } from "next";
import { CrmShell } from "@/components/crm/CrmShell";
import { prefsInitScript } from "@/lib/crm/prefs";
import { crmFontVars } from "@/lib/crm/fonts";

export const metadata: Metadata = {
  title: "Movera CRM",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export default function CrmLayout({ children }: { children: React.ReactNode }) {
  return (
    // Preference attributes and `crm-dark` are set on this element before hydration
    // (see prefsInitScript), hence suppressHydrationWarning.
    <div id="crm-root" className={`crm-root flex min-h-screen flex-1 flex-col ${crmFontVars}`} suppressHydrationWarning>
      <script dangerouslySetInnerHTML={{ __html: prefsInitScript }} />
      <CrmShell>{children}</CrmShell>
    </div>
  );
}
