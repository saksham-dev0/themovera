"use client";

import Link from "next/link";
import { use } from "react";
import { notFound } from "next/navigation";
import { useSession } from "@/components/crm/session";
import { Btn, EmptyState, Page, PageHeader } from "@/components/crm/ui";
import { canSee, itemFor } from "@/lib/crm/roles";

/**
 * Every sidebar page that isn't built yet lands here: correct title, correct
 * access rules, an empty body. Replace a slug with its own folder
 * (app/crm/<slug>/page.tsx) when its feature is built; that route wins.
 */
export default function SectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = use(params);
  const { me } = useSession();
  const item = itemFor(section);
  if (!item || !item.slug) notFound();

  if (!canSee(item, me.role)) {
    return (
      <Page>
        <EmptyState
          icon="shield"
          title="You don't have access to this page"
          description={`${item.label} isn't part of your workspace. Ask an admin if you need it.`}
          action={
            <Link href="/crm">
              <Btn variant="outline">Back to dashboard</Btn>
            </Link>
          }
        />
      </Page>
    );
  }

  return (
    <Page>
      <PageHeader title={item.label} description={item.blurb} />
      <div className="mt-8 rounded-xl border border-dashed border-crm-line">
        <EmptyState icon={item.icon} title="Coming soon" description={`The ${item.label.toLowerCase()} screen will be built here.`} />
      </div>
    </Page>
  );
}
