"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { X, ArrowUpRight } from "@phosphor-icons/react";
import { useAnalysis, useDecision } from "@/lib/useAnalysis";
import { useKarkhana } from "@/lib/store";
import { nextReport, useFeed, type AgentLevel } from "@/lib/agents/feed";
import { ProvenanceMark } from "@/components/world/Marks";
import { Briefing } from "./Briefing";

const TONE: Record<AgentLevel, string> = { info: "#7fd6c4", watch: "#ffb21e", act: "#ff6b55" };
const ago = (t: number, now: number) => {
  const s = Math.max(0, Math.round((now - t) / 1000));
  return s < 5 ? "now" : s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m` : `${Math.floor(s / 3600)}h`;
};
const initials = (a: string) =>
  a
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

/** Runs the agents in the background and renders the drawer. Mounted once in the layout. */
export function AgentFeed() {
  const path = usePathname();
  const reduce = useReducedMotion();
  const { analysis } = useAnalysis();
  const decision = useDecision();
  const timeline = useKarkhana((s) => s.timeline);
  const { open, msgs, setOpen, push } = useFeed();
  const [tab, setTab] = useState<"agents" | "act" | "timeline">("agents");
  const [now, setNow] = useState(0);
  const latest = useRef({ analysis, decision });
  useEffect(() => {
    latest.current = { analysis, decision };
  }, [analysis, decision]);

  // agents take turns every few seconds; the first reports arrive quickly
  useEffect(() => {
    let turn = 0;
    let timer = 0;
    const run = () => {
      const t = Date.now();
      push(nextReport(turn++, t, latest.current.analysis, latest.current.decision));
      setNow(t);
      timer = window.setTimeout(run, turn < 4 ? 900 : 5200);
    };
    timer = window.setTimeout(run, 600);
    return () => window.clearTimeout(timer);
  }, [push]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  const list = useMemo(() => {
    if (tab === "act") return msgs.filter((m) => m.level !== "info");
    return msgs;
  }, [msgs, tab]);
  const events = useMemo(() => [...timeline].sort((a, b) => b.at - a.at).slice(0, 40), [timeline]);

  if (path === "/") return null;

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          key="feed"
          initial={reduce ? false : { x: 420, opacity: 0.6 }}
          animate={{ x: 0, opacity: 1 }}
          exit={reduce ? { opacity: 0 } : { x: 420, opacity: 0 }}
          transition={{ type: "spring", stiffness: 260, damping: 30 }}
          className="surface-pop fixed bottom-3 right-3 top-[60px] z-[70] flex w-[min(400px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-[16px]"
          aria-label="Agent activity"
        >
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#43c47a]">
                  <span className="absolute inset-0 animate-ping rounded-full bg-[#43c47a] opacity-60" />
                </span>
                <h2 className="font-headline text-[17px] font-semibold tracking-[-0.01em] text-fg">Agent activity</h2>
              </div>
              <p className="mt-0.5 text-[11.5px] text-fg-faint">Scripted agents reading live engine and twin values. No language model.</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} className="grid h-8 w-8 place-items-center rounded-full text-fg-dim hover:bg-white/[0.07] hover:text-fg" aria-label="Close agent activity">
              <X size={15} />
            </button>
          </div>
          <Briefing />
          <div role="tablist" aria-label="Feed" className="flex gap-1 border-b border-white/10 px-3 py-2">
            {(
              [
                ["agents", "All agents"],
                ["act", "Needs action"],
                ["timeline", "Plant timeline"],
              ] as const
            ).map(([k, l]) => (
              <button key={k} role="tab" aria-selected={tab === k} type="button" onClick={() => setTab(k)} className={clsx("h-7 rounded-full px-3 text-[12px]", tab === k ? "bg-paper text-ink" : "text-fg-dim hover:text-fg")}>
                {l}
              </button>
            ))}
          </div>
          <div className="flex-1 overflow-y-auto px-3 py-2">
            {tab !== "timeline" ? (
              <ul className="flex flex-col gap-1.5">
                <AnimatePresence initial={false}>
                  {list.map((m) => (
                    <motion.li key={m.id} layout initial={reduce ? false : { opacity: 0, y: -10, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.35, ease: [0.2, 0, 0, 1] }}>
                      <Link href={m.href} onClick={() => setOpen(false)} className="group flex gap-3 rounded-[10px] px-2.5 py-2.5 transition-colors hover:bg-white/[0.05]">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border font-mono text-[10.5px]" style={{ borderColor: `${TONE[m.level]}66`, color: TONE[m.level] }}>
                          {initials(m.agent)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-2">
                            <span className="truncate text-[12.5px] font-medium text-fg">
                              {m.agent} <span className="font-mono text-[10.5px] text-fg-faint">· {m.machine}</span>
                            </span>
                            <span className="shrink-0 font-mono text-[10px] text-fg-faint">{ago(m.at, now)}</span>
                          </span>
                          <span className="mt-0.5 block text-[12.5px] leading-snug text-fg-dim">{m.text}</span>
                        </span>
                        <ArrowUpRight size={13} className="mt-1 shrink-0 text-fg-faint opacity-0 transition-opacity group-hover:opacity-100" />
                      </Link>
                    </motion.li>
                  ))}
                </AnimatePresence>
                {list.length === 0 && <li className="px-3 py-8 text-center text-[13px] text-fg-faint">Nothing needs action right now.</li>}
              </ul>
            ) : (
              <ol className="flex flex-col">
                {events.map((e) => (
                  <li key={e.id} className="border-b border-white/[0.06] px-2 py-2.5 last:border-0">
                    <div className="flex items-center justify-between font-mono text-[10px] uppercase text-fg-faint">
                      <span>
                        {e.kind} · {e.machineId}
                      </span>
                      <span>{new Date(e.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                    </div>
                    <p className="mt-0.5 text-[12.5px] leading-snug text-fg-dim">{e.text}</p>
                  </li>
                ))}
              </ol>
            )}
          </div>
          <div className="flex items-center gap-2 border-t border-white/10 px-4 py-2.5">
            <ProvenanceMark kind="simulated" />
            <span className="text-[11px] text-fg-faint">Values from the engine and twin scenarios; the plant clock repeats every 10 minutes.</span>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
