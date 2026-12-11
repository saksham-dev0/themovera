"use client";

import { SuburbAutocomplete } from "@/components/SuburbAutocomplete";
import { Icon } from "./icons";
import { popup } from "./ui";

/** CRM-styled suburb autocomplete (see SuburbAutocomplete). */
export function SuburbInput(props: { id?: string; name?: string; required?: boolean; placeholder?: string; autoFocus?: boolean; value?: string; onValueChange?: (v: string) => void; "aria-label"?: string }) {
  return (
    <SuburbAutocomplete
      {...props}
      showRegion
      leading={<Icon name="mapPin" size={14} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-crm-ink-400" />}
      classes={{
        input:
          "h-9 w-full rounded-lg border border-crm-border bg-crm-surface pr-3 pl-8 text-[13.5px] text-crm-ink placeholder:text-crm-ink-400 focus:border-crm-accent focus:ring-2 focus:ring-crm-accent/20 focus:outline-none",
        list: `mt-1 rounded-xl bg-crm-surface p-1 ring-1 ring-crm-border ${popup}`,
        option: "h-9 rounded-lg px-2.5 text-[13.5px]",
        optionActive: "bg-crm-fill",
        name: "text-crm-ink",
        meta: "text-[12px] text-crm-ink-400",
      }}
    />
  );
}
