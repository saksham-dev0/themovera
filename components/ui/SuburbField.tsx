"use client";

import { SuburbAutocomplete, type SuburbAutocompleteClasses } from "@/components/SuburbAutocomplete";

/** Website look for the suggestion list; each form passes its own input style. */
const LIST: Omit<SuburbAutocompleteClasses, "input"> = {
  list: "mt-1 rounded-md border border-border bg-white py-1 shadow-floating",
  option: "px-3.5 py-2.5 text-[15px]",
  optionActive: "bg-gray-100",
  name: "text-ink-800",
  meta: "text-[13px] text-ink-400",
};

/** Suburb autocomplete for the public quote forms. */
export function SuburbField({
  inputClassName,
  wrapperClassName,
  ...props
}: Omit<React.ComponentProps<typeof SuburbAutocomplete>, "classes"> & { inputClassName: string; wrapperClassName?: string }) {
  return <SuburbAutocomplete {...props} classes={{ ...LIST, input: inputClassName, wrapper: wrapperClassName }} />;
}
