"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import { Play, ShieldCheck, Terminal, Warning } from "@phosphor-icons/react";
import { analyze } from "@/lib/engine/analyze";
import { NORMAL, simulateAxis, simulateSpindle } from "@/lib/engine/sim";
import { amplitudeSpectrum, amplitudeNear, bandpass, bearingFrequencies, envelope, noiseFloor } from "@/lib/engine/dsp";
import { ProvenanceMark } from "@/components/world/Marks";

type Conf = Record<string, Record<string, number>>;
type Suite = { name: string; runs: number; correct: number; accuracy: number; falseAlarms: number; missed: number; confusion: Conf; msPerRun: number };
type Eval = {
  generatedAt: string;
  command: string;
  suites: Suite[];
  sweep: { wear: number; detected: number; of: number }[];
  early: { wear: number; tag: string; strength: number; zEnvelope: number; zKurtosis: number; zRms: number };
  cwru: { file: string; condition: string; bpfo: number; ratios: number[] }[];
  cwruThreshold: number;
  oee: { id: string; name: string; agreement: number }[];
};
const CLS = ["healthy", "bearing", "backlash"] as const;
const pct = (v: number, d = 1) => `${(v * 100).toFixed(d)}%`;

/** Live re-run of the real-data check: the same envelope analysis on the CWRU recordings, in this browser. */
async function cwruLive() {
  const out: { file: string; ratios: number[] }[] = [];
  for (const f of ["cwru-normal-0hp", "cwru-or007-0hp"]) {
    const rec = await (await fetch(`/data/${f}.json`)).json();
    const bf = bearingFrequencies(rec.rpm / 60, rec.bearing.n, rec.bearing.d_in, rec.bearing.D_in, 0);
    const W = 4096, ratios: number[] = [];
    for (let o = 0; o + W <= rec.samples.length; o += W / 2) {
      const env = envelope(bandpass(rec.samples.slice(o, o + W), rec.fs, 2000, 5000));
      const m = env.reduce((s, v) => s + v, 0) / env.length;
      const sp = amplitudeSpectrum(Array.from(env, (v) => v - m), rec.fs);
      ratios.push(amplitudeNear(sp, bf.bpfo, 3).amp / noiseFloor(sp, 20, 400));
    }
    out.push({ file: f, ratios });
  }
  return out;
}

function Matrix({ c }: { c: Conf }) {
  return (
    <div className="grid grid-cols-[72px_repeat(3,1fr)] gap-1 text-[11px]">
      <span />
      {CLS.map((p) => (
        <span key={p} className="text-center font-mono text-fg-faint">{p}</span>
      ))}
      {CLS.map((t) => [
        <span key={t} className="self-center font-mono text-fg-faint">{t}</span>,
        ...CLS.map((p) => {
          const v = c[t]?.[p] ?? 0;
          return (
            <span key={t + p} className={clsx("grid h-10 place-items-center rounded-[6px] font-mono text-[14px] font-semibold", t === p ? "bg-[#2f8a57]/80 text-white" : v ? "bg-[#e0573b]/80 text-white" : "bg-white/[0.04] text-fg-faint")}>
              {v}
            </span>
          );
        }),
      ])}
    </div>
  );
}

