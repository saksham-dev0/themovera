"use client";

import { useId, useState, type ReactNode } from "react";
import { searchSuburbs } from "@/lib/melbourneSuburbs";

const join = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");

export type SuburbAutocompleteClasses = {
  wrapper?: string;
  input: string;
  list: string;
  option: string;
  optionActive: string;
  name?: string;
  meta?: string;
};

/**
 * Suburb box shared by the website forms and the CRM: suggests Melbourne
 * suburbs as you type ("rich" → Richmond VIC 3121, "3150" → Glen Waverley…).
 * Picking fills "Suburb VIC postcode"; anything else typed (a street address,
 * a regional town) is kept as typed. Works controlled (`value` + `onValueChange`)
 * or uncontrolled (`defaultValue`), and submits through `name` either way.
 * Each surface passes its own look via `classes`.
 */
export function SuburbAutocomplete({
  classes,
  value: controlled,
  defaultValue = "",
  onValueChange,
  onPick,
  leading,
  showRegion = false,
  ...input
}: {
  classes: SuburbAutocompleteClasses;
  value?: string;
  defaultValue?: string;
  onValueChange?: (v: string) => void;
  /** Called after a suggestion is chosen (e.g. to navigate). */
  onPick?: (label: string) => void;
  /** Icon or adornment drawn before the text. */
  leading?: ReactNode;
  showRegion?: boolean;
  id?: string;
  name?: string;
  required?: boolean;
  placeholder?: string;
  autoFocus?: boolean;
  "aria-label"?: string;
}) {
  const listId = useId();
  const [own, setOwn] = useState(defaultValue);
  const value = controlled ?? own;
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);

  const set = (v: string) => {
    if (controlled === undefined) setOwn(v);
    onValueChange?.(v);
  };

  const matches = open ? searchSuburbs(value) : [];
  // Don't suggest what has already been picked.
  const list = matches.length === 1 && matches[0].label === value ? [] : matches;
  const showing = list.length > 0;
  const active = Math.min(cursor, list.length - 1);

  function pick(label: string) {
    set(label);
    setOpen(false);
    onPick?.(label);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setCursor((c) => Math.min(c + 1, list.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setCursor((c) => Math.max(c - 1, 0));
    } else if (e.key === "Enter" && showing) {
      e.preventDefault(); // choose the suggestion, don't submit the form
      pick(list[active].label);
    } else if (e.key === "Tab" && showing && value.trim()) {
      pick(list[active].label);
    } else if (e.key === "Escape" && showing) {
      e.stopPropagation(); // close the list, not a surrounding dialog
      setOpen(false);
    }
  }

  return (
    <div className={join("relative", classes.wrapper)}>
      {leading}
      <input
        {...input}
        maxLength={300}
        autoComplete="off"
        role="combobox"
        aria-expanded={showing}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showing ? `${listId}-${active}` : undefined}
        value={value}
        onChange={(e) => {
          set(e.target.value);
          setOpen(true);
          setCursor(0);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        className={classes.input}
      />
      {showing && (
        <ul id={listId} role="listbox" className={join("absolute inset-x-0 top-full z-30 m-0 max-h-72 list-none overflow-y-auto", classes.list)}>
          {list.map((s, i) => (
            <li
              key={s.label}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              // mousedown, so the pick lands before the input's blur closes the list
              onMouseDown={(e) => {
                e.preventDefault();
                pick(s.label);
              }}
              onMouseMove={() => setCursor(i)}
              className={join("flex cursor-pointer items-center gap-2", classes.option, i === active && classes.optionActive)}
            >
              <span className={join("truncate", classes.name)}>{s.name}</span>
              <span className={join("tabular-nums", classes.meta)}>VIC {s.postcode}</span>
              {showRegion && <span className={join("ms-auto truncate", classes.meta)}>{s.region}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
