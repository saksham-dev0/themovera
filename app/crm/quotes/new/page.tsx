"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { QuoteWizard } from "@/components/crm/quotes/QuoteWizard";
import { useSession } from "@/components/crm/session";
import { Btn, EmptyState, Page, Spinner } from "@/components/crm/ui";
import { emptyDraft } from "@/lib/quote";

/** New quote for a lead: Moving info starts from everything the lead holds. */
export default function NewQuotePage() {
  const { token } = useSession();
  const params = useSearchParams();
  const leadParam = params.get("lead") ?? "";
  const step = Number(params.get("step") ?? 0) || 0;
  const lead = useQuery(api.crm.leads.get, leadParam ? { token, leadId: leadParam } : "skip");

  if (!leadParam || lead === null) {
    return (
      <Page>
        <EmptyState
          icon="file"
          title={leadParam ? "Lead not found" : "Pick a lead first"}
          description="Quotes are created from a lead. Open a lead and choose “Create a quote”."
          action={
            <Link href="/crm/leads">
              <Btn variant="outline">Go to leads</Btn>
            </Link>
          }
        />
      </Page>
    );
  }
  if (lead === undefined) {
    return (
      <div className="grid h-full place-items-center">
        <Spinner />
      </div>
    );
  }

  const d = lead.details;
  const initial = emptyDraft({
    customerName: lead.name,
    phone: lead.phone,
    email: lead.email,
    moveDate: lead.moveDate,
    movingFrom: lead.movingFrom,
    movingTo: lead.movingTo ?? "",
    propertyType: d?.propertyType ?? "",
    bedrooms: d?.bedrooms ?? "",
    pickupAccess: d?.pickupAccess ?? "",
    dropoffAccess: d?.dropoffAccess ?? "",
    preferredTime: d?.preferredTime ?? "",
    packingHelp: d?.packingHelp ?? "",
    notes: [d?.specialItems ? `Large / fragile items: ${d.specialItems}` : "", d?.notes ?? ""].filter(Boolean).join("\n"),
  });

  return <QuoteWizard key={lead._id} leadId={lead._id} leadReference={lead.reference} initial={initial} initialStep={step} />;
}
