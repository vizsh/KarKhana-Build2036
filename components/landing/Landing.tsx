"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { motion, useMotionValueEvent, useReducedMotion, useScroll, useSpring, useTransform } from "motion/react";
import { ArrowRight, ArrowDown, DeviceMobile, Command } from "@phosphor-icons/react";
import Lenis from "lenis";
import { analyze } from "@/lib/engine/analyze";
import { DEGRADED, simulateAxis, simulateSpindle } from "@/lib/engine/sim";
import { decide, DEFAULT_DECISION, inr } from "@/lib/engine/decision";
import type { InspectMode } from "@/lib/store";
import { ProvenanceMark } from "@/components/world/Marks";
import { Plate } from "@/components/world/Plate";
import { story, CHAPTERS } from "./StoryScene";

const StoryScene = dynamic(() => import("./StoryScene").then((m) => m.StoryScene), { ssr: false, loading: () => null });
const LiveLab = dynamic(() => import("./LiveLab").then((m) => m.LiveLab), { ssr: false, loading: () => <Loading label="Starting the engine" /> });
const SunRoof = dynamic(() => import("./SunRoof").then((m) => m.SunRoof), { ssr: false, loading: () => <Loading label="Placing the sun" /> });

function Loading({ label }: { label: string }) {
  return <p className="py-24 text-center font-mono text-[12px] uppercase tracking-[0.12em] text-fg-faint">{label}</p>;
}

/* Each figure is quoted from the source named under it (research plan sources S8, S12, S18). */
const STATS = [
  { figure: "75%", line: "of Indian manufacturing establishments have fewer than five paid workers. In the US it is 38%.", source: "Swarajya, India's productivity problem lies in its smallest factories" },
  { figure: "48.6%", line: "of India's exports come from MSMEs, which also make 35.4% of its manufacturing output.", source: "PIB MSME factsheet, 2026" },
  { figure: "15%", line: "of Indian MSMEs use AI, against 35 to 40% in manufacturing in China, Germany and the US.", source: "Analytics India Magazine, MSME AI adoption" },
];

const CHAPTER_COPY: { kicker: string; title: string; body: string; mode: InspectMode; highlight: string | null }[] = [
  {
    kicker: "CNC-04 · Demo Plant 01",
    title: "Know which machine will stop. Before it does.",
    body: "Karkhana AI watches the machines a small shop already owns, explains what is going wrong with evidence, prices the repair against the breakdown, and waits for the owner's yes.",
    mode: "exterior",
    highlight: null,
  },
  {
    kicker: "01 · Listen",
    title: "Three clip-on sensors. No PLC, no rewiring.",
    body: "An accelerometer on the spindle housing, a current clamp in the panel and a bearing thermocouple. Under ₹40,000 of hardware per machine at today's Indian listings.",
    mode: "sensors",
    highlight: "cnc-04-vib-1",
  },
  {
    kicker: "02 · See inside",
    title: "The outer race of the front bearing is spalling.",
    body: "Each time a ball rolls over the spall it rings the housing. Envelope analysis pulls that ring out at the outer-race defect frequency, which the bearing's geometry fixes, and points at this exact part.",
    mode: "cutaway",
    highlight: "cnc-04-brg-front",
  },
  {
    kicker: "03 · Feel the heat",
    title: "Friction shows up as heat, days later.",
    body: "Temperatures from the model are mapped onto every component. The spindle nose runs hotter than its baseline on the second shift, which agrees with the vibration evidence.",
    mode: "thermal",
    highlight: null,
  },
  {
    kicker: "04 · Take it apart",
    title: "Every part is addressable.",
    body: "The twin is built from separate components, so evidence, sensors, parts and work orders all point at the same thing: the bearing pair you would actually order.",
    mode: "exploded",
    highlight: "cnc-04-brg-front",
  },
];

const PIPELINE = ["Validate", "Operating state", "Features", "Baseline", "Robust score", "Hypotheses", "Evidence", "Risk", "Decision", "Owner approval"];

