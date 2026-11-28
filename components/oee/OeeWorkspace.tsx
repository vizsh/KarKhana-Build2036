"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { motion, useReducedMotion } from "motion/react";
import { Pause, Play, Eye } from "@phosphor-icons/react";
import { useKarkhana } from "@/lib/store";
import { simulateShift, BREAKS, STEPS, STEP_S, START_H, END_H, TRUE_STATES, fmtHour, type MachineRun } from "@/lib/engine/shift";
import { ProvenanceMark } from "@/components/world/Marks";

const SEEN_COL = ["#1b1f21", "#c9a046", "#43c47a"]; // off, idle, cutting
const TRUE_COL: Record<string, string> = { off: "#1b1f21", planned: "#3a4246", setup: "#7fb2ff", cutting: "#43c47a", loading: "#a7d79a", microstop: "#ffb21e", breakdown: "#ff5a47", wait: "#b98cff", warmup: "#7fd6c4" };
const LOSS_COL = ["#7fb2ff", "#ff5a47", "#ffb21e", "#c9a046", "#ff8a6b", "#43c47a"];

const pct = (v: number) => `${Math.round(v * 100)}%`;

export function OeeWorkspace() {
  const reduce = useReducedMotion();
  const wear = useKarkhana((s) => s.sim.bearingWear);
  const scenario = wear > 0.3 ? "degraded" : "normal";
  const plant = useMemo(() => simulateShift(scenario, 0), [scenario]);
  const [sel, setSel] = useState("cnc-04");
  const [truth, setTruth] = useState(false);
  const [t, setT] = useState(1); // replay position 0..1
  const [playing, setPlaying] = useState(false);
  const m = plant.machines.find((x) => x.id === sel)!;

  const plantOee = plant.machines.reduce((s, x) => s + x.oee.oee * x.plannedMin, 0) / plant.machines.reduce((s, x) => s + x.plannedMin, 0);
  const goodParts = plant.machines.reduce((s, x) => s + x.parts - x.rejects, 0);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.max(0, now - last) / 1000;
      last = now;
      setT((v) => {
        const nv = v + dt / 24;
        if (nv >= 1) {
          setPlaying(false);
          return 1;
        }
        return nv;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  const nowH = START_H + t * (END_H - START_H);
  const kNow = Math.min(STEPS - 1, Math.floor(t * (STEPS - 1)));

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 py-6 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-fg-faint">Demo Plant 01 · two shifts, 06:00 to 22:00 · {scenario === "degraded" ? "CNC-04 degrading" : "all machines healthy"}</p>
          <h1 className="mt-1 font-headline text-[34px] font-semibold leading-[1.02] tracking-[-0.03em] text-fg md:text-[44px]">
            Plant OEE today: <span className={plantOee < 0.6 ? "text-[#ff9a72]" : "text-[#6fd39a]"}>{pct(plantOee)}</span>
          </h1>
          <p className="mt-2 max-w-[74ch] text-[14.5px] leading-relaxed text-fg-dim">
            Availability, performance and quality for every machine, worked out from one current clamp on the spindle drive. No PLC, no operator logging. {goodParts.toLocaleString("en-IN")} good parts across the line.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ProvenanceMark kind="simulated" />
          <ProvenanceMark kind="calculated" />
        </div>
      </header>

      {/* machine rings */}
      <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-5">
        {plant.machines.map((x) => (
          <button key={x.id} type="button" onClick={() => setSel(x.id)} aria-pressed={sel === x.id} className={clsx("group rounded-[16px] border p-4 text-left transition-colors", sel === x.id ? "border-white/25 bg-white/[0.06]" : "border-white/[0.07] bg-[#121617] hover:border-white/15")}>
            <div className="flex items-center gap-4">
              <Ring value={x.oee.oee} reduce={!!reduce} />
              <div className="min-w-0">
                <div className="font-headline text-[17px] font-semibold text-fg">{x.name}</div>
                <div className="font-mono text-[10.5px] text-fg-faint">{x.parts - x.rejects} good · {x.kWh.toFixed(0)} kWh</div>
              </div>
            </div>
            <dl className="mt-3 grid grid-cols-3 gap-2">
              {(
                [
                  ["A", x.oee.availability],
                  ["P", x.oee.performance],
                  ["Q", x.oee.quality],
                ] as const
              ).map(([k, v]) => (
                <div key={k}>
                  <dt className="font-mono text-[9.5px] text-fg-faint">{k === "A" ? "Avail." : k === "P" ? "Perf." : "Quality"}</dt>
                  <dd className="mt-0.5 h-1 overflow-hidden rounded-full bg-white/10">
                    <motion.div className="h-full rounded-full bg-paper" initial={{ width: 0 }} animate={{ width: pct(v) }} transition={{ duration: reduce ? 0 : 0.9, ease: [0.2, 0, 0, 1] }} />
                  </dd>
                  <dd className="mt-0.5 font-mono text-[11px] tabular-nums text-fg">{pct(v)}</dd>
                </div>
              ))}
            </dl>
          </button>
        ))}
      </div>

      {/* day ribbon */}
      <section className="mt-8 rounded-[16px] border border-white/[0.07] bg-[#101415] p-4" aria-labelledby="ribbon-h">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="ribbon-h" className="font-headline text-[18px] font-semibold tracking-[-0.01em] text-fg">
            The day, as the clamp saw it
          </h2>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setTruth((v) => !v)} aria-pressed={truth} className={clsx("inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12.5px]", truth ? "bg-paper text-ink" : "border border-white/12 text-fg-dim hover:text-fg")}>
              <Eye size={14} /> Check against truth
            </button>
            <button
              type="button"
              onClick={() => {
                if (t >= 1) setT(0);
                setPlaying((p) => !p);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/12 px-3 text-[12.5px] text-fg hover:bg-white/[0.06]"
              aria-label={playing ? "Pause the replay" : "Replay the day"}
            >
              {playing ? <Pause size={13} weight="fill" /> : <Play size={13} weight="fill" />} {playing ? "Pause" : "Replay the day"}
            </button>
            <span className="w-14 text-right font-mono text-[13px] tabular-nums text-fg">{fmtHour(nowH)}</span>
          </div>
        </div>
        <Ribbon machines={plant.machines} truth={truth} t={t} onSeek={(v) => { setPlaying(false); setT(v); }} sel={sel} />
        <Legend truth={truth} />
      </section>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        {/* current trace */}
        <section className="rounded-[16px] border border-white/[0.07] bg-[#101415] p-4" aria-labelledby="amps-h">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="amps-h" className="font-headline text-[18px] font-semibold tracking-[-0.01em] text-fg">
              {m.name} spindle-drive current
            </h2>
            <span className="font-mono text-[11px] text-fg-faint">
              now {fmtHour(nowH)} · {Math.round(m.amps[kNow] * 100)}% of rated · seen as {["off", "idle", "cutting"][m.seen[kNow]]}
              {truth && ` · truly ${TRUE_STATES[m.truth[kNow]]}`}
            </span>
          </div>
          <Trace m={m} t={t} />
          <p className="mt-2 text-[12.5px] leading-snug text-fg-dim">
            Below 3% of rated load the machine is off; below 30% the spindle is stopped (idle: drives, coolant, hydraulics on); above, it is cutting. Cuts shorter than 20 seconds are treated as idle bursts. A cutting run long enough to be a cycle counts as a part. The
            classifier agrees with the simulated ground truth for <span className="font-mono text-fg">{pct(m.agreement)}</span> of the day.
          </p>
        </section>

        {/* losses waterfall */}
        <section className="rounded-[16px] border border-white/[0.07] bg-[#101415] p-4" aria-labelledby="loss-h">
          <h2 id="loss-h" className="font-headline text-[18px] font-semibold tracking-[-0.01em] text-fg">
            Where {m.name}&apos;s time went
          </h2>
          <p className="mt-1 text-[12.5px] text-fg-faint">The six big losses, in minutes of planned production time ({m.plannedMin.toFixed(0)} min).</p>
          <Waterfall m={m} reduce={!!reduce} />
          <p className="mt-3 text-[12.5px] leading-snug text-fg-dim">
            OEE = availability {pct(m.oee.availability)} × performance {pct(m.oee.performance)} × quality {pct(m.oee.quality)} = <span className="font-semibold text-fg">{pct(m.oee.oee)}</span>. Rejects use the line&apos;s assumed reject rate until the inspection bench logs them.
          </p>
        </section>
      </div>
    </div>
  );
}

function Ring({ value, reduce }: { value: number; reduce: boolean }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  const col = value >= 0.75 ? "#43c47a" : value >= 0.6 ? "#e8c46a" : "#ff8a6b";
  return (
    <svg viewBox="0 0 64 64" className="h-16 w-16 shrink-0" role="img" aria-label={`OEE ${pct(value)}`}>
      <circle cx="32" cy="32" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="6" />
      <motion.circle cx="32" cy="32" r={r} fill="none" stroke={col} strokeWidth="6" strokeLinecap="round" transform="rotate(-90 32 32)" strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - value) }} transition={{ duration: reduce ? 0 : 1.1, ease: [0.2, 0, 0, 1] }} />
      <text x="32" y="37" textAnchor="middle" fill="#e5e1d4" fontSize="15" fontWeight="600" fontFamily="var(--font-geist)">
        {Math.round(value * 100)}
      </text>
    </svg>
  );
}

