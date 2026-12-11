"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { PaymentDialog } from "@/components/crm/accounts/PaymentDialog";
import { Facts, MoneyRow, SearchBox, Section, SidePanel, Tabs } from "@/components/crm/accounts/shared";
import { Icon } from "@/components/crm/icons";
import { useSession } from "@/components/crm/session";
import { Btn, Chip, EmptyState, Face, Page, PageHeader, Spinner, StatCards, cx, focusRing } from "@/components/crm/ui";
import { dateTimeLabel, moveDateLabel } from "@/lib/crm/format";
import { canSee, itemFor } from "@/lib/crm/roles";
import { useNow } from "@/lib/crm/useNow";
import { melbourneToday } from "@/lib/melbourne";
import { audCents } from "@/lib/quote";

type CrewJob = FunctionReturnType<typeof api.crm.accounts.crewDue>["jobs"][number];
type Payee = CrewJob["payees"][number];
type PaidRow = FunctionReturnType<typeof api.crm.accounts.crewPaid>["rows"][number];
type View = "people" | "jobs" | "paid";

/** One unpaid (job, person) pair. */
type Owed = { job: CrewJob; payee: Payee };
type Person = { name: string; owed: Owed[]; total: number; oldest: string };
type PayRequest = { title: string; description: string; items: { quoteId: Id<"quotations">; payee: string; amount: number }[]; total: number; single: boolean };

const hrs = (n: number) => `${Math.round(n * 100) / 100} ${n === 1 ? "hr" : "hrs"}`;
const words = (q: string) => q.toLowerCase().split(/\s+/).filter(Boolean);
const hit = (hay: string[], q: string) => words(q).every((w) => hay.join(" ").toLowerCase().includes(w));

/** Accounts: what each crew member and sub-contractor is owed, and what has been paid out. */
export default function PayoutsPage() {
  const { me } = useSession();
  const item = itemFor("payouts");
  if (item && !canSee(item, me.role)) {
    return (
      <Page>
        <EmptyState icon="shield" title="You don't have access to this page" description="Payouts aren't part of your workspace. Ask an admin if you need them." />
      </Page>
    );
  }
  return <Payouts />;
}

