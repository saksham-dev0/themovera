"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useSession } from "@/components/crm/session";
import { Segmented } from "@/components/crm/ui";
import { AdminDashboard } from "@/components/crm/dashboards/AdminDashboard";
import { SalesDashboard } from "@/components/crm/dashboards/SalesDashboard";
import { OpsDashboard } from "@/components/crm/dashboards/OpsDashboard";
import { AccountsDashboard } from "@/components/crm/dashboards/AccountsDashboard";

type View = "business" | "sales" | "operations" | "accounts";
const VIEWS: View[] = ["business", "sales", "operations", "accounts"];

/**
 * One dashboard per role. Sales, operations and accounts staff land on their
 * own desk and see nothing else; admins get the business overview and can open
 * any desk.
 */
export default function Dashboard() {
  const { me } = useSession();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  if (me.role === "sales") return <SalesDashboard />;
  if (me.role === "operations") return <OpsDashboard />;
  if (me.role === "accounts") return <AccountsDashboard />;

  const raw = params.get("view") as View | null;
  const view: View = raw && VIEWS.includes(raw) ? raw : "business";
  const switcher = (
    <Segmented
      label="Dashboard view"
      value={view}
      onChange={(v) => router.replace(v === "business" ? pathname : `${pathname}?view=${v}`, { scroll: false })}
      items={[
        { id: "business", label: "Overview" },
        { id: "sales", label: "Sales" },
        { id: "operations", label: "Ops" },
        { id: "accounts", label: "Accounts" },
      ]}
    />
  );

  if (view === "sales") return <SalesDashboard switcher={switcher} />;
  if (view === "operations") return <OpsDashboard switcher={switcher} />;
  if (view === "accounts") return <AccountsDashboard switcher={switcher} />;
  return <AdminDashboard switcher={switcher} />;
}