function Ribbon({ machines, truth, t, onSeek, sel }: { machines: MachineRun[]; truth: boolean; t: number; onSeek: (t: number) => void; sel: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const rowH = truth ? 30 : 22;
  const H = machines.length * (rowH + 8) + 22;
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = cv.clientWidth;
    cv.width = w * dpr;
    cv.height = H * dpr;
    const g = cv.getContext("2d")!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, H);
    const left = 78;
    const pw = w - left - 6;
    const X = (k: number) => left + (k / STEPS) * pw;
    // breaks
    for (const [b, mm] of BREAKS) {
      const k0 = ((b - START_H) * 3600) / STEP_S;
      const k1 = k0 + (mm * 60) / STEP_S;
      g.fillStyle = "rgba(255,255,255,0.035)";
      g.fillRect(X(k0), 0, X(k1) - X(k0), H - 18);
    }
    machines.forEach((m, i) => {
      const y = i * (rowH + 8) + 4;
      g.fillStyle = m.id === sel ? "#e5e1d4" : "#a8a69d";
      g.font = "600 12px var(--font-geist), sans-serif";
      g.fillText(m.name, 4, y + 14);
      const bar = (arr: Uint8Array, colors: (v: number) => string, yy: number, hh: number) => {
        let k = 0;
        while (k < STEPS) {
          let j = k;
          while (j < STEPS && arr[j] === arr[k]) j++;
          g.fillStyle = colors(arr[k]);
          g.fillRect(X(k), yy, Math.max(0.6, X(j) - X(k)), hh);
          k = j;
        }
      };
      if (truth) {
        bar(m.seen, (v) => SEEN_COL[v], y, 13);
        bar(m.truth, (v) => TRUE_COL[TRUE_STATES[v]], y + 15, 13);
      } else bar(m.seen, (v) => SEEN_COL[v], y, rowH - 4);
    });
    // hour ticks
    g.fillStyle = "#7c7c75";
    g.font = "10px var(--font-geist-mono), monospace";
    for (let h = START_H; h <= END_H; h += 2) {
      const x = X(((h - START_H) * 3600) / STEP_S);
      g.fillText(`${String(h).padStart(2, "0")}:00`, Math.min(x, w - 34), H - 4);
    }
    // playhead
    const px = left + t * pw;
    g.fillStyle = "#e5e1d4";
    g.fillRect(px - 1, 0, 2, H - 16);
  }, [machines, truth, t, sel, H, rowH]);
  return (
    <canvas
      ref={ref}
      className="mt-4 block w-full cursor-pointer"
      style={{ height: H }}
      role="img"
      aria-label="State of every machine across the day, as classified from current"
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        onSeek(Math.max(0, Math.min(1, (e.clientX - r.left - 78) / (r.width - 84))));
      }}
    />
  );
}

