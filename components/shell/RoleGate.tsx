"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LockSimple, UserCircle } from "@phosphor-icons/react";
import { ROLE_LABEL, useSession } from "@/lib/session";

/** Loads the role session once per page load. */
export function SessionBoot() {
  const refresh = useSession((s) => s.refresh);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  return null;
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
