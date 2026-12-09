"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useSession } from "@/components/crm/session";
import { Segmented } from "@/components/crm/ui";
import { AdminDashboard } from "@/components/crm/dashboards/AdminDashboard";
import { SalesDashboard } from "@/components/crm/dashboards/SalesDashboard";
import { OpsDashboard } from "@/components/crm/dashboards/OpsDashboard";

type View = "business" | "sales" | "operations";

/**
 * One dashboard per role. Sales and operations staff land on their own desk;
 * admins get the business overview and can switch to either desk.
 */
export default function Dashboard() {
  const { me } = useSession();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  if (me.role === "sales") return <SalesDashboard />;
  if (me.role === "operations") return <OpsDashboard />;

  const raw = params.get("view");
  const view: View = raw === "sales" || raw === "operations" ? raw : "business";
  const switcher = (
    <Segmented
      value={view}
      onChange={(v) => router.replace(v === "business" ? pathname : `${pathname}?view=${v}`, { scroll: false })}
      items={[
        { id: "business", label: "Business" },
        { id: "sales", label: "Sales" },
        { id: "operations", label: "Ops" },
      ]}
    />
  );

  if (view === "sales") return <SalesDashboard switcher={switcher} />;
  if (view === "operations") return <OpsDashboard switcher={switcher} />;
  return <AdminDashboard switcher={switcher} />;
}