const MODULES = [
  { href: "/floor", name: "Factory floor", line: "The whole shop in 3D: six machines, their tags and their state.", real: "Procedural 3D" },
  { href: "/inspect", name: "Inspect CNC-04", line: "Six views of the machine, a ball-screw lab and peak-to-part tracing.", real: "Simulated physics" },
  { href: "/signals", name: "Signal workbench", line: "FFT, envelope and spectrogram on simulated, CWRU or your own data.", real: "Real DSP, real datasets" },
  { href: "/live", name: "Live console", line: "Streaming channels for the plant, and an ingest API for real devices.", real: "Real API" },
  { href: "/diagnosis", name: "Diagnosis", line: "Ranked hypotheses with evidence, alternatives and an agent timeline.", real: "Deterministic engine" },
  { href: "/maintenance", name: "Repair decision", line: "Planned repair against breakdown, with sensitivity and the stub tear.", real: "Explicit formulas" },
  { href: "/owner", name: "Owner phone", line: "The approval on a phone, in English or Hindi, synced through the server.", real: "Real sync" },
  { href: "/flow", name: "Line flow", line: "Where the shop's output is lost: a discrete-event model of the line.", real: "Simulated line" },
  { href: "/energy", name: "Energy", line: "Where each kilowatt-hour goes, and what idle running costs.", real: "Stated assumptions" },
  { href: "/growth", name: "Growth Lab", line: "Rooftop solar on real OpenStreetMap buildings, with PVGIS yield.", real: "Live public data" },
  { href: "/onboard", name: "Add a machine", line: "Photograph the nameplate; OCR reads it in the browser.", real: "Real OCR" },
  { href: "/vision", name: "Visual inspection", line: "Screen machined parts against a reference image.", real: "Classical vision" },
];

