"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { ArrowUpRight } from "@phosphor-icons/react";
import { analyze } from "@/lib/engine/analyze";
import { DEGRADED, NORMAL, simulateAxis, simulateSpindle } from "@/lib/engine/sim";
import { simulateLine, DEFAULT_LINE } from "@/lib/engine/flow";
import { istToUtc, sunPosition } from "@/lib/solar";

/* Live mini-instruments for the landing bento. Every number is computed, not decorated. */

function Cell({ className, children, href, label }: { className?: string; children: React.ReactNode; href?: string; label: string }) {
  return (
    <article className={clsx("bento-cell group relative flex flex-col overflow-hidden rounded-[18px] p-5 md:p-6", className)} aria-label={label}>
      {children}
      {href && (
        <Link href={href} className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full border border-white/10 text-fg-dim transition-all duration-500 group-hover:rotate-45 group-hover:border-white/25 group-hover:text-fg" aria-label={`Open ${label}`}>
          <ArrowUpRight size={16} />
        </Link>
      )}
    </article>
  );
}

const Kicker = ({ children }: { children: React.ReactNode }) => <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-fg-faint">{children}</p>;
const Title = ({ children }: { children: React.ReactNode }) => <h3 className="mt-1.5 font-headline text-[22px] font-semibold leading-[1.1] tracking-[-0.015em] text-fg md:text-[26px]">{children}</h3>;

/* ---------------- A: the engine, live ---------------- */
function EngineCell() {
  const [wear, setWear] = useState(0.55);
  const w = useDeferredValue(wear);
  const r = useMemo(() => {
    const p = { ...DEGRADED, backlashUm: NORMAL.backlashUm, bearingWear: w };
    const vib = simulateSpindle(p);
    const a = analyze(p, vib, simulateAxis(p));
    return { a, bpfo: vib.freqs.bpfo };
  }, [w]);
  const spec = r.a.spectra.envSpec;
  const fmax = Math.min(1500, r.bpfo * 4.2);
  const W = 600;
  const H = 210;
  const k1 = Math.min(spec.amp.length - 1, Math.ceil(fmax / spec.df));
  let amax = 0.02;
  for (let k = 2; k < k1; k++) amax = Math.max(amax, spec.amp[k]);
  const pts: string[] = [];
  const step = Math.max(1, Math.floor(k1 / 300));
  for (let k = 1; k < k1; k += step) {
    let m = 0;
    for (let j = k; j < Math.min(k1, k + step); j++) m = Math.max(m, spec.amp[j]);
    pts.push(`${((spec.freq[k] / fmax) * W).toFixed(1)},${(H - 14 - (m / amax) * (H - 34)).toFixed(1)}`);
  }
  const top = r.a.hypotheses[0];
  const flagged = top.strength >= 0.4;
  const z = r.a.z.bpfoEnv;
  return (
    <Cell className="md:col-span-2 md:row-span-2" href="/signals" label="Signal workbench">
      <Kicker>Runs in this page · CNC-04 simulation</Kicker>
      <Title>Wear the bearing. Watch the evidence appear.</Title>
      <div className="relative mt-5 flex-1">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-full max-h-[260px] w-full" role="img" aria-label="Envelope spectrum of the spindle vibration">
          <defs>
            <linearGradient id="envfill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#7fd6c4" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#7fd6c4" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[1, 2, 3, 4].map((n) => (
            <g key={n}>
              <line x1={(n * r.bpfo * W) / fmax} x2={(n * r.bpfo * W) / fmax} y1={8} y2={H - 14} stroke="#c9a46a" strokeOpacity={0.45} strokeDasharray="3 4" />
              <text x={(n * r.bpfo * W) / fmax + 4} y={18} fill="#c9a46a" fontSize="11" fontFamily="var(--font-geist-mono)">
                {n === 1 ? "BPFO" : `${n}x`}
              </text>
            </g>
          ))}
          <polygon points={`0,${H - 14} ${pts.join(" ")} ${W},${H - 14}`} fill="url(#envfill)" />
          <polyline points={pts.join(" ")} fill="none" stroke="#7fd6c4" strokeWidth={1.6} />
          <line x1={0} x2={W} y1={H - 14} y2={H - 14} stroke="rgba(255,255,255,0.12)" />
          <text x={0} y={H - 1} fill="#7c7c75" fontSize="10.5" fontFamily="var(--font-geist-mono)">
            0 Hz
          </text>
          <text x={W} y={H - 1} textAnchor="end" fill="#7c7c75" fontSize="10.5" fontFamily="var(--font-geist-mono)">
            {Math.round(fmax)} Hz
          </text>
        </svg>
      </div>
      <div className="mt-4 grid grid-cols-[1fr_auto] items-end gap-6">
        <div>
          <div className="flex items-baseline justify-between">
            <label htmlFor="bento-wear" className="font-mono text-[10.5px] uppercase text-fg-faint">
              Outer-race wear
            </label>
            <span className="font-mono text-[13px] tabular-nums text-fg">{Math.round(wear * 100)}%</span>
          </div>
          <input id="bento-wear" type="range" min={0} max={1} step={0.01} value={wear} onChange={(e) => setWear(Number(e.target.value))} className="machined mt-1" style={{ ["--p" as string]: `${wear * 100}%` }} />
        </div>
        <div className="text-right">
          <div className={clsx("font-headline text-[34px] font-semibold leading-none tabular-nums tracking-[-0.02em]", flagged ? "text-[#ff8a6b]" : "text-fg")}>
            {!Number.isFinite(z) ? "n/a" : z > 99 ? "over 99σ" : `${z > 0 ? "+" : ""}${z.toFixed(1)}σ`}
          </div>
          <div className="mt-1 font-mono text-[10.5px] uppercase text-fg-faint">{flagged ? "Bearing hypothesis raised" : "Inside its own baseline"}</div>
        </div>
      </div>
    </Cell>
  );
}

