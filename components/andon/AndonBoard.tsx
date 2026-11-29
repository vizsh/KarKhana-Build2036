"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { X } from "@phosphor-icons/react";
import { plant } from "@/lib/plant";
import { useAnalysis, useMachineTag } from "@/lib/useAnalysis";
import { useKarkhana } from "@/lib/store";
import { simulateShift, START_H, END_H } from "@/lib/engine/shift";
import { useFeed } from "@/lib/agents/feed";
import { liveOverride, useLive } from "@/lib/live";
import { startDemo, useDemo } from "@/lib/demo/script";

const TONE: Record<string, { bg: string; fg: string; word: string }> = {
  ok: { bg: "#123b26", fg: "#6fe39f", word: "RUNNING" },
  inspect: { bg: "#3d2f0c", fg: "#ffcc4d", word: "INSPECT" },
  attention: { bg: "#47200f", fg: "#ff9a5c", word: "ATTENTION" },
  stop: { bg: "#4a1410", fg: "#ff6b55", word: "STOPPED" },
  scheduled: { bg: "#10284a", fg: "#8fbaff", word: "REPAIR PLANNED" },
  idle: { bg: "#1d2224", fg: "#9aa3a6", word: "IDLE" },
};

/* The wall clock drives the board; read only in effects and intervals. */
const clock = () => new Date();

