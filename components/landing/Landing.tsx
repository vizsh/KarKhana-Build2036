"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { useReducedMotion } from "motion/react";
import { ArrowRight, ArrowUpRight, Command, Play } from "@phosphor-icons/react";
import { analyze } from "@/lib/engine/analyze";
import { DEGRADED, simulateAxis, simulateSpindle } from "@/lib/engine/sim";
import { decide, DEFAULT_DECISION, inr } from "@/lib/engine/decision";
import { InspectionTag } from "@/components/world/Tag";
import { ProvenanceMark } from "@/components/world/Marks";
import { hero, heroStage } from "./HeroScene";
import { Bento } from "./Bento";
import { startDemo } from "@/lib/demo/script";
import { AttractPrompt } from "./AttractPrompt";
import { TourPicker } from "./TourPicker";

const HeroScene = dynamic(() => import("./HeroScene").then((m) => m.HeroScene), { ssr: false, loading: () => null });

if (typeof window !== "undefined") gsap.registerPlugin(ScrollTrigger);

/* Figures are quoted from the sources named beside them (research plan sources S8, S12, S18). */
const STATEMENT =
  "Three in four Indian factories have fewer than five paid workers. Together, small firms ship 48.6% of the country's exports. Only about one in seven uses any AI. Karkhana is built for the rest: the machines they already own, the evidence they can trust, the rupees they can see.";
const SOURCES = ["Swarajya, India's productivity problem lies in its smallest factories", "PIB MSME factsheet, 2026", "Analytics India Magazine, MSME AI adoption"];

const MARQUEE_A = ["Envelope analysis", "Robust baselines", "Ten-step evidence pipeline", "Owner approval in Hindi", "Cross-device sync", "Device ingest API", "Discrete-event line model", "Rooftop PV on real OSM roofs", "In-browser OCR", "Four provenance marks"];
const MARQUEE_B = ["BPFO 795.1 Hz", "kurtosis 5.13", "lost motion 76.8 µm", "planned ₹24,000", "breakdown ₹1,53,900", "17.1 parts/h", "PVGIS 1,532 kWh/kWp", "string 3: 0 A"];

const TWIN_CARDS = [
  { id: "cnc-04", img: "/renders/cnc-04-xray.jpg", name: "CNC-04", kind: "Vertical machining centre", lines: ["Front bearing spall", "Ball-screw nut wear", "Spindle chiller failure", "Coolant pump wear"] },
  { id: "lathe-05", img: "/renders/lathe-05.jpg", name: "LATHE-05", kind: "Slant-bed turning centre", lines: ["Chuck imbalance", "Insert flank wear", "Clamp pressure loss"] },
  { id: "comp-06", img: "/renders/comp-06.jpg", name: "COMP-06", kind: "22 kW screw compressor", lines: ["Air leaks in the header", "Oil cooler fouling", "Motor bearing"] },
  { id: "pv-roof", img: "/renders/pv-roof-thermal.jpg", name: "PV-ROOF", kind: "13.2 kWp rooftop array", lines: ["Dust soiling", "String 3 diode failure", "Inverter derating"] },
];

const CAPTIONS = [
  { at: [0.2, 0.42], title: "Three clip-on sensors. No PLC, no rewiring.", body: "An accelerometer on the spindle housing, a current clamp in the panel, a thermocouple at the front bearing." },
  { at: [0.44, 0.74], title: "The outer race of the front bearing is spalling.", body: "Each ball crossing the spall rings the housing at 795 Hz. Envelope analysis finds it far above this machine's own baseline." },
  { at: [0.78, 1.01], title: "Every part is addressable. So is the work order.", body: "Evidence, sensors, parts and the repair all point at the same bearing pair you would actually order." },
];

