"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, ArrowCounterClockwise, Play } from "@phosphor-icons/react";
import { decide, DEFAULT_DECISION, inr } from "@/lib/engine/decision";
import { simulateLine, DEFAULT_LINE } from "@/lib/engine/flow";
import { simulateShift } from "@/lib/engine/shift";
import { energyModel } from "@/lib/energy";
import { ProvenanceMark } from "@/components/world/Marks";
import { ByopPanel } from "./ByopPanel";

const DAYS = 30;
const EF = 0.72; // kg CO2 per kWh, demo value (see /carbon)
const DEMAND_RATE = 350; // ₹ per kVA per month, demo value (see /energy)

type Ev = { day: number; text: string; tone: "bad" | "good" | "neutral" };

/** One month at Demo Plant 01, with and without Karkhana. Every figure comes from the engines. */
export function StoryWorkspace() {
  const reduce = useReducedMotion();
  const n = useMemo(() => {
    const d = decide(DEFAULT_DECISION);
    const base = simulateLine({ stations: DEFAULT_LINE, hours: 96, seed: 3 });
    const hit = simulateLine({ stations: DEFAULT_LINE, hours: 96, seed: 3, outage: { stationId: "mill", atH: 10, forH: DEFAULT_DECISION.unplannedDowntimeH } });
    const deg = simulateShift("degraded", 0);
    const fix = simulateShift("normal", 6);
    const oeeBad = deg.machines.find((m) => m.id === "cnc-04")!.oee.oee;
    const oeeGood = fix.machines.find((m) => m.id === "cnc-04")!.oee.oee;
    const e = energyModel({ tariff: 8, solarKWhDay: 0, days: 300 });
    const leak = e.opportunities.find((o) => o.id === "leak")!;
    const idle = e.opportunities.find((o) => o.id === "idle")!;
    const energyMonth = (leak.rupeesYear + idle.rupeesYear) / 12;
    const kWhMonth = (leak.kWhDay + idle.kWhDay) * 25;
    const demandMonth = (deg.peakKVA - fix.peakKVA) * DEMAND_RATE;
    return {
      breakdown: d.breakdown.total,
      planned: d.planned.total,
      downH: DEFAULT_DECISION.unplannedDowntimeH,
      lostParts: base.out - hit.out,
      oeeBad,
      oeeGood,
      peakBad: deg.peakKVA,
      peakGood: fix.peakKVA,
      demandMonth,
      energyMonth,
      kWhMonth,
      co2Month: (kWhMonth * EF) / 1000,
      savedMonth: d.breakdown.total - d.planned.total + demandMonth + energyMonth,
    };
  }, []);

  const [p, setP] = useState(reduce ? 1 : 0);
  const [run, setRun] = useState(!reduce);
  useEffect(() => {
    if (!run) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.max(0, now - last) / 1000;
      last = now;
      setP((v) => {
        const nv = Math.min(1, v + dt / 14);
        if (nv >= 1) setRun(false);
        return nv;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [run]);

  const day = p * DAYS;
  const without: Ev[] = [
    { day: 3, text: "Compressor runs loaded through the night: leaks nobody can hear", tone: "bad" },
    { day: 9, text: "The front bearing starts to spall. Nobody notices.", tone: "neutral" },
    { day: 14, text: "Everything restarts together after lunch: a new demand peak", tone: "bad" },
    { day: 18, text: `Tuesday 11:40. CNC-04 seizes. ${n.downH} hours down, express part, missed delivery.`, tone: "bad" },
    { day: 25, text: "The bill arrives. Nobody knows why it went up.", tone: "bad" },
  ];
  const withK: Ev[] = [
    { day: 3, text: "Energy agent flags off-hour compressor load; leak walk on Sunday", tone: "good" },
    { day: 9, text: "Envelope analysis catches impacts at BPFO. Tag hung on CNC-04.", tone: "good" },
    { day: 11, text: "Owner tears the stub on the phone: bearing pair ordered", tone: "good" },
    { day: 14, text: "Restarts staggered by 6 minutes: peak stays under contract", tone: "good" },
    { day: 15, text: "Sunday repair, 6 hours, no production lost", tone: "good" },
  ];
  // the without-lane bill grows with the incident; the with-lane savings accrue steadily
  const lossSoFar = (day >= 18 ? n.breakdown : 0) + (n.demandMonth + n.energyMonth) * (day / DAYS);
  const spentWith = (day >= 15 ? n.planned : 0);

  return (
    <div className="mx-auto w-full max-w-[1500px] px-4 py-6 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-fg-faint">Before and after · one month at Demo Plant 01</p>
          <h1 className="mt-1 max-w-[22ch] font-headline text-[clamp(2.2rem,4.6vw,4.4rem)] font-semibold leading-[0.98] tracking-[-0.035em] text-fg">
            Same shop. Same machines. <span className="text-[#6fd39a]">{inr(n.savedMonth)}</span> a month back.
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setP(0);
              setRun(true);
            }}
            className="inline-flex h-10 items-center gap-2 rounded-full border border-white/15 px-4 text-[13.5px] text-fg hover:bg-white/[0.06]"
          >
            {p >= 1 ? <ArrowCounterClockwise size={14} /> : <Play size={14} weight="fill" />} {p >= 1 ? "Replay the month" : "Play"}
          </button>
          <ProvenanceMark kind="calculated" />
        </div>
      </header>

      {/* month timeline */}
      <div className="mt-8">
        <div className="relative h-2 rounded-full bg-white/[0.06]">
          <div className="absolute inset-y-0 left-0 rounded-full bg-paper" style={{ width: `${p * 100}%` }} />
        </div>
        <div className="mt-1.5 flex justify-between font-mono text-[10.5px] text-fg-faint">
          <span>Day 1</span>
          <span>Day {Math.max(1, Math.ceil(day))}</span>
          <span>Day 30</span>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Lane title="Without Karkhana" tone="bad" events={without} day={day} total={lossSoFar} totalLabel="Lost so far" />
        <Lane title="With Karkhana" tone="good" events={withK} day={day} total={spentWith} totalLabel="Spent on the planned repair" />
      </div>

      {/* before / after tiles */}
      <section className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6" aria-label="Before and after">
        <Tile label="Unplanned downtime" before={`${n.downH} h`} after="0 h" />
        <Tile label="Parts lost on the line" before={n.lostParts.toLocaleString("en-IN")} after="0" />
        <Tile label="CNC-04 OEE" before={`${Math.round(n.oeeBad * 100)}%`} after={`${Math.round(n.oeeGood * 100)}%`} />
        <Tile label="Billed peak demand" before={`${n.peakBad.toFixed(0)} kVA`} after={`${n.peakGood.toFixed(0)} kVA`} />
        <Tile label="Wasted energy" before={`${Math.round(n.kWhMonth).toLocaleString("en-IN")} kWh`} after="fixed" />
        <Tile label="CO₂ avoided" before="0 t" after={`${n.co2Month.toFixed(1)} t`} />
      </section>

      <ByopPanel peakBad={n.peakBad} peakGood={n.peakGood} />

      <section className="mt-8 grid grid-cols-1 gap-5 rounded-[18px] border border-white/[0.07] bg-[#101415] p-6 md:grid-cols-[1fr_auto] md:items-center">
        <div>
          <h2 className="font-headline text-[22px] font-semibold tracking-[-0.02em] text-fg">Where the {inr(n.savedMonth)} comes from</h2>
          <ul className="mt-3 grid grid-cols-1 gap-1.5 text-[13.5px] text-fg-dim md:grid-cols-3">
            <li>
              <span className="font-mono text-fg">{inr(n.breakdown - n.planned)}</span> planned repair instead of a breakdown
            </li>
            <li>
              <span className="font-mono text-fg">{inr(n.demandMonth)}</span> lower demand charge
            </li>
            <li>
              <span className="font-mono text-fg">{inr(n.energyMonth)}</span> leaks and idle running fixed
            </li>
          </ul>
          <p className="mt-3 text-[12px] leading-snug text-fg-faint">Demo plant, simulated. Costs from the repair decision model, the line model, the shift simulation and the energy model, each with editable assumptions on its own page. One bearing incident is assumed in the month.</p>
        </div>
        <Link href="/floor" className="group inline-flex h-12 items-center gap-2 rounded-full bg-paper pl-6 pr-2 text-[15px] font-semibold text-ink">
          Explore it yourself
          <span className="grid h-8 w-8 place-items-center rounded-full bg-ink text-paper transition-transform group-hover:translate-x-0.5">
            <ArrowRight size={15} weight="bold" />
          </span>
        </Link>
      </section>
    </div>
  );
}

function Lane({ title, tone, events, day, total, totalLabel }: { title: string; tone: "bad" | "good"; events: Ev[]; day: number; total: number; totalLabel: string }) {
  const accent = tone === "bad" ? "#ff8a6b" : "#6fd39a";
  return (
    <section className={clsx("rounded-[18px] border p-5", tone === "bad" ? "border-[#ff8a6b]/20 bg-[#160f0d]" : "border-[#6fd39a]/20 bg-[#0d1511]")} aria-label={title}>
      <div className="flex items-baseline justify-between">
        <h2 className="font-headline text-[22px] font-semibold tracking-[-0.02em]" style={{ color: accent }}>
          {title}
        </h2>
        <div className="text-right">
          <div className="font-mono text-[10.5px] uppercase text-fg-faint">{totalLabel}</div>
          <div className="font-headline text-[30px] font-semibold tabular-nums tracking-[-0.02em] text-fg">{inr(total)}</div>
        </div>
      </div>
      <ol className="mt-4 flex min-h-[260px] flex-col gap-2">
        {events.map((e) =>
          day >= e.day ? (
            <motion.li key={e.text} initial={{ opacity: 0, x: tone === "bad" ? -12 : 12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.45, ease: [0.2, 0, 0, 1] }} className="flex gap-3 rounded-[12px] bg-white/[0.03] px-3 py-2.5">
              <span className="w-14 shrink-0 font-mono text-[11px] text-fg-faint">Day {e.day}</span>
              <span className={clsx("text-[14px] leading-snug", e.tone === "bad" ? "text-[#ffb3a2]" : e.tone === "good" ? "text-[#b9f0cd]" : "text-fg-dim")}>{e.text}</span>
            </motion.li>
          ) : null,
        )}
      </ol>
    </section>
  );
}

function Tile({ label, before, after }: { label: string; before: string; after: string }) {
  return (
    <div className="rounded-[16px] border border-white/[0.07] bg-[#121617] p-4">
      <div className="font-mono text-[10.5px] uppercase text-fg-faint">{label}</div>
      <div className="mt-2 flex items-baseline gap-2">
        <span className="font-mono text-[14px] text-[#ff8a6b] line-through decoration-1">{before}</span>
        <ArrowRight size={12} className="text-fg-faint" />
        <span className="font-headline text-[24px] font-semibold tabular-nums text-[#6fd39a]">{after}</span>
      </div>
    </div>
  );
}