/** Big-screen andon board for a shop-floor TV. Readable from across the shed. */
export function AndonBoard() {
  const reduce = useReducedMotion();
  const { analysis } = useAnalysis();
  const hero = useMachineTag("cnc-04", analysis.tag);
  const wear = useKarkhana((s) => s.sim.bearingWear);
  const shift = useMemo(() => simulateShift(wear > 0.3 ? "degraded" : "normal", 0), [wear]);
  const msgs = useFeed((s) => s.msgs);
  const [now, setNow] = useState<Date | null>(null);
  const [focus, setFocus] = useState(0);

  useEffect(() => {
    const tick = () => setNow(clock());
    const id0 = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(id0);
      window.clearInterval(id);
    };
  }, []);
  // ?kiosk=1: an expo screen that alternates this board with the film
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("kiosk") !== "1" || useDemo.getState().running) return;
    const lang = new URLSearchParams(window.location.search).get("lang") === "hi" ? "hi" : "en";
    const id = window.setTimeout(() => startDemo({ loop: true, lang }), 30000);
    return () => window.clearTimeout(id);
  }, []);
  useEffect(() => {
    const id = window.setInterval(() => setFocus((f) => (f + 1) % plant.machines.length), 8000);
    return () => window.clearInterval(id);
  }, []);

  const liveTags = useLive((st) => st.tags);
  const liveDevices = useLive((st) => st.devices);
  const tiles = plant.machines.map((m) => {
    const lo = liveOverride(m.id, liveTags, liveDevices);
    const state = lo ? lo.tag : m.id === "cnc-04" ? hero.tag : m.id === "lathe-05" ? "idle" : m.state;
    const run = shift.machines.find((x) => x.id === m.id);
    return { id: m.id, name: m.name, state, oee: run?.oee.oee, good: run ? run.parts - run.rejects : undefined };
  });
  const top = analysis.hypotheses[0];
  const incident = top.strength >= 0.4 && hero.tag !== "ok";
  const hour = now ? now.getHours() + now.getMinutes() / 60 : START_H;
  const shiftPct = Math.max(0, Math.min(1, (hour - START_H) / (END_H - START_H)));
  const plantOee = shift.machines.reduce((s, x) => s + x.oee.oee, 0) / shift.machines.length;
  const ticker = msgs.slice(0, 8);

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-[#07090a] p-6 text-fg md:p-10">
      <header className="flex items-start justify-between gap-6">
        <div>
          <div className="font-display text-[clamp(1.6rem,2.6vw,2.6rem)] font-bold uppercase tracking-[0.18em]">Demo Plant 01</div>
          <div className="mt-1 font-mono text-[clamp(0.8rem,1.1vw,1.1rem)] uppercase tracking-[0.1em] text-fg-faint">Shift B · Plant OEE today {Math.round(plantOee * 100)}%</div>
        </div>
        <div className="flex items-start gap-6">
          <div className="text-right">
            <div className="font-headline text-[clamp(2.4rem,5vw,5rem)] font-semibold leading-none tabular-nums tracking-[-0.03em]">{now ? now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "--:--"}</div>
            <div className="mt-2 h-1.5 w-[clamp(10rem,18vw,18rem)] overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-paper" style={{ width: `${shiftPct * 100}%` }} />
            </div>
          </div>
          <Link href="/floor" className="grid h-11 w-11 place-items-center rounded-full border border-white/15 text-fg-dim hover:text-fg" aria-label="Leave the andon screen">
            <X size={20} />
          </Link>
        </div>
      </header>

      <div className="mt-8 grid flex-1 grid-cols-2 gap-4 md:grid-cols-3">
        {tiles.map((t, i) => {
          const tone = TONE[t.state] ?? TONE.ok;
          const alarm = t.state === "attention" || t.state === "stop";
          return (
            <motion.div
              key={t.id}
              className={clsx("relative flex flex-col justify-between overflow-hidden rounded-[22px] p-[clamp(1rem,2vw,2rem)]", i === focus && "ring-2 ring-white/30")}
              style={{ background: tone.bg }}
              animate={alarm && !reduce ? { boxShadow: ["0 0 0 0 rgba(255,120,80,0)", "0 0 0 6px rgba(255,120,80,0.35)", "0 0 0 0 rgba(255,120,80,0)"] } : {}}
              transition={alarm ? { duration: 1.8, repeat: Infinity } : {}}
            >
              <div className="flex items-start justify-between">
                <div className="font-headline text-[clamp(1.8rem,3.6vw,3.6rem)] font-semibold leading-none tracking-[-0.03em]">{t.name}</div>
                {t.oee !== undefined && (
                  <div className="text-right">
                    <div className="font-mono text-[clamp(0.7rem,0.9vw,0.95rem)] uppercase text-white/50">OEE</div>
                    <div className="font-headline text-[clamp(1.6rem,3vw,3rem)] font-semibold leading-none tabular-nums">{Math.round(t.oee * 100)}%</div>
                  </div>
                )}
              </div>
              <div>
                <div className="font-display text-[clamp(2rem,4.6vw,4.8rem)] font-bold uppercase leading-none tracking-[0.04em]" style={{ color: tone.fg }}>
                  {tone.word}
                </div>
                {t.good !== undefined && <div className="mt-2 font-mono text-[clamp(0.8rem,1.1vw,1.15rem)] text-white/60">{t.good} good parts today</div>}
              </div>
            </motion.div>
          );
        })}
      </div>

      <AnimatePresence>
        {incident && (
          <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mt-4 grid grid-cols-1 gap-4 rounded-[22px] border border-[#ff9a5c]/30 bg-[#1a0f0a] p-[clamp(1rem,2vw,1.75rem)] md:grid-cols-[auto_1fr]" aria-label="Current incident">
            <div className="font-display text-[clamp(1.4rem,2.4vw,2.4rem)] font-bold uppercase tracking-[0.06em] text-[#ff9a5c]">CNC-04</div>
            <div>
              <div className="font-headline text-[clamp(1.2rem,2vw,2rem)] font-semibold leading-tight">{top.fault}</div>
              <div className="mt-1 text-[clamp(0.95rem,1.3vw,1.35rem)] leading-snug text-white/70">{top.nextCheck}</div>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      <div className="mt-4 overflow-hidden rounded-full border border-white/10 bg-white/[0.03] py-3" aria-label="Agent messages">
        <div className="marquee-track flex w-max flex-nowrap" style={{ animationDuration: "70s" }}>
          {[...ticker, ...ticker].map((m, i) => (
            <span key={`${m.id}-${i}`} className="mx-8 whitespace-nowrap text-[clamp(0.9rem,1.2vw,1.25rem)] text-white/75">
              <span className="font-mono text-white/45">{m.agent} · {m.machine}</span> &nbsp;{m.text}
            </span>
          ))}
          {ticker.length === 0 && <span className="mx-8 text-white/50">Agents are starting.</span>}
        </div>
      </div>
    </div>
  );
}