function Legend({ truth }: { truth: boolean }) {
  const items: [string, string][] = truth
    ? [["#43c47a", "cutting"], ["#a7d79a", "loading"], ["#7fb2ff", "setup"], ["#ffb21e", "micro-stop"], ["#ff5a47", "breakdown"], ["#b98cff", "waiting for material"], ["#7fd6c4", "warm-up"], ["#3a4246", "planned break"]]
    : [["#43c47a", "cutting"], ["#c9a046", "idle"], ["#1b1f21", "off"]];
  return (
    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[10.5px] text-fg-faint">
      {truth && <span className="text-fg-dim">top: seen from current · bottom: ground truth</span>}
      {items.map(([c, l]) => (
        <span key={l} className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-3 rounded-[2px] border border-white/10" style={{ background: c }} />
          {l}
        </span>
      ))}
    </div>
  );
}

function Trace({ m, t }: { m: MachineRun; t: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = cv.clientWidth;
    const h = cv.clientHeight;
    cv.width = w * dpr;
    cv.height = h * dpr;
    const g = cv.getContext("2d")!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    // window: 40 minutes centred on the playhead
    const span = (40 * 60) / STEP_S;
    const c = Math.floor(t * (STEPS - 1));
    const k0 = Math.max(0, Math.min(STEPS - span, c - span / 2));
    const Y = (v: number) => h - 14 - Math.min(1, v / 0.9) * (h - 24);
    for (let k = k0; k < k0 + span; k++) {
      g.fillStyle = ["rgba(0,0,0,0)", "rgba(201,160,70,0.12)", "rgba(67,196,122,0.12)"][m.seen[k]];
      g.fillRect(((k - k0) / span) * w, 0, w / span + 0.5, h - 14);
    }
    g.strokeStyle = "rgba(255,255,255,0.18)";
    g.setLineDash([3, 4]);
    for (const thr of [0.03, 0.3]) {
      g.beginPath();
      g.moveTo(0, Y(thr));
      g.lineTo(w, Y(thr));
      g.stroke();
    }
    g.setLineDash([]);
    g.strokeStyle = "#7fd6c4";
    g.lineWidth = 1.3;
    g.beginPath();
    for (let k = k0; k < k0 + span; k++) {
      const x = ((k - k0) / span) * w;
      if (k === k0) g.moveTo(x, Y(m.amps[k]));
      else g.lineTo(x, Y(m.amps[k]));
    }
    g.stroke();
    const px = ((c - k0) / span) * w;
    g.fillStyle = "#e5e1d4";
    g.fillRect(px - 1, 0, 2, h - 14);
    g.fillStyle = "#7c7c75";
    g.font = "10px var(--font-geist-mono), monospace";
    g.fillText(fmtHour(START_H + (k0 * STEP_S) / 3600), 2, h - 2);
    g.fillText(fmtHour(START_H + ((k0 + span) * STEP_S) / 3600), w - 34, h - 2);
    g.fillText("30%", w - 26, Y(0.3) - 3);
  }, [m, t]);
  return <canvas ref={ref} className="mt-3 block h-[220px] w-full" role="img" aria-label="Spindle current around the playhead with the off and idle thresholds" />;
}

function Waterfall({ m, reduce }: { m: MachineRun; reduce: boolean }) {
  const total = m.plannedMin;
  const starts = m.losses.map((_, i) => m.losses.slice(0, i).reduce((a, l) => a + l.min, 0));
  return (
    <div className="mt-4 flex flex-col gap-2">
      {m.losses.map((l, i) => {
        const x0 = starts[i];
        const good = i === m.losses.length - 1;
        return (
          <div key={l.label}>
            <div className="flex justify-between text-[12.5px]">
              <span className={good ? "text-fg" : "text-fg-dim"}>{l.label}</span>
              <span className="font-mono tabular-nums text-fg">{l.min.toFixed(0)} min</span>
            </div>
            <div className="relative mt-1 h-3 rounded-full bg-white/[0.05]">
              <motion.div className="absolute top-0 h-full rounded-full" style={{ left: `${(x0 / total) * 100}%`, background: LOSS_COL[i] }} initial={{ width: 0 }} animate={{ width: `${(l.min / total) * 100}%` }} transition={{ duration: reduce ? 0 : 0.8, delay: reduce ? 0 : i * 0.08 }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