export function Landing() {
  const reduce = !!useReducedMotion();
  // the story always shows the tagged machine, whatever scenario this browser last chose
  const params = DEGRADED;
  const { analysis, axis } = useMemo(() => {
    const vib = simulateSpindle(DEGRADED);
    const ax = simulateAxis(DEGRADED);
    return { analysis: analyze(DEGRADED, vib, ax), axis: ax };
  }, []);
  const storyRef = useRef<HTMLDivElement>(null);
  const [chapter, setChapter] = useState(0);
  const { scrollYProgress } = useScroll({ target: storyRef, offset: ["start start", "end end"] });
  useMotionValueEvent(scrollYProgress, "change", (v) => {
    story.p = v * (CHAPTERS - 1);
    const c = Math.round(story.p);
    if (c !== chapter) setChapter(c);
  });

  // smooth scrolling, off for reduced motion
  useEffect(() => {
    if (reduce) return;
    const lenis = new Lenis({ lerp: 0.11, wheelMultiplier: 0.9 });
    let raf = 0;
    const loop = (t: number) => {
      lenis.raf(t);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      lenis.destroy();
    };
  }, [reduce]);

  const thermal = useMemo(() => {
    const t = analysis.sf.tempC;
    return {
      "cnc-04-brg-front": t,
      "cnc-04-spindle": t - 5,
      "cnc-04-spindle-motor": 36 + 16 * params.load,
      "cnc-04-x-nut": 29 + 26 * (params.backlashUm / 120) + 6 * params.load,
      "cnc-04-x-screw": 27 + 12 * (params.backlashUm / 120),
      "cnc-04-x-motor": 30 + analysis.af.loadMeanPct * 0.35,
      "cnc-04-cabinet": 35,
      "cnc-04-column": 28,
      "cnc-04-table": 27,
      "cnc-04-saddle": 27,
    };
  }, [analysis, params.load, params.backlashUm]);

  const c = CHAPTER_COPY[chapter];
  const top = analysis.hypotheses[0];

  return (
    <div className="relative">
      <LandingHeader />

      {/* ---------- scroll story over a sticky 3D machine ---------- */}
      <section ref={storyRef} aria-label="How Karkhana AI reads a machine" style={{ height: `${CHAPTERS * 100}vh` }} className="relative">
        <div className="sticky top-0 h-[100dvh] overflow-hidden">
          <div className="absolute inset-0">
            <StoryScene mode={c.mode} highlight={c.highlight} thermal={thermal} axis={axis} vibration={params.bearingWear} status={analysis.tag} reduce={reduce} />
          </div>
          {/* left scrim for legibility, a flat tone, not a glow */}
          <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-full bg-[linear-gradient(90deg,rgb(18_21_22/0.92)_0%,rgb(18_21_22/0.7)_34%,transparent_62%)] md:w-[70%]" />

          <div className="relative flex h-full flex-col justify-end px-5 pb-16 md:justify-center md:px-12 md:pb-0">
            <div className="max-w-[34rem]">
              <motion.div key={chapter} initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.2, 0, 0, 1] }}>
                <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-brass">{c.kicker}</p>
                {chapter === 0 ? (
                  <h1 className="mt-3 font-display text-[44px] font-semibold leading-[0.98] text-fg md:text-[72px]">{c.title}</h1>
                ) : (
                  <h2 className="mt-3 font-display text-[34px] font-semibold leading-[1.02] text-fg md:text-[52px]">{c.title}</h2>
                )}
                <p className="mt-4 max-w-[46ch] text-[16px] leading-relaxed text-fg-dim md:text-[17px]">{c.body}</p>
              </motion.div>
              {chapter === 0 && (
                <div className="mt-8 flex flex-wrap items-center gap-4">
                  <Link href="/floor" className="mat-aluminium engraved inline-flex h-12 items-center gap-2 rounded-[2px] px-6 font-display text-[16px] font-semibold uppercase tracking-[0.08em]">
                    Enter the plant <ArrowRight size={18} weight="bold" />
                  </Link>
                  <a href="#lab" className="inline-flex h-12 items-center gap-2 rounded-[2px] border border-[var(--rule)] px-5 font-display text-[15px] font-semibold uppercase tracking-[0.08em] text-fg hover:bg-graphite-3">
                    Run the engine
                  </a>
                </div>
              )}
            </div>
          </div>

          {/* live readout rail */}
          <div className="pointer-events-none absolute bottom-0 right-0 hidden w-[340px] border-l border-t border-[var(--rule)] bg-[#141718]/95 p-4 md:block">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10.5px] uppercase text-fg-faint">CNC-04 · now</span>
              <ProvenanceMark kind="simulated" />
            </div>
            <dl className="mt-3 grid grid-cols-3 gap-3">
              <Mini k="Env. BPFO" v={analysis.sf.bpfoEnv.toFixed(3)} u="g" hot={analysis.z.bpfoEnv > 3} />
              <Mini k="Kurtosis" v={analysis.sf.kurtosis.toFixed(2)} hot={analysis.z.kurtosis > 3} />
              <Mini k="Bearing" v={analysis.sf.tempC.toFixed(1)} u="°C" hot={analysis.z.tempC > 3} />
            </dl>
            <p className="mt-3 text-[12.5px] leading-snug text-fg-dim">{top.strength >= 0.4 ? top.fault : "No fault hypothesis above the evidence threshold."}</p>
          </div>

          {/* chapter index */}
          <ol className="absolute right-5 top-1/2 hidden -translate-y-1/2 flex-col gap-3 lg:flex" aria-label="Chapters">
            {CHAPTER_COPY.map((x, i) => (
              <li key={x.kicker} className="flex items-center justify-end gap-2">
                <span className={clsx("font-mono text-[10px] uppercase transition-opacity", i === chapter ? "text-fg opacity-100" : "text-fg-faint opacity-0")}>{x.mode}</span>
                <span className={clsx("block h-px transition-all", i === chapter ? "w-8 bg-fg" : "w-4 bg-fg-faint")} />
              </li>
            ))}
          </ol>
          {chapter === 0 && (
            <div className="absolute bottom-6 left-1/2 hidden -translate-x-1/2 items-center gap-2 font-mono text-[10.5px] uppercase text-fg-faint md:flex">
              <ArrowDown size={12} /> Scroll
            </div>
          )}
        </div>
      </section>

      {/* ---------- figures ---------- */}
      <section className="border-t border-[var(--rule)] px-5 py-24 md:px-12 md:py-32" aria-labelledby="why">
        <div className="mx-auto max-w-[1280px]">
          <h2 id="why" className="max-w-[22ch] font-display text-[36px] font-semibold leading-[1.02] md:text-[56px]">
            Small factories make India&apos;s goods. <span className="text-fg-dim">Most of them run without data.</span>
          </h2>
          <ol className="mt-14 grid grid-cols-1 gap-10 md:grid-cols-3">
            {STATS.map((s, i) => (
              <Reveal key={s.figure} delay={i * 0.12} as="li" className="border-t border-fg/30 pt-5">
                <div className="font-display text-[64px] font-bold leading-none tabular-nums md:text-[84px]">{s.figure}</div>
                <p className="mt-3 max-w-[34ch] text-[15px] leading-snug text-fg-dim">{s.line}</p>
                <p className="mt-3 font-mono text-[10px] uppercase leading-snug text-fg-faint">{s.source}</p>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      {/* ---------- live engine ---------- */}
      <section id="lab" className="scroll-mt-16 bg-[#151819] px-5 py-24 md:px-12 md:py-32" aria-labelledby="lab-h">
        <div className="mx-auto max-w-[1280px]">
          <SectionHead kicker="Try it" id="lab-h" title="Wear the bearing out yourself." aside="The same simulation, DSP and diagnosis code the product runs, executing in this page." />
          <div className="mt-12">
            <LiveLab />
          </div>
        </div>
      </section>

      {/* ---------- pipeline ---------- */}
      <Pipeline reduce={reduce} />

      {/* ---------- money ---------- */}
      <section className="px-5 py-24 md:px-12 md:py-32" aria-labelledby="money-h">
        <div className="mx-auto max-w-[1280px]">
          <SectionHead kicker="The money" id="money-h" title="Repair on Sunday, or after it breaks on Tuesday?" aside="Drag the breakdown time. Every input is a hypothetical the owner replaces with their own." />
          <MoneyDial />
        </div>
      </section>

      {/* ---------- solar ---------- */}
      <section className="bg-[#151819] px-5 py-24 md:px-12 md:py-32" aria-labelledby="sun-h">
        <div className="mx-auto max-w-[1280px]">
          <SectionHead kicker="Then grow" id="sun-h" title="Put the roof to work." aside="The Growth Lab tiles panels onto real OpenStreetMap roofs and asks PVGIS for the yield. Here, the sun's true path over Indore." />
          <div className="mt-12">
            <SunRoof />
          </div>
          <Link href="/growth" className="mt-8 inline-flex items-center gap-2 font-display text-[15px] font-semibold uppercase tracking-[0.06em] text-signal underline-offset-4 hover:underline">
            Open the Growth Lab <ArrowRight size={15} />
          </Link>
        </div>
      </section>

      {/* ---------- modules ---------- */}
      <section className="px-5 py-24 md:px-12 md:py-32" aria-labelledby="mod-h">
        <div className="mx-auto max-w-[1280px]">
          <SectionHead kicker="Inside the prototype" id="mod-h" title="Twelve working tools." aside="Every one is live. Press Ctrl K anywhere in the plant to jump between them." />
          <ul className="mt-12 border-t border-[var(--rule)]">
            {MODULES.map((m, i) => (
              <li key={m.href}>
                <Link href={m.href} className="group grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-baseline gap-x-4 border-b border-[var(--rule)] py-5 transition-colors hover:bg-graphite-2 md:grid-cols-[3.5rem_16rem_minmax(0,1fr)_10rem_auto] md:px-2">
                  <span className="font-mono text-[11px] text-fg-faint">{String(i + 1).padStart(2, "0")}</span>
                  <span className="font-display text-[22px] font-semibold leading-tight text-fg md:text-[24px]">{m.name}</span>
                  <span className="col-start-2 text-[14.5px] leading-snug text-fg-dim md:col-start-auto">{m.line}</span>
                  <span className="col-start-2 font-mono text-[10.5px] uppercase text-fg-faint md:col-start-auto">{m.real}</span>
                  <ArrowRight size={18} className="col-start-3 row-start-1 text-fg-faint transition-transform group-hover:translate-x-1 group-hover:text-fg md:col-start-auto md:row-start-auto" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ---------- honesty ---------- */}
      <section className="border-t border-[var(--rule)] bg-[#151819] px-5 py-20 md:px-12" aria-labelledby="honest-h">
        <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <div>
            <h2 id="honest-h" className="font-display text-[30px] font-semibold leading-tight md:text-[40px]">
              What is real here, and what is not.
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-fg-dim">This is a prototype. Every value in it carries one of four marks, so nobody mistakes a simulation for a measurement.</p>
          </div>
          <dl className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            {(
              [
                ["observed", "Read from a dataset, a device or a photo: CWRU bearing recordings, OSM buildings, your phone's accelerometer."],
                ["calculated", "Computed from observed or simulated inputs by explicit code: FFTs, envelope spectra, sun position, costs."],
                ["inferred", "A judgement from evidence: hypotheses, the time-to-alarm band. Never presented as certain."],
                ["simulated", "Produced by the CNC-04 physical model or demo catalogues: the plant's signals, suppliers and prices."],
              ] as const
            ).map(([k, v]) => (
              <div key={k}>
                <dt>
                  <ProvenanceMark kind={k} />
                </dt>
                <dd className="mt-2 text-[14px] leading-snug text-fg-dim">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* ---------- close ---------- */}
      <footer className="px-5 py-24 md:px-12">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-10 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="max-w-[24ch] font-display text-[34px] font-semibold leading-[1.04] md:text-[52px]">Repair what&apos;s failing. Then invest in what&apos;s next.</p>
            <p className="mt-4 text-[14px] text-fg-faint">A BUILD 2036 prototype. Demo plant and prices are synthetic.</p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link href="/floor" className="mat-aluminium engraved inline-flex h-12 items-center justify-center gap-2 rounded-[2px] px-6 font-display text-[16px] font-semibold uppercase tracking-[0.08em]">
              Enter the plant <ArrowRight size={18} weight="bold" />
            </Link>
            <Link href="/owner" className="inline-flex h-12 items-center justify-center gap-2 rounded-[2px] border border-[var(--rule)] px-5 font-display text-[15px] font-semibold uppercase tracking-[0.08em] text-fg hover:bg-graphite-3">
              <DeviceMobile size={17} /> Owner phone
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

function LandingHeader() {
  const { scrollY } = useScroll();
  const [solid, setSolid] = useState(false);
  useMotionValueEvent(scrollY, "change", (y) => setSolid(y > 40));
  return (
    <header className={clsx("fixed inset-x-0 top-0 z-50 flex h-14 items-center gap-6 px-5 transition-colors duration-300 md:px-12", solid ? "border-b border-[var(--rule)] bg-[#121516]/95" : "bg-transparent")}>
      <Link href="/" className="font-display text-[21px] font-bold uppercase tracking-[0.14em] text-fg" aria-label="Karkhana AI, home">
        Karkhana
      </Link>
      <nav aria-label="Sections" className="hidden flex-1 items-center gap-6 md:flex">
        {[
          ["#lab", "Engine"],
          ["#money-h", "Decision"],
          ["#sun-h", "Solar"],
          ["#mod-h", "Tools"],
        ].map(([h, l]) => (
          <a key={h} href={h} className="font-display text-[14px] font-semibold uppercase tracking-[0.06em] text-fg-dim hover:text-fg">
            {l}
          </a>
        ))}
      </nav>
      <span className="ml-auto hidden items-center gap-1.5 font-mono text-[10.5px] uppercase text-fg-faint lg:flex">
        <Command size={12} /> K in the plant
      </span>
      <Link href="/floor" className="mat-aluminium engraved inline-flex h-9 items-center gap-2 rounded-[2px] px-4 font-display text-[13.5px] font-semibold uppercase tracking-[0.08em]">
        Enter the plant
      </Link>
    </header>
  );
}

function SectionHead({ kicker, title, aside, id }: { kicker: string; title: string; aside: string; id: string }) {
  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] md:items-end">
      <Reveal>
        <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-brass">{kicker}</p>
        <h2 id={id} className="mt-3 font-display text-[36px] font-semibold leading-[1.02] md:text-[56px]">
          {title}
        </h2>
      </Reveal>
      <Reveal delay={0.1}>
        <p className="max-w-[44ch] text-[15.5px] leading-relaxed text-fg-dim">{aside}</p>
      </Reveal>
    </div>
  );
}

function Reveal({ children, delay = 0, className, as = "div" }: { children: React.ReactNode; delay?: number; className?: string; as?: "div" | "li" }) {
  const reduce = useReducedMotion();
  const M = as === "li" ? motion.li : motion.div;
  return (
    <M className={className} initial={reduce ? false : { opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-12% 0px" }} transition={{ duration: 0.6, delay, ease: [0.2, 0, 0, 1] }}>
      {children}
    </M>
  );
}

function Mini({ k, v, u, hot }: { k: string; v: string; u?: string; hot: boolean }) {
  return (
    <div>
      <dt className="text-[10.5px] text-fg-faint">{k}</dt>
      <dd className={clsx("font-mono text-[14px] tabular-nums", hot ? "text-inspect" : "text-fg")}>
        {v}
        {u && <span className="ml-0.5 text-[9.5px] text-fg-faint">{u}</span>}
      </dd>
    </div>
  );
}

function Pipeline({ reduce }: { reduce: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 80%", "end 40%"] });
  const smooth = useSpring(scrollYProgress, { stiffness: 120, damping: 30 });
  const width = useTransform(reduce ? scrollYProgress : smooth, [0, 1], ["0%", "100%"]);
  const [lit, setLit] = useState(reduce ? PIPELINE.length : 0);
  useMotionValueEvent(scrollYProgress, "change", (v) => !reduce && setLit(Math.round(v * PIPELINE.length)));
  return (
    <section className="px-5 py-24 md:px-12 md:py-32" aria-labelledby="pipe-h">
      <div ref={ref} className="mx-auto max-w-[1280px]">
        <SectionHead kicker="Under the hood" id="pipe-h" title="Ten steps from a signal to a signature." aside="Deterministic and inspectable. Agents narrate the steps; they never invent a number." />
        <div className="relative mt-14">
          <div aria-hidden className="absolute left-0 right-0 top-[7px] h-px bg-[var(--rule)]" />
          <motion.div aria-hidden className="absolute left-0 top-[7px] h-px bg-brass" style={{ width }} />
          <ol className="relative grid grid-cols-2 gap-y-8 sm:grid-cols-5 lg:grid-cols-10">
            {PIPELINE.map((p, i) => (
              <li key={p} className="pr-3">
                <span className={clsx("block h-[15px] w-[15px] rounded-full border-2 transition-colors duration-300", i < lit ? "border-brass bg-brass" : "border-steel bg-graphite")} />
                <span className="mt-3 block font-mono text-[10.5px] text-fg-faint">{String(i + 1).padStart(2, "0")}</span>
                <span className={clsx("block font-display text-[16px] font-semibold uppercase leading-tight tracking-[0.04em] transition-colors", i < lit ? "text-fg" : "text-fg-faint")}>{p}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

function MoneyDial() {
  const [h, setH] = useState(30);
  const r = useMemo(() => decide({ ...DEFAULT_DECISION, unplannedDowntimeH: h }), [h]);
  const max = Math.max(r.breakdown.total, r.planned.total);
  const rows = [
    { k: "Planned repair, Sunday", v: r.planned.total, parts: r.planned, tone: "bg-ok" },
    { k: "Breakdown on a working day", v: r.breakdown.total, parts: r.breakdown, tone: "bg-stop" },
  ];
  return (
    <div className="mt-12 grid grid-cols-1 gap-10 lg:grid-cols-[300px_minmax(0,1fr)]">
      <div>
        <div className="flex items-baseline justify-between">
          <label htmlFor="money-h-slider" className="font-mono text-[11px] uppercase text-fg-faint">
            Breakdown downtime
          </label>
          <span className="font-display text-[30px] font-bold tabular-nums leading-none">{h} h</span>
        </div>
        <input id="money-h-slider" type="range" min={2} max={96} step={1} value={h} onChange={(e) => setH(Number(e.target.value))} className="machined mt-2" style={{ ["--p" as string]: `${((h - 2) / 94) * 100}%` }} />
        <p className="mt-4 text-[13px] leading-snug text-fg-dim">Diagnosis, waiting for the part, the repair itself and the restart. Contribution at {inr(DEFAULT_DECISION.contributionPerH)} an hour.</p>
        <Plate className="mt-6 px-5 py-4" inset={6}>
          <div className="engraved font-mono text-[10.5px] uppercase">Planning saves</div>
          <div className="engraved mt-1 font-display text-[34px] font-bold tabular-nums leading-none">{inr(r.difference)}</div>
        </Plate>
      </div>
      <div className="flex flex-col gap-8">
        {rows.map((row) => (
          <div key={row.k}>
            <div className="flex items-baseline justify-between gap-4">
              <span className="font-display text-[18px] font-semibold">{row.k}</span>
              <span className="font-display text-[28px] font-bold tabular-nums">{inr(row.v)}</span>
            </div>
            <div className="mt-2 h-3 bg-graphite-3">
              <motion.div className={clsx("h-full", row.tone)} animate={{ width: `${(row.v / max) * 100}%` }} transition={{ type: "spring", stiffness: 160, damping: 26 }} />
            </div>
            <p className="mt-2 font-mono text-[10.5px] text-fg-faint">
              {Object.entries(row.parts)
                .filter(([k, v]) => k !== "total" && v > 0)
                .map(([k, v]) => `${k} ${inr(v)}`)
                .join(" + ")}
            </p>
          </div>
        ))}
        <div className="flex items-center gap-2">
          <ProvenanceMark kind="calculated" />
          <Link href="/maintenance" className="text-[13.5px] text-signal underline-offset-4 hover:underline">
            Open the full decision model, with all ten inputs and the sensitivity chart
          </Link>
        </div>
      </div>
    </div>
  );
}
