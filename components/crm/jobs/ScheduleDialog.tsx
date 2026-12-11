"use client";

import { useId, useState, type FormEvent } from "react";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import { ARRIVAL_WINDOWS } from "@/lib/quote";
import { moveDateLabel } from "@/lib/crm/format";
import { rosterLabel } from "@/lib/crm/crews";
import { melbourneToday } from "@/lib/melbourne";
import { useSession } from "../session";
import { Icon } from "../icons";
import { Btn, Dialog, Field, IconBtn, Notice, Select, TextArea, TextInput, cx, focusRing } from "../ui";

export type Job = FunctionReturnType<typeof api.crm.jobs.list>["jobs"][number];

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Assign date, arrival window, crew and trucks to a booked job. */
export function ScheduleDialog({
  job,
  allJobs,
  onClose,
  initialDate,
  initialWindow,
}: {
  job: Job;
  allJobs: Job[];
  onClose: () => void;
  /** Preset from a clicked calendar slot. */
  initialDate?: string;
  initialWindow?: string;
}) {
  const { token } = useSession();
  const save = useMutation(api.crm.jobs.schedule);
  const remove = useMutation(api.crm.jobs.unschedule);
  const s = job.schedule;
  const [today] = useState(() => melbourneToday());
  // Never start on a past day: fall back to today.
  const [date, setDate] = useState(() => {
    const d = initialDate ?? s?.date ?? job.moveDate;
    return d && d >= melbourneToday() ? d : melbourneToday();
  });
  const [arrivalWindow, setArrivalWindow] = useState(initialWindow ?? s?.arrivalWindow ?? job.arrivalWindow);
  const [crew, setCrew] = useState<string[]>(s?.crew ?? []);
  const [trucks, setTrucks] = useState<string[]>(s?.trucks ?? []);
  const [notes, setNotes] = useState(s?.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Names used on other schedules, offered as suggestions.
  const known = (pick: (x: NonNullable<Job["schedule"]>) => string[]) =>
    [...new Set(allJobs.flatMap((j) => (j.schedule ? pick(j.schedule) : [])))].sort((a, b) => a.localeCompare(b));
  // Active roster from the Crews page.
  const roster = (useQuery(api.crm.crews.list, { token }) ?? []).filter((m) => m.active);
  const crewOptions: RosterGroup[] = [
    {
      title: "Crew",
      items: roster.filter((m) => m.kind === "crew").map((m) => ({ label: rosterLabel(m), detail: [m.role, m.licence !== "None" ? m.licence : ""].filter(Boolean).join(" · "), people: 1 })),
    },
    {
      title: "Sub-contractors",
      items: roster
        .filter((m) => m.kind === "subcontractor")
        .map((m) => ({ label: rosterLabel(m), detail: `${m.teamSize} movers${m.ownTruck ? " · own truck" : ""}`, people: m.teamSize })),
    },
  ];
  const truckOptions: RosterGroup[] = [
    {
      title: "Sub-contractor trucks",
      items: roster
        .filter((m) => m.kind === "subcontractor" && m.ownTruck)
        .map((m) => ({ label: `${m.businessName || m.name} truck${m.truckDetails ? ` (${m.truckDetails})` : ""}`, detail: "", people: 0 })),
    },
  ];
  const rosterNames = (groups: RosterGroup[]) => groups.flatMap((g) => g.items.map((i) => i.label.toLowerCase()));
  const knownCrew = known((x) => x.crew).filter((n) => !rosterNames(crewOptions).includes(n.toLowerCase()));
  const knownTrucks = known((x) => x.trucks).filter((n) => !rosterNames(truckOptions).includes(n.toLowerCase()));
  // People on the job: a sub-contractor counts as the team they supply.
  const peopleSelected = crew.reduce((a, n) => a + (crewOptions.flatMap((g) => g.items).find((i) => same(i.label, n))?.people ?? 1), 0);

  // Same person or truck already on another job that day.
  const sameDay = allJobs.filter((j) => j._id !== job._id && j.schedule?.date === date);
  const clashes = [
    ...crew.flatMap((n) => sameDay.filter((j) => j.schedule!.crew.some((c) => same(c, n))).map((j) => `${n} is on ${j.customerName || "another job"}${j.schedule!.arrivalWindow ? ` (${j.schedule!.arrivalWindow})` : ""}`)),
    ...trucks.flatMap((n) => sameDay.filter((j) => j.schedule!.trucks.some((t) => same(t, n))).map((j) => `${n} is on ${j.customerName || "another job"}${j.schedule!.arrivalWindow ? ` (${j.schedule!.arrivalWindow})` : ""}`)),
  ];

  const people = job.crew + (job.driverIncluded ? 0 : job.trucks);
  const pastDate = /^\d{4}-\d{2}-\d{2}$/.test(date) && date < today;
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(date) && !pastDate && crew.length > 0 && trucks.length > 0;

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      onClose();
    } catch (err) {
      const data = (err as { data?: unknown }).data;
      setError(typeof data === "string" ? data : "Couldn't save the schedule. Try again.");
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!valid || busy) return;
    void run(() => save({ token, quoteId: job._id, date, arrivalWindow, crew, trucks, notes }));
  }

  return (
    <Dialog
      title={s ? "Reschedule job" : "Schedule job"}
      description={`${job.customerName || "Customer"} · ${job.movingFrom || "—"} → ${job.movingTo || "—"}`}
      onClose={busy ? () => {} : onClose}
      width="max-w-[560px]"
      footer={
        <>
          {s && (
            <Btn variant="ghost" disabled={busy} onClick={() => void run(() => remove({ token, quoteId: job._id }))} className="me-auto text-crm-red-fg">
              Remove from schedule
            </Btn>
          )}
          <Btn variant="ghost" disabled={busy} onClick={onClose}>
            Cancel
          </Btn>
          <Btn type="submit" form="schedule-job" icon="calendar" disabled={!valid || busy}>
            {busy ? "Saving…" : "Save schedule"}
          </Btn>
        </>
      }
    >
      <form id="schedule-job" onSubmit={submit} className="flex flex-col gap-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date" required>
            {(id) => <TextInput id={id} type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} />}
          </Field>
          <Field label="Arrival window">
            {(id) => (
              <Select id={id} value={arrivalWindow} onChange={(e) => setArrivalWindow(e.target.value)}>
                <option value="">Not set</option>
                {ARRIVAL_WINDOWS.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        {pastDate && <p className="-mt-3 m-0 text-[12.5px] text-crm-red-fg">Pick today or a later date.</p>}
        {job.moveDate && date && date !== job.moveDate && <p className="-mt-3 m-0 text-[12.5px] text-crm-amber-fg">The customer asked for {moveDateLabel(job.moveDate)}.</p>}

        <NameList
          label="Crew"
          hint={`Quote needs ${people} ${people === 1 ? "person" : "people"}${job.driverIncluded ? " (driver included)" : ""}${crew.length ? `, ${peopleSelected} picked` : ""}.`}
          placeholder="Or type a name"
          roster={crewOptions}
          emptyRoster="Add people on the Crews page to pick them here."
          values={crew}
          onChange={setCrew}
          suggestions={knownCrew}
          max={30}
        />
        <NameList label="Trucks" hint={`Quote needs ${job.trucks} × ${job.truckSize}.`} placeholder="Truck name or rego" roster={truckOptions} values={trucks} onChange={setTrucks} suggestions={knownTrucks} max={10} />

        <Field label="Notes for the crew">
          {(id) => <TextArea id={id} value={notes} maxLength={2000} onChange={(e) => setNotes(e.target.value)} placeholder="Keys, parking, who to call on arrival…" className="min-h-20" />}
        </Field>

        {clashes.length > 0 && (
          <div className="rounded-xl bg-crm-amber-bg px-4 py-3 text-[13px] text-crm-amber-fg">
            <div className="font-medium">Already booked on this day</div>
            <ul className="m-0 mt-1 list-disc ps-5">
              {clashes.map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
          </div>
        )}
        {error && <Notice>{error}</Notice>}
      </form>
    </Dialog>
  );
}

type RosterGroup = { title: string; items: { label: string; detail: string; people: number }[] };

/**
 * Pick from the roster (toggle buttons), or type any name and press Add.
 * Everything picked shows as removable chips.
 */
function NameList({
  label,
  hint,
  placeholder,
  values,
  onChange,
  suggestions,
  max,
  roster = [],
  emptyRoster,
}: {
  label: string;
  hint: string;
  placeholder: string;
  values: string[];
  onChange: (v: string[]) => void;
  suggestions: string[];
  max: number;
  roster?: RosterGroup[];
  emptyRoster?: string;
}) {
  const [draft, setDraft] = useState("");
  const listId = useId();
  const inputId = useId();
  const name = draft.trim().slice(0, 60);
  const canAdd = name.length > 0 && values.length < max && !values.some((v) => same(v, name));
  const add = () => {
    if (!canAdd) return;
    onChange([...values, name]);
    setDraft("");
  };
  const quick = suggestions.filter((s) => !values.some((v) => same(v, s))).slice(0, 8);

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-[13px] font-medium text-crm-ink">
        {label} <span className="font-normal text-crm-ink-400">· {hint}</span>
      </label>
      {values.length > 0 && (
        <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
          {values.map((v) => (
            <li key={v} className="inline-flex h-7 items-center gap-1 rounded-md bg-crm-fill ps-2.5 text-[13px] text-crm-ink">
              {v}
              <IconBtn icon="x" label={`Remove ${v}`} onClick={() => onChange(values.filter((x) => x !== v))} className="size-6" />
            </li>
          ))}
        </ul>
      )}
      {roster.some((g) => g.items.length) ? (
        <div className="flex flex-col gap-2 rounded-xl p-3 ring-1 ring-crm-border">
          {roster
            .filter((g) => g.items.length)
            .map((g) => (
              <div key={g.title}>
                <div className="mb-1.5 text-[12px] text-crm-ink-400">{g.title}</div>
                <div className="flex flex-wrap gap-1.5">
                  {g.items.map((it) => {
                    const on = values.some((v) => same(v, it.label));
                    return (
                      <button
                        key={it.label}
                        type="button"
                        aria-pressed={on}
                        disabled={!on && values.length >= max}
                        onClick={() => onChange(on ? values.filter((v) => !same(v, it.label)) : [...values, it.label])}
                        className={cx(
                          "flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-left text-[12.5px] ring-1 disabled:opacity-50",
                          on ? "bg-crm-ink text-crm-surface ring-crm-ink" : "text-crm-ink ring-crm-border hover:bg-crm-fill",
                          focusRing,
                        )}
                      >
                        {on && <Icon name="check" size={13} />}
                        <span>
                          {it.label}
                          {it.detail && <span className={cx("ms-1.5", on ? "opacity-70" : "text-crm-ink-400")}>{it.detail}</span>}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
        </div>
      ) : (
        emptyRoster && <p className="m-0 text-[12.5px] text-crm-ink-400">{emptyRoster}</p>
      )}
      <div className="flex gap-2">
        <TextInput
          id={inputId}
          list={listId}
          value={draft}
          maxLength={60}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          className="flex-1"
        />
        <datalist id={listId}>
          {suggestions.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
        <Btn variant="outline" icon="plus" disabled={!canAdd} onClick={add} className="h-9">
          Add
        </Btn>
      </div>
      {quick.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {quick.map((s) => (
            <button
              key={s}
              type="button"
              disabled={values.length >= max}
              onClick={() => onChange([...values, s])}
              className="h-6 cursor-pointer rounded-md px-2 text-[12px] text-crm-ink-600 ring-1 ring-crm-border hover:bg-crm-fill hover:text-crm-ink disabled:opacity-50"
            >
              + {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
