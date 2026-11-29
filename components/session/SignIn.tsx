"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { Crown, ClipboardText, Wrench, SignOut, ArrowRight, Check, X, Star } from "@phosphor-icons/react";
import { ROLE_LABEL, useSession, type Role } from "@/lib/session";
import { CAPABILITIES, DEMO_PIN, PERSONAS } from "@/lib/personas";

const ICON = { owner: Crown, supervisor: ClipboardText, mistri: Wrench } as const;

/** Personas, their PINs and capabilities, with one-click sign-in. */
export function SignIn() {
  const router = useRouter();
  const { session, demo, loaded, signIn, signOut, refresh } = useSession();
  const [role, setRole] = useState<Role>("owner");
  const [pin, setPin] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<Role | "form" | null>(null);
  const [next, setNext] = useState("/floor");

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const n = q.get("next");
    const r = q.get("role") as Role | null;
    const id = window.setTimeout(() => {
      if (n && n.startsWith("/") && n !== "/signin") setNext(n);
      if (r && r in ROLE_LABEL) setRole(r);
    }, 0);
    if (!loaded) void refresh();
    return () => window.clearTimeout(id);
  }, [loaded, refresh]);

  const quick = async (r: Role) => {
    setBusy(r);
    setErr(null);
    const m = await signIn(r, DEMO_PIN[r], `${ROLE_LABEL[r].en} (demo)`);
    setBusy(null);
    if (m) setErr(m);
    else router.push(next);
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy("form");
    setErr(null);
    const m = await signIn(role, pin);
    setBusy(null);
    if (m) setErr(m);
    else router.push(next);
  };

  return (
    <div className="mx-auto w-full max-w-[1200px] px-5 py-8 md:py-12">
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-brass">Personas and access</p>
      <h1 className="mt-2 font-headline text-[clamp(2rem,4vw,3.2rem)] font-semibold leading-[1.02] tracking-[-0.03em] text-fg">Pick who you want to be. One click.</h1>
      <p className="mt-3 max-w-[70ch] text-[15px] leading-relaxed text-fg-dim">
        Karkhana has three personas. Each sees every screen, but only some may act: the server checks the role on every action, not just the screen. <b className="text-fg">To see the whole product, use the Owner.</b> The PINs are shown below; the buttons fill them in for you.
      </p>

      {session && (
        <div className="mt-5 flex flex-wrap items-center gap-3 rounded-[12px] border border-[#2f8a57]/40 bg-[#2f8a57]/10 px-4 py-3 text-[14px] text-fg">
          <Check size={18} className="text-[#7ddca3]" />
          <span>
            Signed in as <b>{ROLE_LABEL[session.role].en}</b> ({session.name}).
          </span>
          <button type="button" onClick={() => router.push(next)} className="inline-flex items-center gap-1 text-brass hover:underline">Continue <ArrowRight size={14} /></button>
          <button type="button" onClick={() => void signOut()} className="ml-auto inline-flex items-center gap-1 text-fg-dim hover:text-fg"><SignOut size={15} /> Sign out</button>
        </div>
      )}
      {err && <p className="mt-4 text-[14px] text-[#ff8a6b]">{err}</p>}

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-[1.25fr_1fr_1fr]">
        {PERSONAS.map((p) => {
          const Icon = ICON[p.role];
          const active = session?.role === p.role;
          return (
            <div key={p.role} className={clsx("relative flex flex-col rounded-[18px] border p-5", p.main ? "border-brass/70 bg-[linear-gradient(160deg,rgba(185,155,112,0.16),rgba(185,155,112,0.03))]" : "border-white/10 bg-white/[0.03]")}>
              {p.main && <span className="absolute -top-3 left-5 inline-flex items-center gap-1 rounded-full bg-brass px-2.5 py-0.5 font-mono text-[10.5px] font-bold uppercase tracking-[0.08em] text-ink"><Star size={11} weight="fill" /> Main persona · full access</span>}
              <div className="flex items-center gap-2.5">
                <Icon size={26} className={p.main ? "text-brass" : "text-fg-dim"} />
                <div className="font-headline text-[22px] font-semibold text-fg">{p.title} <span className="text-[16px] font-normal text-fg-faint" lang="hi">{p.hi}</span></div>
              </div>
              <p className="mt-2 text-[13.5px] leading-snug text-fg-dim">{p.who}</p>
              <p className="mt-2 text-[13.5px] font-semibold leading-snug text-fg">{p.uses}</p>
              {demo ? (
                <div className="mt-4 rounded-[12px] border border-white/10 bg-black/30 px-3 py-2.5">
                  <div className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-fg-faint">Sign-in details</div>
                  <div className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[13.5px]">
                    <span className="text-fg-dim">Role</span><span className="font-semibold text-fg">{p.title}</span>
                    <span className="text-fg-dim">PIN</span><span className="font-mono text-[18px] font-bold tracking-[0.25em] text-brass">{DEMO_PIN[p.role]}</span>
                  </div>
                </div>
              ) : (
                <p className="mt-4 text-[12.5px] text-fg-faint">This plant uses its own PINs; ask the owner.</p>
              )}
              <div className="mt-auto pt-4">
                {demo ? (
                  <button type="button" onClick={() => void quick(p.role)} disabled={busy !== null} className={clsx("inline-flex h-11 w-full items-center justify-center gap-2 rounded-full text-[15px] font-semibold disabled:opacity-60", p.main ? "bg-paper text-ink" : "border border-white/15 text-fg hover:bg-white/[0.06]")}>
                    {busy === p.role ? "Signing in…" : active ? `Signed in as ${p.title}` : `Sign in as ${p.title}`} {!active && <ArrowRight size={15} weight="bold" />}
                  </button>
                ) : (
                  <button type="button" onClick={() => setRole(p.role)} className="inline-flex h-11 w-full items-center justify-center rounded-full border border-white/15 text-[15px] text-fg hover:bg-white/[0.06]">Use the form below</button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-8 overflow-x-auto rounded-[18px] border border-white/10 bg-white/[0.02]">
        <table className="w-full min-w-[640px] text-[13.5px]">
          <thead>
            <tr className="border-b border-white/10 text-left">
              <th className="px-4 py-3 font-mono text-[10.5px] font-semibold uppercase tracking-[0.12em] text-brass">What each persona can do</th>
              {PERSONAS.map((p) => <th key={p.role} className={clsx("w-[120px] px-3 py-3 text-center text-[13px] font-semibold", p.main ? "text-brass" : "text-fg")}>{p.title}</th>)}
            </tr>
          </thead>
          <tbody>
            {CAPABILITIES.map((c) => (
              <tr key={c.what} className="border-b border-white/[0.06] last:border-0">
                <td className="px-4 py-2.5 text-fg">{c.what}</td>
                {PERSONAS.map((p) => (
                  <td key={p.role} className="px-3 py-2.5 text-center">{c[p.role] ? <Check size={17} weight="bold" className="inline text-[#7ddca3]" aria-label="yes" /> : <X size={16} className="inline text-fg-faint" aria-label="no" />}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <form onSubmit={submit} className="mt-8 grid grid-cols-1 items-end gap-3 rounded-[18px] border border-white/10 bg-[#101415] p-5 md:grid-cols-[auto_200px_auto]">
        <div>
          <div className="text-[13px] text-fg-dim">Or type it in</div>
          <div className="mt-1.5 flex gap-1.5">
            {PERSONAS.map((p) => (
              <button key={p.role} type="button" onClick={() => setRole(p.role)} aria-pressed={role === p.role} className={clsx("h-10 rounded-full border px-4 text-[13.5px]", role === p.role ? "border-brass bg-brass/15 text-fg" : "border-white/10 text-fg-dim hover:bg-white/[0.05]")}>{p.title}</button>
            ))}
          </div>
        </div>
        <label className="block">
          <span className="text-[13px] text-fg-dim">PIN{demo ? ` (${ROLE_LABEL[role].en}: ${DEMO_PIN[role]})` : ""}</span>
          <input value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} inputMode="numeric" maxLength={12} placeholder={demo ? DEMO_PIN[role] : "PIN"} className="mt-1.5 h-10 w-full rounded-[10px] border border-white/10 bg-black/30 px-3 font-mono text-[17px] tracking-[0.3em] text-fg outline-none placeholder:text-fg-faint focus:border-brass" />
        </label>
        <button type="submit" disabled={busy !== null || !pin} className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-paper px-5 text-[14px] font-semibold text-ink disabled:opacity-50">
          Sign in <ArrowRight size={14} weight="bold" />
        </button>
      </form>
    </div>
  );
}