function Payouts() {
  const { token } = useSession();
  const now = useNow();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const selectedJob = params.get("job");
  const selectedPerson = params.get("person");
  const due = useQuery(api.crm.accounts.crewDue, { token });
  const paid = useQuery(api.crm.accounts.crewPaid, { token });
  const payPeople = useMutation(api.crm.accounts.payPeople);
  const [view, setView] = useState<View>("people");
  const [q, setQ] = useState("");
  const [paying, setPaying] = useState<PayRequest | null>(null);

  const jobs = due?.jobs ?? [];
  const paidRows = paid?.rows ?? [];

  // Group everything still owed by person.
  const peopleMap = new Map<string, Person>();
  for (const job of jobs) {
    for (const payee of job.payees) {
      if (payee.payout || payee.total <= 0) continue;
      const p = peopleMap.get(payee.name) ?? { name: payee.name, owed: [], total: 0, oldest: job.jobDate };
      p.owed.push({ job, payee });
      p.total = Math.round((p.total + payee.total) * 100) / 100;
      if (job.jobDate < p.oldest) p.oldest = job.jobDate;
      peopleMap.set(payee.name, p);
    }
  }
  const people = [...peopleMap.values()].sort((a, b) => b.total - a.total);
  const owedTotal = people.reduce((a, p) => a + p.total, 0);
  const month = melbourneToday(now).slice(0, 7);
  const paidThisMonth = paidRows.filter((r) => melbourneToday(r.at).slice(0, 7) === month);
  const loaded = due !== undefined && paid !== undefined;

  const go = (key: "job" | "person" | null, value?: string) => router.replace(key && value ? `${pathname}?${key}=${encodeURIComponent(value)}` : pathname, { scroll: false });

  const askPay = (owed: Owed[], name: string) => {
    const total = Math.round(owed.reduce((a, o) => a + o.payee.total, 0) * 100) / 100;
    setPaying({
      title: `Pay ${name}`,
      description: owed.length === 1 ? `For invoice #${owed[0].job.number} (${owed[0].job.customerName || "job"}).` : `Pays ${name} for ${owed.length} jobs in one go, each recorded separately.`,
      items: owed.map((o) => ({ quoteId: o.job.quoteId, payee: o.payee.name, amount: o.payee.total })),
      total,
      single: owed.length === 1,
    });
  };

  const shownPeople = people.filter((p) => hit([p.name, ...p.owed.map((o) => o.job.customerName), ...p.owed.map((o) => `#${o.job.number}`)], q));
  const shownJobs = jobs.filter((j) => hit([j.customerName, `#${j.number}`, String(j.number), ...j.payees.map((p) => p.name)], q));
  const shownPaid = paidRows.filter((r) => hit([r.payee, r.customerName, `#${r.number}`, r.method, r.note], q));

  return (
    <div className="relative flex h-full min-h-0">
      <div className="min-w-0 flex-1 overflow-y-auto">
        <div className="crm-content mx-auto w-full max-w-[1240px] px-4 pt-7 pb-10 sm:px-6">
          <PageHeader title="Payouts" description="What each crew member and sub-contractor is owed from final invoices. Pay them, then record it here." />

          <div className="mt-6">
            <StatCards
              stats={[
                { label: "To pay", value: loaded ? audCents(owedTotal) : "–", icon: "wallet", since: `${people.length} ${people.length === 1 ? "person" : "people"}` },
                { label: "Paid this month", value: loaded ? audCents(paidThisMonth.reduce((a, r) => a + r.amount, 0)) : "–", icon: "check", since: `${paidThisMonth.length} ${paidThisMonth.length === 1 ? "payment" : "payments"}` },
                { label: "Jobs with pay due", value: loaded ? String(jobs.length) : "–", icon: "hardHat", since: "Someone still owed" },
                { label: "Customer not paid yet", value: loaded ? String(jobs.filter((j) => !j.clientPaid).length) : "–", icon: "alert", since: "Of the jobs with pay due" },
              ]}
            />
          </div>

          <div className="mt-6 flex flex-wrap items-end justify-between gap-3 border-b border-crm-border">
            <Tabs
              label="Payout lists"
              value={view}
              onChange={setView}
              tabs={[
                { id: "people", label: "By person", count: due ? people.length : null },
                { id: "jobs", label: "By job", count: due ? jobs.length : null },
                { id: "paid", label: "Paid", count: paid ? paidRows.length : null },
              ]}
            />
            <SearchBox value={q} onChange={setQ} placeholder="Search person, customer, invoice #…" label="Search payouts" />
          </div>

          {(view === "paid" ? paid : due) === undefined ? (
            <div className="grid place-items-center py-20">
              <Spinner />
            </div>
          ) : view === "people" ? (
            people.length === 0 ? (
              <EmptyState icon="wallet" title="Nobody is owed anything" description="People show here once operations marks a job's invoice final." />
            ) : shownPeople.length === 0 ? (
              <NoMatch />
            ) : (
              <ul className="m-0 mt-1 list-none p-0">
                {shownPeople.map((p) => (
                  <li key={p.name} className="border-b border-crm-border last:border-b-0">
                    <button type="button" onClick={() => go("person", p.name)} className={cx(rowBtn, selectedPerson === p.name && "bg-crm-hover", focusRing)}>
                      <Face name={p.name} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] text-crm-ink">{p.name}</span>
                        <span className="block truncate text-[12.5px] text-crm-ink-400">
                          {p.owed.length} {p.owed.length === 1 ? "job" : "jobs"} · oldest {moveDateLabel(p.oldest, false)}
                        </span>
                      </span>
                      <span className="w-28 shrink-0 text-right text-[13.5px] font-medium tabular-nums text-crm-ink">{audCents(p.total)}</span>
                      <span className="hidden w-[100px] shrink-0 text-right sm:block">
                        <Chip tone="amber" dot>
                          To pay
                        </Chip>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )
          ) : view === "jobs" ? (
            jobs.length === 0 ? (
              <EmptyState icon="wallet" title="No jobs with pay due" description="Jobs show here once operations marks their invoice final." />
            ) : shownJobs.length === 0 ? (
              <NoMatch />
            ) : (
              <ul className="m-0 mt-1 list-none p-0">
                {shownJobs.map((j) => {
                  const owing = j.payees.filter((p) => p.total > 0);
                  const done = owing.filter((p) => p.payout).length;
                  const left = owing.filter((p) => !p.payout).reduce((a, p) => a + p.total, 0);
                  return (
                    <li key={j.quoteId} className="border-b border-crm-border last:border-b-0">
                      <button type="button" onClick={() => go("job", j.quoteId)} className={cx(rowBtn, selectedJob === j.quoteId && "bg-crm-hover", focusRing)}>
                        <Face name={j.customerName || "?"} />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className="truncate text-[14px] text-crm-ink">{j.customerName || "Unnamed customer"}</span>
                            <span className="font-mono text-[11.5px] text-crm-ink-400">INV#{j.number}</span>
                          </span>
                          <span className="block truncate text-[12.5px] text-crm-ink-400">{owing.map((p) => p.name).join(", ")}</span>
                        </span>
                        <span className="hidden w-36 shrink-0 text-[12.5px] text-crm-ink-600 md:block">Job {moveDateLabel(j.jobDate, false)}</span>
                        <span className="w-24 shrink-0 text-right">
                          <span className="block text-[13.5px] font-medium tabular-nums text-crm-ink">{audCents(left)}</span>
                          <span className="block text-[12px] text-crm-ink-400">left to pay</span>
                        </span>
                        <span className="hidden w-[120px] shrink-0 text-right sm:block">
                          {!j.clientPaid ? (
                            <Chip tone="grey" dot>
                              Customer unpaid
                            </Chip>
                          ) : done > 0 ? (
                            <Chip tone="blue" dot>
                              {done} of {owing.length} paid
                            </Chip>
                          ) : (
                            <Chip tone="amber" dot>
                              To pay
                            </Chip>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )
          ) : paidRows.length === 0 ? (
            <EmptyState icon="check" title="No payouts yet" description="Payments show here once you record them." />
          ) : shownPaid.length === 0 ? (
            <NoMatch />
          ) : (
            <ul className="m-0 mt-1 list-none p-0">
              {shownPaid.map((r) => (
                <li key={r.id} className="border-b border-crm-border last:border-b-0">
                  <button type="button" onClick={() => go("job", r.quoteId)} className={cx(rowBtn, selectedJob === r.quoteId && "bg-crm-hover", focusRing)}>
                    <Face name={r.payee} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] text-crm-ink">{r.payee}</span>
                      <span className="block truncate text-[12.5px] text-crm-ink-400">
                        {r.customerName} · INV#{r.number}
                        {r.note && ` · ${r.note}`}
                      </span>
                    </span>
                    <span className="hidden w-48 shrink-0 text-[12.5px] md:block">
                      <span className="block text-crm-ink-600">
                        {r.method} · {dateTimeLabel(r.at)}
                      </span>
                      <span className="block text-crm-ink-400">by {r.by}</span>
                    </span>
                    <span className="w-24 shrink-0 text-right text-[13.5px] font-medium tabular-nums text-crm-ink">{audCents(r.amount)}</span>
                    <span className="hidden w-[100px] shrink-0 text-right sm:block">
                      <Chip tone="green" dot>
                        Paid
                      </Chip>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {(due?.capped || paid?.capped) && <p className="m-0 mt-4 text-[12.5px] text-crm-ink-400">Showing the latest 500.</p>}
        </div>
      </div>

      {selectedPerson ? (
        <SidePanel label="Person's payouts" heading="Person" onClose={() => go(null)}>
          {!loaded ? (
            <Loading />
          ) : (
            <PersonDetail
              name={selectedPerson}
              person={peopleMap.get(selectedPerson) ?? null}
              history={paidRows.filter((r) => r.payee === selectedPerson)}
              onPay={askPay}
              onOpenJob={(id) => go("job", id)}
            />
          )}
        </SidePanel>
      ) : selectedJob ? (
        <JobPanel key={selectedJob} quoteId={selectedJob} onClose={() => go(null)} onPay={askPay} onOpenPerson={(n) => go("person", n)} />
      ) : null}

      {paying && (
        <PaymentDialog
          title={paying.title}
          description={paying.description}
          amountLabel={paying.single ? "Amount paid" : "Total paid"}
          defaultAmount={paying.total}
          lockAmount={!paying.single}
          hint={paying.single ? `Owed for this job: ${audCents(paying.total)}` : `${paying.items.length} jobs, each recorded at what's owed.`}
          withNote
          confirmLabel="Record payout"
          onClose={() => setPaying(null)}
          onConfirm={async (amount, method, note) => {
            const items = paying.single ? [{ ...paying.items[0], amount }] : paying.items;
            await payPeople({ token, items, method, note });
            setPaying(null);
          }}
        />
      )}
    </div>
  );
}

const rowBtn = "flex min-h-[52px] w-full cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-crm-hover";

function NoMatch() {
  return <EmptyState icon="search" title="No matches" description="Try a different name or invoice number." />;
}

function Loading() {
  return (
    <div className="grid place-items-center py-16">
      <Spinner />
    </div>
  );
}

/** One person's pay on one job: labour, extras, deductions. */
function PayeeLines({ p }: { p: Payee }) {
  return (
    <>
      {p.lines.map((l, i) => (
        <MoneyRow key={i} label="Labour" detail={`${hrs(l.hours)} at ${audCents(l.rate)}/hr`} amount={audCents(l.amount)} />
      ))}
      {p.additions.map((a, i) => (
        <MoneyRow key={`a${i}`} label={a.label} detail={a.shared ? "Shared, split evenly" : undefined} amount={audCents(a.amount)} />
      ))}
      {p.deductions.map((a, i) => (
        <MoneyRow key={`d${i}`} label={a.label} detail={a.shared ? "Shared, split evenly" : undefined} amount={`−${audCents(a.amount)}`} />
      ))}
    </>
  );
}

function PersonDetail({
  name,
  person,
  history,
  onPay,
  onOpenJob,
}: {
  name: string;
  person: Person | null;
  history: PaidRow[];
  onPay: (owed: Owed[], name: string) => void;
  onOpenJob: (quoteId: string) => void;
}) {
  const { token } = useSession();
  const undo = useMutation(api.crm.accounts.undoPayout);
  return (
    <>
      <div className="flex items-center gap-3">
        <Face name={name} size="size-10" className="rounded-[10px] text-[13px]" />
        <div className="min-w-0">
          <h2 className="m-0 truncate text-[17px] font-semibold tracking-tight text-crm-ink">{name}</h2>
          <div className="mt-0.5 text-[12.5px] text-crm-ink-400">{person ? `Owed ${audCents(person.total)} for ${person.owed.length} ${person.owed.length === 1 ? "job" : "jobs"}` : "Nothing owed right now"}</div>
        </div>
      </div>

      {person && (
        <>
          <Btn icon="wallet" className="mt-4 h-9 w-full" onClick={() => onPay(person.owed, name)}>
            Pay {name.split(" ")[0]} · {audCents(person.total)}
          </Btn>
          {person.owed.some((o) => !o.job.clientPaid) && <p className="m-0 mt-2 text-[12.5px] text-crm-amber-fg">Some of these customers haven&apos;t paid their invoice yet.</p>}

          <div className="mt-5">
            <Section title="Owed">
              <ul className="m-0 list-none p-0">
                {person.owed.map((o) => (
                  <li key={o.job.quoteId} className="mb-3 rounded-xl p-3 ring-1 ring-crm-border">
                    <div className="flex items-start justify-between gap-2">
                      <button type="button" onClick={() => onOpenJob(o.job.quoteId)} className={cx("min-w-0 cursor-pointer rounded text-left hover:underline", focusRing)}>
                        <span className="block truncate text-[13.5px] font-medium text-crm-ink">{o.job.customerName || "Job"}</span>
                        <span className="block text-[12px] text-crm-ink-400">
                          INV#{o.job.number} · {moveDateLabel(o.job.jobDate, false)}
                          {!o.job.clientPaid && " · customer unpaid"}
                        </span>
                      </button>
                      <Btn variant="outline" onClick={() => onPay([o], name)}>
                        Pay
                      </Btn>
                    </div>
                    <div className="mt-2">
                      <PayeeLines p={o.payee} />
                      <MoneyRow label="This job" amount={audCents(o.payee.total)} strong />
                    </div>
                  </li>
                ))}
              </ul>
            </Section>
          </div>
        </>
      )}

      <div className="mt-5">
        <Section title="Paid before">
          {history.length === 0 ? (
            <p className="m-0 text-[13px] text-crm-ink-400">No payouts recorded.</p>
          ) : (
            history.map((r) => (
              <MoneyRow
                key={r.id}
                label={
                  <>
                    {r.customerName} · INV#{r.number}{" "}
                    <button type="button" onClick={() => void undo({ token, payoutId: r.id })} className={cx("ms-1 cursor-pointer rounded text-[12px] text-crm-ink-400 underline underline-offset-2 hover:text-crm-ink", focusRing)}>
                      Undo
                    </button>
                  </>
                }
                detail={`${r.method} · ${dateTimeLabel(r.at)}${r.note ? ` · ${r.note}` : ""}`}
                amount={audCents(r.amount)}
              />
            ))
          )}
        </Section>
      </div>
    </>
  );
}

function JobPanel({ quoteId, onClose, onPay, onOpenPerson }: { quoteId: string; onClose: () => void; onPay: (owed: Owed[], name: string) => void; onOpenPerson: (name: string) => void }) {
  const { token } = useSession();
  const job = useQuery(api.crm.accounts.crewJobDetail, { token, quoteId });
  const undo = useMutation(api.crm.accounts.undoPayout);
  return (
    <SidePanel label="Job payouts" heading={<>Payouts{job && <span className="ms-1.5 font-mono text-crm-ink-400">INV#{job.number}</span>}</>} onClose={onClose}>
      {job === undefined ? (
        <Loading />
      ) : job === null ? (
        <p className="m-0 py-10 text-center text-[13px] text-crm-ink-400">This job has no invoice any more.</p>
      ) : (
        <>
          <div className="flex items-center gap-3">
            <Face name={job.customerName || "?"} size="size-10" className="rounded-[10px] text-[13px]" />
            <div className="min-w-0">
              <h2 className="m-0 truncate text-[17px] font-semibold tracking-tight text-crm-ink">{job.customerName || "Unnamed customer"}</h2>
              <div className="mt-0.5 text-[12.5px] text-crm-ink-400">Job {moveDateLabel(job.jobDate)}</div>
            </div>
          </div>
          {!job.clientPaid && <p className="m-0 mt-3 text-[12.5px] text-crm-amber-fg">The customer hasn&apos;t paid this invoice yet.</p>}

          <div className="mt-5">
            <Section title="People">
              {job.payees.length === 0 && <p className="m-0 text-[13px] text-crm-ink-400">No crew on this invoice.</p>}
              <ul className="m-0 list-none p-0">
                {job.payees.map((p) => (
                  <li key={p.name} className="mb-3 rounded-xl p-3 ring-1 ring-crm-border">
                    <div className="flex items-center justify-between gap-2">
                      <button type="button" onClick={() => onOpenPerson(p.name)} className={cx("min-w-0 cursor-pointer truncate rounded text-left text-[13.5px] font-medium text-crm-ink hover:underline", focusRing)}>
                        {p.name}
                      </button>
                      {p.payout ? (
                        <Chip tone="green" dot>
                          Paid
                        </Chip>
                      ) : p.total > 0 ? (
                        <Btn variant="outline" onClick={() => onPay([{ job, payee: p }], p.name)}>
                          Pay
                        </Btn>
                      ) : (
                        <Chip tone="grey">Nothing owed</Chip>
                      )}
                    </div>
                    <div className="mt-2">
                      <PayeeLines p={p} />
                      <MoneyRow label="Owed" amount={audCents(p.total)} strong />
                    </div>
                    {p.payout && (
                      <div className="mt-2 flex items-start gap-2 rounded-lg bg-crm-green-bg px-2.5 py-2 text-[12.5px] text-crm-green-fg">
                        <Icon name="check" size={14} className="mt-0.5 shrink-0" />
                        <span className="min-w-0 flex-1">
                          Paid {audCents(p.payout.amount)} · {p.payout.method}, {dateTimeLabel(p.payout.at)} · {p.payout.by}
                          {p.payout.note && <span className="block">Ref: {p.payout.note}</span>}
                          {p.payout.amount !== p.total && <span className="block">Owed changed to {audCents(p.total)} since this was paid.</span>}
                        </span>
                        <button type="button" onClick={() => void undo({ token, payoutId: p.payout!.id })} className={cx("cursor-pointer rounded font-medium underline underline-offset-2 hover:no-underline", focusRing)}>
                          Undo
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </Section>

            {job.orphans.length > 0 && (
              <Section title="Paid, no longer on the invoice">
                {job.orphans.map((o) => (
                  <MoneyRow
                    key={o.payout.id}
                    label={
                      <>
                        {o.payee}{" "}
                        <button type="button" onClick={() => void undo({ token, payoutId: o.payout.id })} className={cx("ms-1 cursor-pointer rounded text-[12px] text-crm-ink-400 underline underline-offset-2 hover:text-crm-ink", focusRing)}>
                          Undo
                        </button>
                      </>
                    }
                    detail={`${o.payout.method} · ${dateTimeLabel(o.payout.at)}`}
                    amount={audCents(o.payout.amount)}
                  />
                ))}
              </Section>
            )}

            <Section title="Total">
              <MoneyRow label="Crew charges on the invoice" amount={audCents(job.crewTotal)} strong />
            </Section>
            {job.notes && (
              <Section title="Details">
                <Facts rows={[["Crew notes", job.notes]]} />
              </Section>
            )}
          </div>
        </>
      )}
    </SidePanel>
  );
}
