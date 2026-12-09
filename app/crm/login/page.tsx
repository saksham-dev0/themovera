"use client";

import Image from "next/image";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "convex/react";
import { api } from "@/convex/_generated/api";
import { setStoredToken } from "@/components/crm/session";
import { Icon } from "@/components/crm/icons";
import { Btn, Field, Notice, TextInput, errorText } from "@/components/crm/ui";

export default function CrmLogin() {
  const login = useAction(api.crm.authNode.login);
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const { token } = await login({ email: String(f.get("email")), password: String(f.get("password")) });
      setStoredToken(token);
      router.replace("/crm");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-svh flex-1 bg-crm-ground lg:grid-cols-2">
      <div className="flex flex-col px-6 py-8 sm:px-10">
        <div className="flex items-center gap-2">
          <Image src="/Logo.png" alt="" width={28} height={28} className="h-7 w-7 rounded-md bg-white p-0.5 ring-1 ring-crm-border" priority />
          <span className="text-base font-semibold tracking-[-0.02em] text-crm-ink">Movera</span>
          <span className="rounded-md border border-crm-border bg-crm-surface px-1.5 py-px text-[11px] font-medium text-crm-ink-600">CRM</span>
        </div>
        <div className="flex flex-1 items-center justify-center py-10">
          <form onSubmit={submit} className="animate-crm-pop flex w-full max-w-[360px] flex-col gap-5">
            <div className="flex flex-col gap-1">
              <h1 className="m-0 text-2xl font-semibold tracking-tight text-crm-ink">Welcome back</h1>
              <p className="m-0 text-sm text-crm-ink-400">Sign in to manage leads, quotes and scheduling.</p>
            </div>
            <Field label="Email">
              {(id) => <TextInput id={id} name="email" type="email" autoComplete="username" placeholder="you@movera.com.au" required />}
            </Field>
            <Field label="Password">
              {(id) => <TextInput id={id} name="password" type="password" autoComplete="current-password" placeholder="••••••••" required />}
            </Field>
            {error && <Notice>{error}</Notice>}
            <Btn type="submit" disabled={busy} className="w-full">
              {busy ? "Signing in…" : "Sign in"}
            </Btn>
            <p className="m-0 text-center text-xs text-crm-ink-400">Staff only. Ask an admin if you need an account.</p>
          </form>
        </div>
        <p className="m-0 text-xs text-crm-ink-400">© {new Date().getFullYear()} Movera</p>
      </div>

      <aside className="relative hidden overflow-hidden p-3 lg:flex">
        <div className="relative flex flex-1 flex-col justify-between overflow-hidden rounded-2xl bg-crm-hero bg-linear-to-br from-white/15 via-transparent to-black/25 p-10 text-white">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-[0.12] [background-image:linear-gradient(white_1px,transparent_1px),linear-gradient(90deg,white_1px,transparent_1px)] [background-size:40px_40px] [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_70%)]"
          />
          <span className="relative w-fit rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-medium">Movera CRM</span>
          <div className="relative flex flex-col gap-6">
            <h2 className="m-0 max-w-md text-[32px] font-semibold leading-[1.15] tracking-tight">Every lead, quote and move in one place.</h2>
            <ul className="m-0 flex list-none flex-col gap-3 p-0 text-sm text-white/85">
              {["Assign and follow up on new enquiries", "Build quotes and send them in minutes", "Schedule crews and trucks on one calendar"].map((t) => (
                <li key={t} className="flex items-center gap-2.5">
                  <span className="grid h-5 w-5 place-items-center rounded-full bg-white/15">
                    <Icon name="check" size={12} strokeWidth={3} />
                  </span>
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </aside>
    </div>
  );
}
