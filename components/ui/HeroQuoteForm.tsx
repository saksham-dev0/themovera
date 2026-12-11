"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { SuburbField } from "@/components/ui/SuburbField";

export function HeroQuoteForm() {
  const router = useRouter();
  const [value, setValue] = useState("");

  function goToQuote(suburb: string) {
    const params = suburb.trim() ? `?from=${encodeURIComponent(suburb.trim())}` : "";
    router.push(`/quote${params}#quote-form`);
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    goToQuote(value);
  }

  return (
    <div className="relative bg-white rounded-md shadow-floating p-2 w-full max-w-[520px]">
      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row items-stretch gap-2">
        <SuburbField
          value={value}
          onValueChange={setValue}
          onPick={goToQuote}
          placeholder="Where are you moving from?"
          aria-label="Where are you moving from?"
          wrapperClassName="flex-1 min-w-0 [&>ul]:mt-3"
          inputClassName="w-full min-w-0 border-none outline-none px-5 py-3.5 font-sans text-[15px] text-ink-800 bg-transparent placeholder:text-ink-400"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-2 font-display font-semibold text-white bg-teal-500 hover:bg-teal-600 rounded-pill text-[15px] px-6 py-3.5 transition-colors"
        >
          Get a Quote →
        </button>
      </form>
    </div>
  );
}
