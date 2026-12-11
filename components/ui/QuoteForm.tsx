"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { ConvexClientProvider } from "@/app/ConvexClientProvider";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input, Label, fieldBase } from "@/components/ui/Input";
import { SuburbField } from "@/components/ui/SuburbField";
import { melbourneDate, useMelbourneToday } from "@/lib/dates";
import { checkPhoneValidity, isValidAuPhone, PHONE_ERROR } from "@/lib/phone";

function QuoteFormInner({ defaultLocation = "" }: { defaultLocation?: string }) {
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submitQuote = useMutation(api.quotes.submit);

  // Customers may pick today or any future date (Melbourne time), never a past one.
  const minDate = useMelbourneToday();

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const formData = new FormData(e.currentTarget);
    const moveDate = String(formData.get("moveDate") ?? "");
    if (!moveDate || moveDate < melbourneDate(0)) {
      setError("Please choose today or a future date for your move.");
      return;
    }
    if (!isValidAuPhone(String(formData.get("phone") ?? ""))) {
      setError(PHONE_ERROR);
      return;
    }

    setSubmitting(true);
    try {
      await submitQuote({
        name: String(formData.get("name") ?? ""),
        phone: String(formData.get("phone") ?? ""),
        email: String(formData.get("email") ?? ""),
        moveDate,
        movingFrom: String(formData.get("movingFrom") ?? ""),
      });
      setSubmitted(true);
    } catch {
      setError("Something went wrong sending your request. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <Card className="rounded-md p-8 shadow-floating text-center">
        <div className="w-12 h-12 rounded-pill bg-teal-100 text-teal-500 grid place-items-center text-2xl mx-auto mb-4">
          ✓
        </div>
        <div className="font-display font-bold text-2xl text-ink-800 mb-2">Quote request sent!</div>
        <p className="m-0 text-sm text-ink-400 leading-[1.6]">
          We&apos;ll be back to you with a genuine upfront quote within 2 hours.
        </p>
      </Card>
    );
  }

  return (
    <Card className="rounded-md p-8 shadow-floating">
      <h1 className="font-display font-bold text-2xl text-ink-800 m-0 mb-1.5">Get your free upfront quote</h1>
      <p className="m-0 mb-6 text-sm text-ink-400 leading-[1.5]">
        A genuine quote based on your move. No callbacks from 5 competing movers. Back to you in under 2 hours.
      </p>
      <form className="grid gap-4" onSubmit={handleSubmit}>
        <div className="grid gap-1.5">
          <Label htmlFor="quote-moving-from" className="text-xs uppercase tracking-wide">
            Moving from
          </Label>
          <SuburbField
            id="quote-moving-from"
            name="movingFrom"
            placeholder="Start typing your suburb"
            defaultValue={defaultLocation}
            required
            inputClassName={`${fieldBase} rounded-pill bg-white`}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="quote-name" className="text-xs uppercase tracking-wide">
            Full name
          </Label>
          <Input id="quote-name" name="name" placeholder="Your name" required className="bg-white" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="quote-phone" className="text-xs uppercase tracking-wide">
              Phone number
            </Label>
            <Input id="quote-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="04XX XXX XXX" required onChange={(e) => checkPhoneValidity(e.currentTarget)} className="bg-white" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="quote-email" className="text-xs uppercase tracking-wide">
              Email
            </Label>
            <Input id="quote-email" name="email" type="email" placeholder="you@example.com" required className="bg-white" />
          </div>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="quote-date" className="text-xs uppercase tracking-wide">
            Move date
          </Label>
          <Input
            id="quote-date"
            name="moveDate"
            type="date"
            required
            min={minDate || undefined}
            className="bg-white"
          />
        </div>
        {error && <div className="text-sm text-danger">{error}</div>}
        <Button type="submit" variant="primary" className="w-full mt-1" disabled={submitting}>
          {submitting ? "Sending…" : "Get My Free Quote →"}
        </Button>
        <div className="text-center text-xs text-ink-400">No obligation · Fully insured · $100k cover</div>
      </form>
    </Card>
  );
}

/** Mounts the Convex client only on routes that actually render this form. */
export function QuoteForm(props: { defaultLocation?: string }) {
  return (
    <ConvexClientProvider>
      <QuoteFormInner {...props} />
    </ConvexClientProvider>
  );
}
