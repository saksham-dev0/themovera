"use client";

import Link from "next/link";
import { use } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { InvoiceWizard } from "@/components/crm/invoices/InvoiceWizard";
import { useSession } from "@/components/crm/session";
import { Btn, EmptyState, Page, Spinner } from "@/components/crm/ui";
import { rosterLabel } from "@/lib/crm/crews";
import { canSee, itemFor } from "@/lib/crm/roles";
import { defaultInvoice } from "@/lib/invoice";

/** Invoice wizard for one scheduled job (route id = the job's quote id). */
export default function JobInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { me } = useSession();
  const item = itemFor("job-invoices");
  if (item && !canSee(item, me.role)) {
    return (
      <Page>
        <EmptyState icon="shield" title="You don't have access to this page" description="Invoices aren't part of your workspace. Ask an admin if you need them." />
      </Page>
    );
  }
  return <Loader quoteId={id} />;
}

function Loader({ quoteId }: { quoteId: string }) {
  const { token } = useSession();
  const step = Number(useSearchParams().get("step") ?? 0) || 0;
  const job = useQuery(api.crm.jobInvoices.get, { token, quoteId });
  const roster = useQuery(api.crm.crews.list, { token });

  // The wizard reads `initial` only on mount, so later server updates never reset edits.
  // An existing invoice wins; otherwise start from the quote, schedule and roster.
  const initial =
    job && roster
      ? (job.invoice?.draft ??
        defaultInvoice({
          quote: job.quote,
          arrivalWindow: job.schedule.arrivalWindow,
          crew: job.schedule.crew,
          roster: roster.map((m) => ({ label: rosterLabel(m), hourlyRate: m.hourlyRate, people: m.kind === "subcontractor" ? m.teamSize : 1 })),
          depositPaid: job.depositPaid,
        }))
      : null;

  if (job === undefined || roster === undefined || (job && !initial)) {
    return (
      <div className="grid h-full place-items-center">
        <Spinner />
      </div>
    );
  }
  if (job === null) {
    return (
      <Page>
        <EmptyState
          icon="receipt"
          title="Job not found"
          description="This job isn't scheduled any more, or the link is wrong."
          action={
            <Link href="/crm/job-invoices">
              <Btn variant="outline">Back to invoices</Btn>
            </Link>
          }
        />
      </Page>
    );
  }
  return (
    <InvoiceWizard
      key={job.quoteId}
      quoteId={job.quoteId}
      job={{ quoteNumber: job.quoteNumber, quote: job.quote, schedule: job.schedule }}
      initial={initial!}
      number={job.invoice?.number ?? null}
      status={job.invoice?.status ?? null}
      sentAt={job.invoice?.sentAt ?? null}
      sentTo={job.invoice?.sentTo ?? null}
      paid={job.invoice?.paid ?? null}
      initialStep={step}
    />
  );
}
