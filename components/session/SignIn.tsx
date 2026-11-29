"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { Crown, ClipboardText, Wrench, SignOut, ArrowRight } from "@phosphor-icons/react";
import { ROLE_LABEL, useSession, type Role } from "@/lib/session";

const ICON = { owner: Crown, supervisor: ClipboardText, mistri: Wrench } as const;
const CAN: Record<Role, string[]> = {
  owner: ["Approve, defer or reject repairs", "Receives WhatsApp alerts", "Sees costs and the record"],
  supervisor: ["Runs the floor and diagnosis", "Sends alerts to the owner", "Starts and closes repairs"],
  mistri: ["Sees work orders and parts", "Records findings and outcome", "Cannot approve spending"],
};

export function SignIn() {
  const router = useRouter();
  const { session, demo, loaded, signIn, signOut, refresh } = useSession();
  const [role, setRole] = useState<Role>("owner");
  const [pin, setPin] = useState("");
  const [name, setName] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [next, setNext] = useState("/floor");

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const n = q.get("next");
    const r = q.get("role") as Role | null;
    const id = window.setTimeout(() => {
      if (n && n.startsWith("/")) setNext(n);
      if (r && r in ROLE_LABEL) setRole(r);
    }, 0);
    if (!loaded) void refresh();
    return () => window.clearTimeout(id);
  }, [loaded, refresh]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const m = await signIn(role, pin, name);
    setBusy(false);
    if (m) setErr(m);
    else router.push(next);
  };

  return (
    <div className="mx-auto grid w-full max-w-[1100px] grid-cols-1 gap-8 px-5 py-10 md:grid-cols-[1.1fr_1fr] md:py-16">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-brass">Sign in to the plant</p>
        <h1 className="mt-2 font-headline text-[clamp(2rem,4vw,3.2rem)] font-semibold leading-[1.02] tracking-[-0.03em] text-fg">Who is using Karkhana?</h1>
        <p className="mt-3 max-w-[48ch] text-[15px] leading-relaxed text-fg-dim">
          Each role sees what it needs. Only the owner can spend money or stop a machine, and the server checks the role on every approval, not just the screen.
        </p>
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {(Object.keys(ROLE_LABEL) as Role[]).map((r) => {
            const Icon = ICON[r];
            return (
              <button
                key={r}
                type="button"
                onClick={() => setRole(r)}
                aria-pressed={role === r}
                className={clsx("rounded-[14px] border p-4 text-left transition-colors", role === r ? "border-brass bg-brass/10" : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]")}
              >
                <Icon size={22} className={role === r ? "text-brass" : "text-fg-dim"} />
                <div className="mt-2 font-headline text-[18px] font-semibold text-fg">
                  {ROLE_LABEL[r].en} <span className="font-normal text-fg-faint" lang="hi">{ROLE_LABEL[r].hi}</span>
                </div>
                <ul className="mt-2 flex flex-col gap-1 text-[12.5px] leading-snug text-fg-dim">
                  {CAN[r].map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </button>
            );
          })}
        </div>
      </div>

      <form onSubmit={submit} className="self-start rounded-[18px] border border-white/10 bg-[#101415] p-6">
        {session && (
          <div className="mb-5 flex items-center justify-between rounded-[10px] bg-white/[0.04] px-3 py-2.5 text-[13.5px] text-fg-dim">
            <span>
              Signed in as <b className="text-fg">{session.name}</b> ({ROLE_LABEL[session.role].en})
            </span>
            <button type="button" onClick={() => void signOut()} className="inline-flex items-center gap-1 text-fg hover:text-brass">
              <SignOut size={15} /> Sign out
            </button>
          </div>
        )}
        <label className="block text-[13px] text-fg-dim" htmlFor="si-name">
          Your name (optional)
        </label>
        <input id="si-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} className="mt-1.5 h-11 w-full rounded-[10px] border border-white/10 bg-black/30 px-3 text-[15px] text-fg outline-none focus:border-brass" />
        <label className="mt-4 block text-[13px] text-fg-dim" htmlFor="si-pin">
          {ROLE_LABEL[role].en} PIN
        </label>
        <input id="si-pin" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} inputMode="numeric" autoComplete="one-time-code" maxLength={12} className="mt-1.5 h-11 w-full rounded-[10px] border border-white/10 bg-black/30 px-3 font-mono text-[18px] tracking-[0.3em] text-fg outline-none focus:border-brass" />
        {err && <p className="mt-3 text-[13.5px] text-[#ff8a6b]">{err}</p>}
        <button type="submit" disabled={busy || !pin} className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-paper text-[15px] font-semibold text-ink disabled:opacity-50">
          Sign in as {ROLE_LABEL[role].en} <ArrowRight size={15} weight="bold" />
        </button>
        {demo && (
          <p className="mt-4 rounded-[10px] bg-white/[0.04] px-3 py-2.5 font-mono text-[12px] leading-relaxed text-fg-dim">
            Demo plant: PINs are public here. Owner <b className="text-fg">2036</b> · Supervisor <b className="text-fg">1111</b> · Mistri <b className="text-fg">2222</b>. A real shop sets its own in OWNER_PIN, SUPERVISOR_PIN and MISTRI_PIN.
          </p>
        )}
      </form>
    </div>
  );
}