/* ---------------- B: a streaming scope ---------------- */
function ScopeCell() {
  const ref = useRef<HTMLCanvasElement>(null);
  const data = useMemo(() => simulateSpindle(DEGRADED).x, []);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const g = cv.getContext("2d")!;
    let raf = 0;
    let head = 0;
    let last = performance.now();
    const draw = (now: number) => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = cv.clientWidth;
      const h = cv.clientHeight;
      if (cv.width !== w * dpr) {
        cv.width = w * dpr;
        cv.height = h * dpr;
      }
      head = (head + (Math.max(0, now - last) / 1000) * 12800 * 0.25) % data.length;
      last = now;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      g.strokeStyle = "rgba(255,255,255,0.06)";
      for (let i = 1; i < 10; i++) {
        g.beginPath();
        g.moveTo((i / 10) * w, 0);
        g.lineTo((i / 10) * w, h);
        g.stroke();
      }
      g.beginPath();
      g.moveTo(0, h / 2);
      g.lineTo(w, h / 2);
      g.stroke();
      const span = 1280;
      g.strokeStyle = "#7fd6c4";
      g.lineWidth = 1.3;
      g.beginPath();
      for (let k = 0; k < span; k += 2) {
        const v = data[(Math.floor(head) + k) % data.length];
        const x = (k / span) * w;
        const y = h / 2 - v * h * 0.42;
        if (k === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [data]);
  return (
    <Cell className="md:col-span-2" href="/live" label="Live console">
      <Kicker>Oscilloscope · 12.8 kHz · quarter speed</Kicker>
      <Title>Impacts every 1.26 ms. That is the spall talking.</Title>
      <canvas ref={ref} className="mt-4 h-[120px] w-full flex-1" aria-hidden />
    </Cell>
  );
}

/* ---------------- C: owner approval ---------------- */
function OwnerCell() {
  return (
    <Cell href="/owner" label="Owner phone">
      <Kicker>Owner phone · EN / हिं</Kicker>
      <Title>मंज़ूर करें. One tear.</Title>
      <div className="relative mx-auto mt-4 w-[150px] flex-1">
        <div className="mat-paper relative rounded-[3px] px-3 pb-2 pt-6 text-ink shadow-[0_14px_30px_-12px_rgba(0,0,0,0.8)] transition-transform duration-700 group-hover:-rotate-2">
          <span className="absolute left-1/2 top-2 h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-[radial-gradient(circle,#1c1f20_35%,#b99b70_40%)]" />
          <div className="stamped -mx-3 bg-[#db8d69] py-1.5 text-center font-display text-[15px] font-bold uppercase tracking-[0.08em]">Attention</div>
          <div className="mt-2 font-display text-[13px] font-semibold uppercase">CNC-04</div>
          <div className="text-[11px] leading-tight text-ink-soft">Front spindle bearing</div>
          <div className="mt-2 border-t-2 border-dashed border-ink/40 pt-1.5 font-mono text-[9px] uppercase transition-all duration-700 group-hover:translate-y-6 group-hover:rotate-6 group-hover:opacity-0">Owner stub · pull</div>
        </div>
      </div>
    </Cell>
  );
}

/* ---------------- D: live server sync ---------------- */
function SyncCell() {
  const [h, setH] = useState<{ ok: boolean; store: string; latencyMs: number; version: number } | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/health", { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => alive && setH(d))
        .catch(() => alive && setErr(true));
    load();
    const id = window.setInterval(load, 5000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, []);
  return (
    <Cell label="Plant server">
      <Kicker>Plant server · live</Kicker>
      <Title>Every device, one record.</Title>
      <div className="mt-auto pt-4">
        <div className="flex items-center gap-2">
          <span className={clsx("relative inline-flex h-2.5 w-2.5 rounded-full", err ? "bg-stop" : "bg-[#43c47a]")}>
            {!err && <span className="absolute inset-0 animate-ping rounded-full bg-[#43c47a] opacity-60" />}
          </span>
          <span className="font-mono text-[12px] text-fg">{err ? "unreachable" : h ? `${h.store === "postgres" ? "Postgres" : "server memory"}` : "connecting"}</span>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-2 font-mono text-[11px]">
          <div>
            <dt className="text-fg-faint">latency</dt>
            <dd className="text-[18px] tabular-nums text-fg">{h ? `${h.latencyMs} ms` : "n/a"}</dd>
          </div>
          <div>
            <dt className="text-fg-faint">version</dt>
            <dd className="text-[18px] tabular-nums text-fg">{h ? h.version : "n/a"}</dd>
          </div>
        </dl>
      </div>
    </Cell>
  );
}

/* ---------------- E: line flow ---------------- */
function FlowCell() {
  const r = useMemo(() => simulateLine({ stations: DEFAULT_LINE, hours: 8, seed: 3 }), []);
  const [k, setK] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setK((v) => (v + 1) % r.snaps.length), 90);
    return () => window.clearInterval(id);
  }, [r.snaps.length]);
  const s = r.snaps[k];
  const col = { busy: "#43c47a", starved: "#4b5254", blocked: "#c9a46a", down: "#ff6b55" } as const;
  return (
    <Cell className="md:col-span-2" href="/flow" label="Line flow simulator">
      <Kicker>Discrete-event model · one shift</Kicker>
      <Title>The mill sets the pace. Speed anything else up and nothing changes.</Title>
      <div className="mt-5 flex items-center gap-1.5">
        {DEFAULT_LINE.map((st, i) => (
          <div key={st.id} className="flex flex-1 items-center gap-1.5">
            {i > 0 && (
              <div className="flex w-8 flex-wrap gap-[2px]">
                {Array.from({ length: Math.min(8, s.buffers[i]) }, (_, b) => (
                  <span key={b} className="h-1.5 w-1.5 rounded-[1px] bg-paper/80" />
                ))}
              </div>
            )}
            <div className={clsx("flex-1 rounded-[8px] border px-2 py-2 transition-colors duration-300", st.id === "mill" ? "border-[#ff8a6b]/50" : "border-white/10")} style={{ background: `${col[s.state[i]]}22` }}>
              <div className="truncate text-[11.5px] font-medium text-fg">{st.name}</div>
              <div className="font-mono text-[9.5px] uppercase" style={{ color: col[s.state[i]] }}>
                {s.state[i]}
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 flex items-baseline justify-between font-mono text-[11px] text-fg-faint">
        <span>{Math.floor(s.t / 3600)} h {String(Math.floor((s.t % 3600) / 60)).padStart(2, "0")} m into the shift</span>
        <span className="text-[16px] tabular-nums text-fg">{s.out} parts out</span>
      </div>
    </Cell>
  );
}

/* ---------------- F: a solar day over Indore ---------------- */
function SolarCell() {
  const curve = useMemo(
    () =>
      Array.from({ length: 97 }, (_, i) => {
        const min = 300 + i * 9;
        const s = sunPosition(istToUtc(2026, 80, min), 22.75, 75.85);
        return { min, alt: s.altitude, kw: Math.max(0, Math.sin((Math.max(0, s.altitude) * Math.PI) / 180)) * 11.6 };
      }),
    [],
  );
  const [i, setI] = useState(40);
  useEffect(() => {
    const id = window.setInterval(() => setI((v) => (v + 1) % curve.length), 140);
    return () => window.clearInterval(id);
  }, [curve.length]);
  const W = 560;
  const H = 120;
  const path = curve.map((c, j) => `${j ? "L" : "M"}${((j / (curve.length - 1)) * W).toFixed(1)} ${(H - 6 - (c.kw / 12) * (H - 20)).toFixed(1)}`).join(" ");
  const c = curve[i];
  const sx = (i / (curve.length - 1)) * W;
  const sy = H - 6 - (Math.max(0, c.alt) / 70) * (H - 20);
  return (
    <Cell className="md:col-span-2" href="/twins/pv-roof" label="Rooftop PV twin">
      <Kicker>Sun path · Sanwer Road, Indore · 21 March</Kicker>
      <Title>13.2 kWp on the roof, tracked against the real sun.</Title>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-4 h-[120px] w-full" role="img" aria-label="Expected array output through the day">
        <path d={`${path} L${W} ${H - 6} L0 ${H - 6} Z`} fill="rgba(201,164,106,0.14)" />
        <path d={path} fill="none" stroke="#c9a46a" strokeWidth={1.6} />
        <circle cx={sx} cy={sy} r={7} fill="#ffcf7a" />
        <line x1={sx} x2={sx} y1={sy} y2={H - 6} stroke="#ffcf7a" strokeOpacity={0.4} strokeDasharray="2 3" />
      </svg>
      <div className="mt-2 flex justify-between font-mono text-[11px] text-fg-faint">
        <span>
          {String(Math.floor(c.min / 60)).padStart(2, "0")}:{String(c.min % 60).padStart(2, "0")} IST · sun {c.alt.toFixed(0)}°
        </span>
        <span className="text-[16px] tabular-nums text-fg">{c.kw.toFixed(1)} kW</span>
      </div>
    </Cell>
  );
}

/** Gapless 4 x 3 bento: A(2x2) B(2x1) / C D / E(2x1) F(2x1), grid-flow-dense. */
export function Bento() {
  return (
    <div className="grid grid-flow-dense grid-cols-1 gap-4 md:grid-cols-4 md:grid-rows-[repeat(3,minmax(250px,auto))]">
      <EngineCell />
      <ScopeCell />
      <OwnerCell />
      <SyncCell />
      <FlowCell />
      <SolarCell />
    </div>
  );
}