export function ValidationWorkspace() {
  const [ev, setEv] = useState<Eval | null>(null);
  const [live, setLive] = useState<{ file: string; ratios: number[] }[] | null>(null);
  const [run, setRun] = useState<{ done: number; total: number; conf: Conf; ms: number } | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const e = (await (await fetch("/data/eval.json", { cache: "no-store" })).json()) as Eval;
      if (alive) setEv(e);
      const l = await cwruLive();
      if (alive) setLive(l);
    })();
    return () => {
      alive = false;
    };
  }, []);

  // 30 fresh runs with new random seeds, one per animation frame so the page stays responsive
  const rerun = () => {
    const seed0 = Math.floor(Math.random() * 1e6);
    const total = 30;
    const conf: Conf = { healthy: {}, bearing: {}, backlash: {} };
    let done = 0, ms = 0;
    setRun({ done, total, conf: structuredClone(conf), ms: 0 });
    const step = () => {
      const cls = CLS[done % 3];
      const r = Math.sin(seed0 + done * 97.13) * 10000, u = r - Math.floor(r);
      const p = { ...NORMAL, seed: seed0 + done * 31, load: 0.35 + 0.4 * u, bearingWear: cls === "bearing" ? 0.3 + 0.7 * u : 0.03 * u, backlashUm: cls === "backlash" ? 28 + 52 * u : 6 };
      const t0 = performance.now();
      const a = analyze(p, simulateSpindle(p), simulateAxis(p));
      ms += performance.now() - t0;
      const f = a.hypotheses[0].fault;
      const pred = a.tag === "ok" ? "healthy" : /bearing/i.test(f) ? "bearing" : /backlash/i.test(f) ? "backlash" : "other";
      conf[cls][pred] = (conf[cls][pred] ?? 0) + 1;
      done++;
      setRun({ done, total, conf: structuredClone(conf), ms: ms / done });
      if (done < total) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  if (!ev) return <div className="p-10 text-fg-dim">Loading the validation results…</div>;
  const main = ev.suites[0];
  const runCorrect = run ? CLS.reduce((s, c) => s + (run.conf[c]?.[c] ?? 0), 0) : 0;
  const [healthy, fault] = live ?? [];

  return (
    <div className="mx-auto w-full max-w-[1500px] px-4 py-6 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-fg-faint">Validation · how far to trust the diagnosis</p>
          <h1 className="mt-1 max-w-[26ch] font-headline text-[clamp(2rem,4vw,3.6rem)] font-semibold leading-[1] tracking-[-0.03em] text-fg">
            Right <span className="text-brass">{pct(main.accuracy)}</span> of the time on runs it had never seen.
          </h1>
          <p className="mt-3 max-w-[70ch] text-[14.5px] leading-relaxed text-fg-dim">
            The same engine the app uses, scored on simulated runs whose random seeds were never used to build the baseline, and on real bearing recordings from Case Western Reserve University. Results from {ev.generatedAt}; reproduce with <code className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[12.5px] text-fg">{ev.command}</code>.
          </p>
        </div>
        <ProvenanceMark kind="calculated" />
      </header>

      <section className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-3" aria-label="Test suites">
        {ev.suites.map((s, i) => (
          <div key={s.name} className={clsx("rounded-[16px] border p-5", i === 0 ? "border-brass/40 bg-brass/[0.06]" : "border-white/[0.08] bg-white/[0.02]")}>
            <div className="font-mono text-[10.5px] uppercase text-fg-faint">{s.name}</div>
            <div className="mt-2 flex items-baseline gap-3">
              <span className="font-headline text-[40px] font-semibold tabular-nums text-fg">{pct(s.accuracy)}</span>
              <span className="text-[13px] text-fg-dim">{s.correct} of {s.runs}</span>
            </div>
            <div className="mt-1 text-[13px] text-fg-dim">
              {s.missed} faults missed · {s.falseAlarms} false alarms in {s.runs / 3} healthy runs · {s.msPerRun.toFixed(0)} ms per 1.28 s window
            </div>
            <div className="mt-4">
              <Matrix c={s.confusion} />
            </div>
          </div>
        ))}
      </section>

      <section className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-[1.2fr_1fr]">
        <div className="rounded-[16px] border border-white/[0.08] bg-white/[0.02] p-5">
          <h2 className="font-headline text-[20px] font-semibold text-fg">Real data: the same method on CWRU bearings</h2>
          <p className="mt-1 text-[13.5px] text-fg-dim">Envelope peak at BPFO ({ev.cwru[0].bpfo} Hz) divided by the noise floor, per 4,096-sample window. Recomputed live in this browser{live ? "" : "…"}; alarm line at {ev.cwruThreshold}×.</p>
          <div className="relative mt-4 h-[220px] rounded-[10px] bg-black/25 p-3">
            <div className="absolute inset-x-3 border-t border-dashed border-[#d99a2b]" style={{ bottom: `${12 + (Math.log10(ev.cwruThreshold) / Math.log10(60)) * 180}px` }}>
              <span className="absolute -top-5 right-0 font-mono text-[10.5px] text-[#d99a2b]">alarm {ev.cwruThreshold}×</span>
            </div>
            <div className="flex h-full items-end gap-1.5">
              {[...(healthy?.ratios ?? ev.cwru[0].ratios), ...(fault?.ratios ?? ev.cwru[1].ratios)].map((v, i) => (
                <div key={i} className="flex flex-1 flex-col items-center justify-end gap-1">
                  <span className="font-mono text-[9.5px] text-fg-faint">{v.toFixed(0)}</span>
                  <div className={clsx("w-full rounded-t-[3px]", i < 7 ? "bg-[#3c7d8c]" : "bg-[#e0573b]")} style={{ height: `${Math.max(4, (Math.log10(Math.max(1, v)) / Math.log10(60)) * 170)}px` }} />
                </div>
              ))}
            </div>
          </div>
          <div className="mt-2 flex justify-between font-mono text-[11px] text-fg-dim">
            <span className="text-[#5aa6b5]">Healthy (file 97)</span>
            <span className="text-[#ff8a6b]">Outer-race fault 0.007 in (file 130)</span>
          </div>
        </div>

        <div className="rounded-[16px] border border-white/[0.08] bg-white/[0.02] p-5">
          <h2 className="font-headline text-[20px] font-semibold text-fg">How early it sees a bearing</h2>
          <p className="mt-1 text-[13.5px] text-fg-dim">Share of 20 seeds flagged at each wear level (1.0 = severe).</p>
          <div className="mt-4 flex h-[150px] items-end gap-2">
            {ev.sweep.map((s) => (
              <div key={s.wear} className="flex flex-1 flex-col items-center gap-1">
                <span className="font-mono text-[10px] text-fg-faint">{s.detected}</span>
                <div className="w-full rounded-t-[3px] bg-brass" style={{ height: `${(s.detected / s.of) * 110 + 2}px`, opacity: s.detected ? 1 : 0.25 }} />
                <span className="font-mono text-[10px] text-fg-dim">{s.wear.toFixed(2)}</span>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[13.5px] leading-relaxed text-fg-dim">
            At wear {ev.early.wear}, the envelope z-score is <b className="text-fg">{ev.early.zEnvelope.toFixed(1)}</b> while overall RMS, what a handheld meter reads, is still <b className="text-fg">{ev.early.zRms.toFixed(1)}</b>. Tag: {ev.early.tag.toUpperCase()}.
          </p>
        </div>
      </section>

      <section className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1fr_1.1fr]">
        <div className="rounded-[16px] border border-white/[0.08] bg-white/[0.02] p-5">
          <h2 className="font-headline text-[20px] font-semibold text-fg">Run it yourself</h2>
          <p className="mt-1 text-[13.5px] text-fg-dim">30 fresh runs with new random seeds, analysed in this browser.</p>
          <button type="button" onClick={rerun} disabled={!!run && run.done < run.total} className="mt-4 inline-flex h-10 items-center gap-2 rounded-full bg-paper px-4 text-[14px] font-semibold text-ink disabled:opacity-50">
            <Play size={14} weight="fill" /> {run && run.done < run.total ? `Running ${run.done}/${run.total}` : "Run 30 tests"}
          </button>
          {run && (
            <div className="mt-4">
              <div className="mb-2 text-[13.5px] text-fg">
                {runCorrect} of {run.done} correct · {run.ms.toFixed(0)} ms per window
              </div>
              <Matrix c={run.conf} />
            </div>
          )}
        </div>
        <div className="rounded-[16px] border border-white/[0.08] bg-white/[0.02] p-5">
          <h2 className="font-headline text-[20px] font-semibold text-fg">OEE classifier vs hidden truth</h2>
          <p className="mt-1 text-[13.5px] text-fg-dim">Off, idle and cutting classified from current alone, compared with the simulator&apos;s true states.</p>
          <ul className="mt-3 space-y-1.5">
            {ev.oee.map((m) => (
              <li key={m.id} className="flex items-center gap-3 text-[13.5px]">
                <span className="w-20 font-mono text-fg-dim">{m.name}</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                  <div className="h-full bg-[#2f8a57]" style={{ width: pct(m.agreement) }} />
                </div>
                <span className="w-14 text-right font-mono text-fg">{pct(m.agreement)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-[16px] border border-[var(--inspect)]/30 bg-[var(--inspect)]/[0.06] p-5">
          <h2 className="flex items-center gap-2 font-headline text-[20px] font-semibold text-fg">
            <Warning size={18} className="text-inspect" /> What this does not prove
          </h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[13.5px] leading-relaxed text-fg-dim">
            <li>The simulated runs use the engine&apos;s own physics, so they test the diagnosis logic, not a factory.</li>
            <li>The stricter suite lets a healthy machine&apos;s backlash wander 4–8 µm around a 6 µm baseline: it flags {ev.suites[2]?.falseAlarms} of {ev.suites[2] ? ev.suites[2].runs / 3 : 60}. The detector reacts to a 2 µm shift, which is why baselines are learned per machine.</li>
            <li>The real-data check is 14 windows from two public files.</li>
            <li>The next proof is a field pilot: ≥80% of ATTENTION tags confirmed on inspection, ≤1 false alarm per machine per month.</li>
          </ul>
          <p className="mt-3 flex items-center gap-1.5 font-mono text-[11.5px] text-fg-faint">
            <Terminal size={13} /> {ev.command}
            <ShieldCheck size={13} className="ml-2" /> scripts/eval-accuracy.ts
          </p>
        </div>
      </section>
    </div>
  );
}
