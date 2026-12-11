"use client";

import Link from "next/link";
import { use } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { QuoteWizard } from "@/components/crm/quotes/QuoteWizard";
import { useSession } from "@/components/crm/session";
import { Btn, EmptyState, Page, Spinner } from "@/components/crm/ui";

/** Open an existing quote in the wizard. */
export default function QuotePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { token } = useSession();
  const step = Number(useSearchParams().get("step") ?? 0) || 0;
  const quote = useQuery(api.crm.quotations.get, { token, quoteId: id });

  if (quote === undefined) {
    return (
      <div className="grid h-full place-items-center">
        <Spinner />
      </div>
    );
  }
  if (quote === null) {
    return (
      <Page>
        <EmptyState
          icon="file"
          title="Quote not found"
          action={
            <Link href="/crm/quotes">
              <Btn variant="outline">All quotes</Btn>
            </Link>
          }
        />
      </Page>
    );
  }
  return (
    <QuoteWizard
      key={quote._id}
      quoteId={quote._id}
      number={quote.number}
      status={quote.status}
      leadId={quote.leadId}
      leadReference={quote.leadReference}
      initial={quote.draft}
      updatedAt={quote.updatedAt}
      sentAt={quote.sentAt}
      sentTo={quote.sentTo}
      initialStep={step}
    />
  );
}