export function Landing() {
  const reduce = !!useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState(() => heroStage(0));
  const axis = useMemo(() => simulateAxis(DEGRADED), []);
  const analysis = useMemo(() => analyze(DEGRADED, simulateSpindle(DEGRADED), axis), [axis]);
  const decision = useMemo(() => decide(DEFAULT_DECISION), []);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let lenis: Lenis | null = null;
    const tick = (t: number) => lenis?.raf(t * 1000);
    if (!reduce) {
      lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 0.95 });
      lenis.on("scroll", ScrollTrigger.update);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
    }
    const ctx = gsap.context(() => {
      const mm = gsap.matchMedia();
      mm.add({ motion: "(prefers-reduced-motion: no-preference)", wide: "(min-width: 768px)" }, (c) => {
        const { motion, wide } = c.conditions as { motion: boolean; wide: boolean };

        /* ---- hero: pinned, scrubbed ---- */
        let last = -1;
        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: "#hero",
            start: "top top",
            end: motion ? "+=320%" : "+=1",
            pin: motion,
            scrub: motion ? 0.7 : false,
            onUpdate: (self) => {
              hero.p = self.progress;
              const s = heroStage(self.progress);
              const key = Math.round(s.severity * 20) + (s.mode === "exterior" ? 0 : s.mode === "cutaway" ? 100 : 200);
              if (key !== last) {
                last = key;
                setStage(s);
              }
            },
          },
        });
        if (motion) {
          tl.to("#hero-copy", { opacity: 0, y: -60, filter: "blur(6px)", duration: 0.16, ease: "none" }, 0.04);
          tl.fromTo("#hero-wash", { opacity: 1 }, { opacity: 0.35, duration: 0.2, ease: "none" }, 0.04);
          CAPTIONS.forEach((cap, i) => {
            tl.fromTo(`#cap-${i}`, { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.05, ease: "none" }, cap.at[0]);
            if (i < CAPTIONS.length - 1) tl.to(`#cap-${i}`, { opacity: 0, y: -30, duration: 0.04, ease: "none" }, cap.at[1] - 0.04);
          });
          tl.fromTo(".hud-chip", { opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1, stagger: 0.02, duration: 0.04, ease: "none" }, 0.24);
          tl.to(".hud-chip", { opacity: 0, duration: 0.04, ease: "none" }, 0.5);
          tl.fromTo("#hud-bpfo", { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.04, ease: "none" }, 0.52);
          tl.to("#hud-bpfo", { opacity: 0, duration: 0.03, ease: "none" }, 0.74);
          tl.fromTo("#hero-progress", { scaleX: 0 }, { scaleX: 1, ease: "none", duration: 1 }, 0);
        }

        /* ---- statement: words scrub from dim to lit ---- */
        if (motion) {
          gsap.fromTo(".st-word", { opacity: 0.12 }, { opacity: 1, stagger: 0.04, ease: "none", scrollTrigger: { trigger: "#statement", start: "top top", end: "+=140%", pin: true, scrub: 0.5 } });
        }

        /* ---- twins: pinned horizontal track ---- */
        const track = el.querySelector<HTMLElement>("#twin-track");
        if (motion && wide && track) {
          const dist = () => track.scrollWidth - window.innerWidth + 48;
          const h = gsap.to(track, { x: () => -dist(), ease: "none", scrollTrigger: { trigger: "#twins", start: "top top", end: () => `+=${dist()}`, pin: true, scrub: 0.6, invalidateOnRefresh: true } });
          gsap.utils.toArray<HTMLElement>(".twin-img").forEach((img) => {
            gsap.fromTo(img, { scale: 1.18 }, { scale: 1, ease: "none", scrollTrigger: { trigger: img, containerAnimation: h, start: "left right", end: "right left", scrub: true } });
          });
        }

        /* ---- decision: stacked cards ---- */
        if (motion) {
          const cards = gsap.utils.toArray<HTMLElement>(".stack-card");
          cards.forEach((card, i) => {
            if (i === cards.length - 1) return;
            gsap.to(card, { scale: 0.92, opacity: 0.45, filter: "brightness(0.6)", ease: "none", scrollTrigger: { trigger: cards[i + 1], start: "top 70%", end: "top 14%", scrub: true } });
          });
        }

        /* ---- reveals ---- */
        gsap.utils.toArray<HTMLElement>(".reveal").forEach((r) => {
          gsap.fromTo(r, { opacity: motion ? 0 : 1, y: motion ? 28 : 0 }, { opacity: 1, y: 0, duration: 0.9, ease: "power3.out", scrollTrigger: { trigger: r, start: "top 88%" } });
        });
      });
    }, el);
    return () => {
      ctx.revert();
      gsap.ticker.remove(tick);
      lenis?.destroy();
    };
  }, [reduce]);

  const words = STATEMENT.split(" ");

  return (
    <div ref={root} className="landing relative w-full max-w-full overflow-x-clip bg-[#0b0d0e]">
      <Nav />
      <AttractPrompt />

      {/* ================= HERO (pinned) ================= */}
      <section id="hero" className="relative h-[100dvh] w-full overflow-hidden" aria-label="Karkhana AI">
        <div className="absolute inset-0">
          <HeroScene mode={stage.mode} severity={stage.severity} axis={axis} reduce={reduce} />
        </div>
        <div id="hero-wash" aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(110%_62%_at_50%_10%,rgba(11,13,14,0.96)_0%,rgba(11,13,14,0.78)_42%,transparent_78%)]" />
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-[linear-gradient(to_top,#0b0d0e,transparent)]" />

        <div id="hero-copy" className="relative mx-auto flex w-full max-w-7xl flex-col items-center px-5 pt-[16vh] text-center md:pt-[17vh]">
          <h1 className="font-headline text-[clamp(2.4rem,5vw,5rem)] font-semibold leading-[1] tracking-[-0.035em] text-fg">
            Know which machine will stop.
            <br />
            <span className="text-fg-dim">Before it does.</span>
          </h1>
          <p className="mt-6 max-w-2xl text-[17px] leading-relaxed text-fg-dim md:text-[19px]">
            Karkhana AI listens to the machines a small Indian shop already owns, proves what is wrong with evidence, prices the repair against the breakdown, and waits for the owner&apos;s yes.
          </p>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <Link href="/floor" className="group inline-flex h-12 items-center gap-2 rounded-full bg-paper pl-6 pr-2 text-[15px] font-semibold text-ink transition-transform duration-300 hover:scale-[1.03]">
              Enter the plant
              <span className="grid h-8 w-8 place-items-center rounded-full bg-ink text-paper transition-transform duration-500 group-hover:translate-x-0.5">
                <ArrowRight size={15} weight="bold" />
              </span>
            </Link>
            <button type="button" onClick={() => startDemo()} className="group inline-flex h-12 items-center gap-2.5 rounded-full border border-white/15 bg-white/[0.04] pl-2 pr-6 text-[15px] font-medium text-fg backdrop-blur-md transition-colors hover:bg-white/[0.09]">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-white/10 transition-transform group-hover:scale-110">
                <Play size={13} weight="fill" />
              </span>
              Watch it work · 3 min
            </button>
          </div>
        </div>

        {/* HUD chips */}
        <div aria-hidden className="pointer-events-none absolute inset-0 hidden md:block">
          {[
            { l: "Accelerometer", s: "spindle housing · 12.8 kHz", x: "58%", y: "40%" },
            { l: "Thermocouple", s: "front bearing · 1 Hz", x: "34%", y: "52%" },
            { l: "Current clamp", s: "drive phase · 2 kHz", x: "68%", y: "60%" },
          ].map((c) => (
            <div key={c.l} className="hud-chip glass absolute rounded-full px-3.5 py-1.5 opacity-0" style={{ left: c.x, top: c.y }}>
              <span className="mr-2 inline-block h-1.5 w-1.5 rounded-full bg-[#7fd6c4] align-middle" />
              <span className="text-[12.5px] font-medium text-fg">{c.l}</span>
              <span className="ml-2 font-mono text-[10.5px] text-fg-faint">{c.s}</span>
            </div>
          ))}
          <div id="hud-bpfo" className="glass absolute left-[56%] top-[24%] rounded-[12px] px-4 py-3 opacity-0">
            <div className="font-mono text-[10.5px] uppercase text-fg-faint">Envelope at BPFO · 795.1 Hz</div>
            <div className="mt-1 flex items-baseline gap-3">
              <span className="font-headline text-[34px] font-semibold tabular-nums tracking-[-0.02em] text-[#ff8a6b]">{analysis.sf.bpfoEnv.toFixed(3)} g</span>
              <span className="font-mono text-[12px] text-fg-dim">{analysis.z.bpfoEnv > 99 ? "over 99" : analysis.z.bpfoEnv.toFixed(0)} sigma above baseline</span>
            </div>
          </div>
        </div>

        {/* scrubbed captions */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 px-5 pb-10 md:px-12 md:pb-14">
          <div className="relative mx-auto h-[150px] max-w-6xl">
            {CAPTIONS.map((c, i) => (
              <div key={c.title} id={`cap-${i}`} className="absolute bottom-0 left-0 max-w-[560px] opacity-0">
                <h2 className="font-headline text-[clamp(1.6rem,3vw,2.6rem)] font-semibold leading-[1.05] tracking-[-0.025em] text-fg">{c.title}</h2>
                <p className="mt-3 text-[15.5px] leading-relaxed text-fg-dim">{c.body}</p>
              </div>
            ))}
          </div>
          <div className="mx-auto mt-6 h-px max-w-6xl bg-white/10">
            <div id="hero-progress" className="h-px origin-left bg-paper" />
          </div>
        </div>
      </section>

      {/* ================= MARQUEE ================= */}
      <section aria-label="Capabilities" className="relative border-y border-white/[0.07] bg-[#0d1011] py-7">
        <div className="marquee-row font-headline text-[clamp(1.6rem,3.4vw,3rem)] font-semibold tracking-[-0.025em] text-fg">
          <div className="marquee-track flex w-max flex-nowrap">
            {[...MARQUEE_A, ...MARQUEE_A].map((w, i) => (
              <span key={i} className="mx-6 inline-flex items-center gap-6 whitespace-nowrap">
                {w}
                <span aria-hidden className="inline-block h-2 w-2 rotate-45 bg-brass" />
              </span>
            ))}
          </div>
        </div>
        <div className="marquee-row mt-3 font-mono text-[13px] uppercase tracking-[0.08em] text-fg-faint">
          <div className="marquee-track marquee-reverse flex w-max flex-nowrap">
            {[...MARQUEE_B, ...MARQUEE_B, ...MARQUEE_B].map((w, i) => (
              <span key={i} className="mx-8 whitespace-nowrap">
                {w}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ================= STATEMENT (pinned scrub) ================= */}
      <section id="statement" className="relative flex min-h-[100dvh] items-center px-5 md:px-12" aria-label="Why this matters">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_80%_60%,rgba(201,164,106,0.08),transparent_70%)]" />
        <div className="relative mx-auto w-full max-w-6xl">
          <p className="font-headline text-[clamp(1.9rem,4.2vw,4rem)] font-semibold leading-[1.08] tracking-[-0.03em] text-fg">
            {words.map((w, i) => (
              <span key={i} className="st-word">
                {w}{" "}
              </span>
            ))}
          </p>
          <ol className="mt-10 flex flex-col gap-1.5 font-mono text-[11px] uppercase tracking-[0.06em] text-fg-faint md:flex-row md:gap-8">
            {SOURCES.map((s, i) => (
              <li key={s}>
                [{i + 1}] {s}
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ================= TWINS (pinned horizontal) ================= */}
      <section id="twins" className="relative flex min-h-[100dvh] flex-col justify-center overflow-hidden py-16 md:py-0" aria-label="Digital twins">
        <div className="mx-auto mb-8 flex w-full max-w-[1400px] items-end justify-between gap-6 px-5 md:mb-10 md:px-12">
          <h2 className="max-w-[18ch] font-headline text-[clamp(2rem,4.4vw,4.2rem)] font-semibold leading-[1.0] tracking-[-0.035em] text-fg">Four machines. Thirteen ways to fail.</h2>
          <p className="hidden max-w-[40ch] text-[15.5px] leading-relaxed text-fg-dim md:block">Each twin replays a failure from first symptom to repair, with the channels that prove it. Rendered straight from the twin viewer.</p>
        </div>
        <div id="twin-track" className="flex w-full flex-col gap-5 px-5 md:w-max md:flex-row md:px-12">
          {TWIN_CARDS.map((t) => (
            <Link key={t.id} href={`/twins/${t.id}`} className="group relative block h-[62vh] min-h-[420px] w-full overflow-hidden rounded-[22px] border border-white/[0.08] bg-[#111415] md:w-[58vw] lg:w-[46vw]">
              <Image src={t.img} alt={`${t.name} digital twin render`} fill sizes="(min-width: 1024px) 46vw, 90vw" className="twin-img object-cover transition-transform duration-[1200ms] ease-out group-hover:scale-[1.04]" />
              <div aria-hidden className="absolute inset-0 bg-[linear-gradient(to_top,rgba(10,12,13,0.92)_0%,rgba(10,12,13,0.3)_45%,transparent_70%)]" />
              <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-6 p-6 md:p-8">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-fg-faint">{t.kind}</p>
                  <h3 className="mt-1 font-headline text-[clamp(2rem,3.2vw,3.2rem)] font-semibold leading-none tracking-[-0.03em] text-fg">{t.name}</h3>
                  <ul className="mt-4 flex flex-wrap gap-2">
                    {t.lines.map((l) => (
                      <li key={l} className="rounded-full border border-white/12 bg-white/[0.05] px-3 py-1 text-[12.5px] text-fg-dim backdrop-blur-md">
                        {l}
                      </li>
                    ))}
                  </ul>
                </div>
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-paper text-ink transition-transform duration-500 group-hover:rotate-45">
                  <ArrowUpRight size={18} weight="bold" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <TourPicker />

      {/* ================= BENTO ================= */}
      <section className="relative px-4 py-20 md:px-8 md:py-28" aria-labelledby="bento-h">
        <div className="mx-auto max-w-[1400px]">
          <div className="reveal mb-10 grid grid-cols-1 items-end gap-6 md:grid-cols-[1.2fr_1fr]">
            <h2 id="bento-h" className="font-headline text-[clamp(2rem,4.4vw,4.2rem)] font-semibold leading-[1.0] tracking-[-0.035em] text-fg">
              Not screenshots. Instruments.
            </h2>
            <p className="max-w-[46ch] text-[15.5px] leading-relaxed text-fg-dim">Every tile below is running the product&apos;s own code: the DSP engine, the line model, the solar geometry and the plant server.</p>
          </div>
          <Bento />
        </div>
      </section>

      {/* ================= DECISION (stacked cards) ================= */}
      <section className="relative px-4 pb-24 md:px-8" aria-labelledby="decide-h">
        <div className="mx-auto max-w-[1400px]">
          <h2 id="decide-h" className="reveal mb-10 max-w-[22ch] font-headline text-[clamp(2rem,4.4vw,4.2rem)] font-semibold leading-[1.0] tracking-[-0.035em] text-fg">
            From a tag to a signature in four steps.
          </h2>
          <div className="flex flex-col gap-6">
            <StackCard n="Tag" title="The machine hangs its own tag." body="When evidence crosses the line, CNC-04 gets the inspection tag Indian shops already use: state, component and the next check, in words a supervisor reads in two seconds.">
              <div className="grid h-full place-items-center">
                <InspectionTag state={analysis.tag} machine="CNC-04" note="Front spindle bearing. Inspect at the next stop." size="lg" />
              </div>
            </StackCard>
            <StackCard n="Evidence" title="It shows the signal that proves it." body="Each feature is scored against this machine's own baseline at matched speed, load and feed. Strength is a score of evidence, never a fake probability.">
              <div className="flex h-full flex-col justify-center gap-4">
                {analysis.hypotheses[0].evidence.slice(0, 4).map((e) => (
                  <div key={e.id}>
                    <div className="flex justify-between gap-4 text-[13.5px]">
                      <span className="text-fg-dim">{e.label}</span>
                      <span className="font-mono tabular-nums text-fg">{Number.isFinite(e.z) ? `${e.z > 99 ? "over 99" : e.z.toFixed(1)} σ` : "n/a"}</span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/[0.06]">
                      <div className={clsx("h-full rounded-full", e.supports ? "bg-[#ff8a6b]" : "bg-white/25")} style={{ width: `${Math.min(100, Math.max(3, (Math.min(e.z, 40) / 40) * 100))}%` }} />
                    </div>
                  </div>
                ))}
                <div className="flex items-center gap-2 pt-1">
                  <ProvenanceMark kind="calculated" />
                  <span className="text-[12px] text-fg-faint">Computed live in this page from the simulation.</span>
                </div>
              </div>
            </StackCard>
            <StackCard n="Cost" title="It prices waiting in rupees." body="A planned Sunday repair against a breakdown on a working day: parts, labour, lost contribution, secondary damage and penalties, each an input the owner can change.">
              <div className="flex h-full flex-col justify-center gap-6">
                {[
                  { k: "Planned repair", v: decision.planned.total, c: "bg-[#43c47a]" },
                  { k: "Breakdown", v: decision.breakdown.total, c: "bg-[#ff6b55]" },
                ].map((r) => (
                  <div key={r.k}>
                    <div className="flex items-baseline justify-between">
                      <span className="text-[14px] text-fg-dim">{r.k}</span>
                      <span className="font-headline text-[34px] font-semibold tabular-nums tracking-[-0.02em] text-fg">{inr(r.v)}</span>
                    </div>
                    <div className="mt-2 h-3 overflow-hidden rounded-full bg-white/[0.06]">
                      <div className={clsx("h-full rounded-full", r.c)} style={{ width: `${(r.v / decision.breakdown.total) * 100}%` }} />
                    </div>
                  </div>
                ))}
                <p className="text-[15px] text-fg">
                  Planning saves <span className="font-semibold text-[#43c47a]">{inr(decision.difference)}</span> and {decision.downtimeSavedH.toFixed(0)} production hours.
                </p>
              </div>
            </StackCard>
            <StackCard n="Approval" title="The owner tears the stub." body="On a phone, in Hindi or English. The approval reaches the desk on any device through the plant server, and nothing is ever ordered without it.">
              <div className="grid h-full place-items-center">
                <div className="w-[230px] rounded-[30px] border border-white/10 bg-[#0e1112] p-3 shadow-[0_30px_60px_-30px_rgba(0,0,0,0.9)]">
                  <div className="rounded-[22px] bg-[#15191a] p-4">
                    <div className="font-mono text-[10px] uppercase text-fg-faint">आपकी मंज़ूरी बाकी</div>
                    <div className="mt-2 text-[15px] font-medium text-fg">CNC-04 · front bearing</div>
                    <div className="mt-3 grid grid-cols-2 gap-2 text-[12px]">
                      <div className="rounded-[10px] bg-white/[0.05] p-2">
                        <div className="text-fg-faint">Planned</div>
                        <div className="font-mono text-fg">{inr(decision.planned.total)}</div>
                      </div>
                      <div className="rounded-[10px] bg-white/[0.05] p-2">
                        <div className="text-fg-faint">Breakdown</div>
                        <div className="font-mono text-fg">{inr(decision.breakdown.total)}</div>
                      </div>
                    </div>
                    <Link href="/owner" className="mt-4 flex h-10 items-center justify-center rounded-full bg-paper text-[13.5px] font-semibold text-ink">
                      मंज़ूर करें
                    </Link>
                  </div>
                </div>
              </div>
            </StackCard>
          </div>
        </div>
      </section>

      {/* ================= ACTION ================= */}
      <section className="relative overflow-hidden border-t border-white/[0.07] px-5 pb-10 pt-24 md:px-12 md:pt-32" aria-labelledby="cta-h">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_60%_at_50%_100%,rgba(127,214,196,0.08),transparent_70%)]" />
        <div className="relative mx-auto max-w-[1400px]">
          <h2 id="cta-h" className="reveal font-headline text-[clamp(2.6rem,7.5vw,7.5rem)] font-semibold leading-[0.95] tracking-[-0.045em] text-fg">
            Repair what&apos;s failing.
            <br />
            <span className="text-fg-dim">Then invest in what&apos;s next.</span>
          </h2>
          <div className="reveal mt-10 flex flex-wrap gap-3">
            <Link href="/floor" className="group inline-flex h-14 items-center gap-2 rounded-full bg-paper pl-7 pr-2 text-[16px] font-semibold text-ink transition-transform duration-300 hover:scale-[1.03]">
              Enter the plant
              <span className="grid h-10 w-10 place-items-center rounded-full bg-ink text-paper">
                <ArrowRight size={17} weight="bold" />
              </span>
            </Link>
            <Link href="/growth" className="inline-flex h-14 items-center rounded-full border border-white/15 px-7 text-[16px] font-medium text-fg hover:bg-white/[0.06]">
              Plan rooftop solar
            </Link>
          </div>

          <footer className="mt-24 grid grid-cols-2 gap-10 border-t border-white/[0.07] pt-10 text-[14px] md:grid-cols-[1.4fr_1fr_1fr_1fr]">
            <div className="col-span-2 md:col-span-1">
              <div className="font-display text-[22px] font-bold uppercase tracking-[0.16em] text-fg">Karkhana</div>
              <p className="mt-3 max-w-[36ch] leading-relaxed text-fg-faint">A BUILD 2036 prototype. The demo plant, suppliers and prices are synthetic and labelled as such wherever they appear.</p>
            </div>
            <FooterCol title="Diagnose" links={[["/twins/cnc-04", "Digital twins"], ["/live", "Live console"], ["/signals", "Signal workbench"], ["/diagnosis", "Diagnosis"]]} />
            <FooterCol title="Decide" links={[["/maintenance", "Repair decision"], ["/owner", "Owner phone"], ["/flow", "Line flow"], ["/energy", "Energy"]]} />
            <FooterCol title="Grow" links={[["/growth", "Growth Lab"], ["/onboard", "Add a machine"], ["/data", "Import data"], ["/vision", "Visual inspection"]]} />
          </footer>
          <p className="mt-10 flex items-center gap-2 font-mono text-[10.5px] uppercase text-fg-faint">
            <Command size={12} /> K opens the command palette inside the plant
          </p>
        </div>
      </section>
    </div>
  );
}

function StackCard({ n, title, body, children }: { n: string; title: string; body: string; children: React.ReactNode }) {
  return (
    <article className="stack-card sticky top-[12vh] grid min-h-[64vh] origin-top grid-cols-1 gap-8 overflow-hidden rounded-[26px] border border-white/[0.08] bg-[linear-gradient(160deg,#15191a,#0f1213)] p-7 shadow-[0_-20px_60px_-30px_rgba(0,0,0,0.9)] md:grid-cols-[1fr_1fr] md:p-12">
      <div className="flex flex-col justify-between">
        <span className="inline-flex w-fit items-center rounded-full border border-white/12 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.1em] text-brass">{n}</span>
        <div className="mt-10 md:mt-0">
          <h3 className="font-headline text-[clamp(1.8rem,3.4vw,3.2rem)] font-semibold leading-[1.02] tracking-[-0.03em] text-fg">{title}</h3>
          <p className="mt-4 max-w-[46ch] text-[16px] leading-relaxed text-fg-dim">{body}</p>
        </div>
      </div>
      <div className="min-h-[280px] rounded-[18px] border border-white/[0.06] bg-black/20 p-6">{children}</div>
    </article>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <div className="font-mono text-[11px] uppercase tracking-[0.1em] text-fg-faint">{title}</div>
      <ul className="mt-4 flex flex-col gap-2.5">
        {links.map(([h, l]) => (
          <li key={h}>
            <Link href={h} className="text-fg-dim transition-colors hover:text-fg">
              {l}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Nav() {
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    const on = () => setSolid(window.scrollY > 30);
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <header className="pointer-events-none fixed inset-x-0 top-4 z-50 flex justify-center px-4">
      <nav aria-label="Main" className={clsx("glass pointer-events-auto flex items-center gap-1 rounded-full py-1.5 pl-5 pr-1.5 transition-shadow duration-500", solid && "shadow-[0_20px_50px_-20px_rgba(0,0,0,0.9)]")}>
        <Link href="/" className="mr-3 font-display text-[17px] font-bold uppercase tracking-[0.18em] text-fg" aria-label="Karkhana AI, home">
          Karkhana
        </Link>
        {[
          ["/twins/cnc-04", "Twins"],
          ["/live", "Live"],
          ["/maintenance", "Decide"],
          ["/growth", "Solar"],
        ].map(([h, l]) => (
          <Link key={h} href={h} className="hidden rounded-full px-3.5 py-2 text-[13.5px] text-fg-dim transition-colors hover:bg-white/[0.06] hover:text-fg sm:inline-block">
            {l}
          </Link>
        ))}
        <Link href="/floor" className="ml-2 inline-flex h-9 items-center rounded-full bg-paper px-4 text-[13.5px] font-semibold text-ink">
          Enter the plant
        </Link>
      </nav>
    </header>
  );
}
