"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import clsx from "clsx";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowLeft, ArrowRight, X } from "@phosphor-icons/react";
import type { Analysis } from "@/lib/engine/analyze";
import type { DecisionResult } from "@/lib/engine/decision";
import { inr } from "@/lib/engine/decision";
import type { SimParams } from "@/lib/engine/sim";
import { wearTrend } from "@/lib/engine/trend";
import { alarmLevel, timeToAlarm } from "@/lib/engine/prognosis";
import { componentLabel } from "@/lib/components";
import { InspectionTag } from "@/components/world/Tag";
import { ProvenanceMark } from "@/components/world/Marks";

type Step = { kicker: string; title: string; body: string; visual: React.ReactNode; cta?: { href: string; label: string } };

/**
 * A guided incident walkthrough: what happened, the evidence, where it is in the machine,
 * why it is this fault, what it costs and what to do. Every value comes from the analysis.
 */
export function Walkthrough({ open, onClose, analysis, decision, params, slot }: { open: boolean; onClose: () => void; analysis: Analysis; decision: DecisionResult; params: SimParams; slot: { short: string; daysAway: number } }) {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  const top = analysis.hypotheses[0];
  const prog = useMemo(() => timeToAlarm(wearTrend(params), alarmLevel(params)), [params]);
  const support = top.evidence.filter((e) => e.supports);
  const raised = top.strength >= 0.4;

  const steps: Step[] = useMemo(() => {
    const spec = analysis.spectra.envSpec;
    const fmax = 2400;
    const k1 = Math.min(spec.amp.length - 1, Math.ceil(fmax / spec.df));
    let amax = 1e-6;
    for (let k = 2; k < k1; k++) amax = Math.max(amax, spec.amp[k]);
    const pts: string[] = [];
    const st = Math.max(1, Math.floor(k1 / 320));
    for (let k = 1; k < k1; k += st) {
      let m = 0;
      for (let j = k; j < Math.min(k1, k + st); j++) m = Math.max(m, spec.amp[j]);
      pts.push(`${((spec.freq[k] / fmax) * 600).toFixed(1)},${(200 - (m / amax) * 180).toFixed(1)}`);
    }
    return [
      {
        kicker: "What happened",
        title: raised ? `CNC-04 hung its own tag: ${top.fault.replace("Possible ", "").toLowerCase()}.` : "CNC-04 is running inside its own baseline.",
        body: raised ? `The engine raised the hypothesis from ${support.length} independent features measured against this machine's own baseline at ${analysis.state}. Nothing has been ordered and nothing will be without the owner.` : "No hypothesis passes the evidence threshold, so there is no incident to walk through. Switch the scenario to degraded to see one.",
        visual: (
          <div className="grid h-full place-items-center">
            <InspectionTag state={analysis.tag} machine="CNC-04" note={raised ? top.nextCheck : "Running within monitored conditions."} size="lg" />
          </div>
        ),
      },
      {
        kicker: "The evidence",
        title: "Impacts at the outer-race frequency, far above baseline.",
        body: `Envelope analysis band-passes the 2.4 to 4.2 kHz housing resonance, takes its envelope and finds a line at BPFO. Envelope at BPFO is ${analysis.sf.bpfoEnv.toFixed(3)} g, kurtosis ${analysis.sf.kurtosis.toFixed(2)}.`,
        visual: (
          <svg viewBox="0 0 600 210" className="h-full w-full" role="img" aria-label="Envelope spectrum">
            <polygon points={`0,200 ${pts.join(" ")} 600,200`} fill="rgba(127,214,196,0.16)" />
            <polyline points={pts.join(" ")} fill="none" stroke="#7fd6c4" strokeWidth={1.6} />
            <line x1={0} x2={600} y1={200} y2={200} stroke="rgba(255,255,255,0.15)" />
          </svg>
        ),
        cta: { href: "/signals", label: "Open the signal workbench" },
      },
      {
        kicker: "Where it is",
        title: `${componentLabel(top.componentId)}, inside the spindle head.`,
        body: "The twin maps the defect frequency to the bearing geometry, so the evidence points at a real part. Open the twin to replay the failure from first impact to repair.",
        visual: <Image src="/renders/cnc-04-xray.jpg" alt="CNC-04 x-ray render with the front bearing glowing" fill sizes="50vw" className="rounded-[14px] object-cover" />,
        cta: { href: "/twins/cnc-04?scenario=bearing-spall", label: "Replay it in the twin" },
      },
      {
        kicker: "Why this fault",
        title: "The pattern fits a spall. The alternatives do not.",
        body: `Imbalance would show at 1x running speed, not BPFO; a sensor fault would not raise temperature and kurtosis together. ${top.alternatives[0] ?? ""}`,
        visual: (
          <div className="flex h-full flex-col justify-center gap-3">
            {top.evidence.slice(0, 5).map((e) => (
              <div key={e.id}>
                <div className="flex justify-between gap-3 text-[13px]">
                  <span className="text-fg-dim">{e.label}</span>
                  <span className="font-mono tabular-nums text-fg">{Number.isFinite(e.z) ? (e.z > 99 ? "over 99 σ" : `${e.z.toFixed(1)} σ`) : "n/a"}</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
                  <div className={clsx("h-full rounded-full", e.supports ? "bg-[#ff8a6b]" : "bg-white/25")} style={{ width: `${Math.max(3, Math.min(100, (Math.min(e.z, 40) / 40) * 100))}%` }} />
                </div>
              </div>
            ))}
          </div>
        ),
        cta: { href: "/diagnosis", label: "See every hypothesis" },
      },
      {
        kicker: "What it costs",
        title: `Waiting risks ${inr(decision.difference)}.`,
        body: `A planned repair costs ${inr(decision.planned.total)}; a breakdown on a working day costs ${inr(decision.breakdown.total)}. ${prog.kind === "trend" && !prog.alreadyAbove ? `Experimental trend: end-of-wear level in about ${Math.round(prog.lo)} to ${Math.round(prog.hi)} days; the planned window (${slot.short}) is ${slot.daysAway} days away.` : ""}`,
        visual: (
          <div className="flex h-full flex-col justify-center gap-6">
            {[
              { k: "Planned", v: decision.planned.total, c: "bg-[#43c47a]" },
              { k: "Breakdown", v: decision.breakdown.total, c: "bg-[#ff6b55]" },
            ].map((r) => (
              <div key={r.k}>
                <div className="flex items-baseline justify-between">
                  <span className="text-[14px] text-fg-dim">{r.k}</span>
                  <span className="font-headline text-[32px] font-semibold tabular-nums tracking-[-0.02em] text-fg">{inr(r.v)}</span>
                </div>
                <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-white/[0.07]">
                  <motion.div className={clsx("h-full rounded-full", r.c)} initial={{ width: 0 }} animate={{ width: `${(r.v / decision.breakdown.total) * 100}%` }} transition={{ duration: 0.8, ease: [0.2, 0, 0, 1] }} />
                </div>
              </div>
            ))}
          </div>
        ),
        cta: { href: "/maintenance", label: "Change the assumptions" },
      },
      {
        kicker: "What to do",
        title: "Plan the bearing change. Let the owner tear the stub.",
        body: `${top.nextCheck} Order the bearing pair now so it arrives before the Sunday window. The owner approves on their phone; the desk updates on every device.`,
        visual: (
          <div className="grid h-full place-items-center">
            <div className="w-[240px] rounded-[30px] border border-white/10 bg-[#0e1112] p-3">
              <div className="rounded-[22px] bg-[#15191a] p-4">
                <div className="font-mono text-[10px] uppercase text-fg-faint">Waiting for you</div>
                <div className="mt-2 text-[15px] font-medium text-fg">CNC-04 · {componentLabel(top.componentId).toLowerCase()}</div>
                <div className="mt-3 font-mono text-[12px] text-fg-dim">{inr(decision.planned.total)} · {slot.short}</div>
                <div className="mt-4 flex h-10 items-center justify-center rounded-full bg-paper text-[13.5px] font-semibold text-ink">Approve</div>
              </div>
            </div>
          </div>
        ),
        cta: { href: "/owner", label: "Open the owner phone" },
      },
    ];
  }, [analysis, decision, top, support.length, raised, prog, slot]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") setI((v) => Math.min(steps.length - 1, v + 1));
      if (e.key === "ArrowLeft") setI((v) => Math.max(0, v - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, steps.length]);

  const s = steps[i];
  return (
    <AnimatePresence>
      {open && (
        <motion.div role="dialog" aria-modal="true" aria-label="Incident walkthrough" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[95] flex flex-col bg-[#0a0c0d]/96 backdrop-blur-md">
          <div className="flex items-center gap-4 px-5 py-4 md:px-10">
            <div className="flex flex-1 gap-1.5">
              {steps.map((x, k) => (
                <button key={x.kicker} type="button" onClick={() => setI(k)} aria-label={`Step ${k + 1}: ${x.kicker}`} className="h-1 flex-1 overflow-hidden rounded-full bg-white/10">
                  <span className={clsx("block h-full rounded-full transition-all duration-500", k <= i ? "w-full bg-paper" : "w-0")} />
                </button>
              ))}
            </div>
            <ProvenanceMark kind="inferred" />
            <button type="button" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full text-fg-dim hover:bg-white/[0.07] hover:text-fg" aria-label="Close the walkthrough">
              <X size={17} />
            </button>
          </div>
          <div className="mx-auto grid w-full max-w-[1300px] flex-1 grid-cols-1 items-center gap-10 px-5 pb-6 md:grid-cols-[1fr_1.1fr] md:px-10">
            <AnimatePresence mode="popLayout">
              <motion.div key={`t${i}`} initial={reduce ? false : { opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.35, ease: [0.2, 0, 0, 1] }}>
                <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-brass">
                  {i + 1} / {steps.length} · {s.kicker}
                </p>
                <h2 className="mt-3 font-headline text-[clamp(1.8rem,3.6vw,3.4rem)] font-semibold leading-[1.03] tracking-[-0.03em] text-fg">{s.title}</h2>
                <p className="mt-4 max-w-[52ch] text-[16px] leading-relaxed text-fg-dim">{s.body}</p>
                {s.cta && (
                  <Link href={s.cta.href} onClick={onClose} className="mt-6 inline-flex items-center gap-2 text-[14px] text-signal underline-offset-4 hover:underline">
                    {s.cta.label} <ArrowRight size={14} />
                  </Link>
                )}
              </motion.div>
              <motion.div key={`v${i}`} initial={reduce ? false : { opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4, ease: [0.2, 0, 0, 1] }} className="relative h-[42vh] min-h-[280px] rounded-[18px] border border-white/[0.08] bg-[linear-gradient(160deg,#15191a,#0f1213)] p-6">
                {s.visual}
              </motion.div>
            </AnimatePresence>
          </div>
          <div className="flex items-center justify-between px-5 pb-6 md:px-10">
            <button type="button" onClick={() => setI((v) => Math.max(0, v - 1))} disabled={i === 0} className="inline-flex h-11 items-center gap-2 rounded-full border border-white/15 px-5 text-[14px] text-fg disabled:opacity-30">
              <ArrowLeft size={15} /> Back
            </button>
            <span className="hidden font-mono text-[11px] text-fg-faint md:inline">Arrow keys move between steps. Esc closes.</span>
            {i < steps.length - 1 ? (
              <button type="button" onClick={() => setI((v) => v + 1)} className="inline-flex h-11 items-center gap-2 rounded-full bg-paper px-5 text-[14px] font-semibold text-ink">
                Next <ArrowRight size={15} />
              </button>
            ) : (
              <button type="button" onClick={onClose} className="inline-flex h-11 items-center gap-2 rounded-full bg-paper px-5 text-[14px] font-semibold text-ink">
                Done
              </button>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
