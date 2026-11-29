"use client";

import { useEffect } from "react";
import Link from "next/link";
import clsx from "clsx";
import { usePathname } from "next/navigation";
import { LockSimple, UserCircle, Bell } from "@phosphor-icons/react";
import { startLive, useLive } from "@/lib/live";
import { ROLE_LABEL, ensureDemoOwner, useSession, type Role } from "@/lib/session";
import { DEMO_PIN, PERSONAS } from "@/lib/personas";

/** Loads the role session once per page load. */
export function SessionBoot() {
  const refresh = useSession((s) => s.refresh);
  useEffect(() => {
    void (async () => {
      await refresh();
      // Hosted demo: visitors land signed in as the Owner (full access) unless they signed out on purpose.
      const { demo, session } = useSession.getState();
      let optedOut = false;
      try { optedOut = localStorage.getItem("kk-signed-out") === "1"; } catch {}
      if (demo && !session && !optedOut) await ensureDemoOwner();
    })();
  }, [refresh]);
  // live tags, alerts and device health from the server (Server-Sent Events)
  useEffect(() => startLive(), []);
  return null;
}

/** Bell with the number of open alerts. */
export function AlertBell() {
  const open = useLive((s) => s.alerts.filter((a) => !a.ackAt).length);
  return (
    <Link href="/alerts" className="relative inline-flex h-9 w-9 items-center justify-center rounded-full text-fg-dim hover:bg-white/[0.06] hover:text-fg" aria-label={`Alerts: ${open} open`}>
      <Bell size={17} />
      {open > 0 && <span className="absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-[#e0573b] px-1 font-mono text-[9.5px] font-bold text-white">{open > 99 ? "99+" : open}</span>}
    </Link>
  );
}

/** Notice shown where an approval control sits but the signed-in role is not the owner. */
export function OwnerGate({ lang = "en", className = "" }: { lang?: "en" | "hi"; className?: string }) {
  const path = usePathname();
  const { session, loaded } = useSession();
  if (!loaded || session?.role === "owner") return null;
  const hi = lang === "hi";
  return (
    <Link
      href={`/signin?next=${encodeURIComponent(path)}&role=owner`}
      className={`flex items-center gap-2.5 rounded-[10px] border border-[var(--inspect)]/40 bg-[var(--inspect)]/10 px-3 py-2.5 text-[13.5px] leading-snug text-fg hover:bg-[var(--inspect)]/15 ${className}`}
    >
      <LockSimple size={18} className="shrink-0 text-inspect" />
      <span>
        {session ? (hi ? `आप ${ROLE_LABEL[session.role].hi} के रूप में हैं। ` : `Signed in as ${ROLE_LABEL[session.role].en}. `) : ""}
        {hi ? "मंज़ूरी केवल मालिक दे सकते हैं: मालिक के रूप में साइन इन करें" : "Only the owner can approve, defer or reject. Sign in as the owner"}
      </span>
    </Link>
  );
}

/** Compact role chip for the top bar. */
export function RoleChip() {
  const path = usePathname();
  const { session } = useSession();
  return (
    <Link
      href={`/signin?next=${encodeURIComponent(path)}`}
      className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] text-fg-dim hover:bg-white/[0.06] hover:text-fg"
      aria-label={session ? `Signed in as ${ROLE_LABEL[session.role].en}` : "Sign in"}
    >
      <UserCircle size={17} weight={session ? "fill" : "regular"} className={session ? "text-brass" : ""} />
      <span className="hidden md:inline">{session ? ROLE_LABEL[session.role].en : "Sign in"}</span>
    </Link>
  );
}

/** Under the top rail on every page of the hosted demo: who you are, and one-click persona switching with the PINs visible. */
export function DemoBar() {
  const path = usePathname();
  const { session, demo, loaded, signIn } = useSession();
  if (!loaded || !demo || path === "/" || path === "/signin" || path.startsWith("/andon")) return null;
  const go = async (r: Role) => {
    await signIn(r, DEMO_PIN[r], `${ROLE_LABEL[r].en} (demo)`);
  };
  const me = PERSONAS.find((p) => p.role === session?.role);
  return (
    <div className="border-b border-white/[0.06] bg-[#b99b70]/[0.07]">
      <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-1.5 text-[12.5px] md:px-8">
        <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-brass">Demo plant</span>
        <span className="text-fg-dim">
          {me ? <>You are the <b className="text-fg">{me.title}</b>{me.main ? " · full access to every feature" : ` · ${me.uses}`}</> : <>Not signed in. Pick a persona:</>}
        </span>
        <span className="ml-auto flex flex-wrap items-center gap-1.5">
          <span className="text-fg-faint">Switch persona:</span>
          {PERSONAS.map((p) => (
            <button key={p.role} type="button" onClick={() => void go(p.role)} disabled={session?.role === p.role} className={clsx("inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 transition-colors", session?.role === p.role ? "border-brass bg-brass/20 text-fg" : "border-white/12 text-fg-dim hover:bg-white/[0.06] hover:text-fg")} title={`Sign in as ${p.title} with PIN ${DEMO_PIN[p.role]}`}>
              <span className="font-semibold">{p.title}</span>
              <span className="font-mono text-[11px] text-fg-faint">PIN {DEMO_PIN[p.role]}</span>
            </button>
          ))}
          <Link href="/signin" className="ml-1 text-brass hover:underline">What each can do</Link>
        </span>
      </div>
    </div>
  );
}
