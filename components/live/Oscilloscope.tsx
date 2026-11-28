"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Pause, Play } from "@phosphor-icons/react";
import { useCanvas, C, MONO } from "@/components/charts/useCanvas";

const TIMEBASE = [1, 2, 5, 10, 20] as const; // ms per division
const GAIN = [0.05, 0.1, 0.2, 0.5, 1] as const; // units per division
const DIVX = 10;
const DIVY = 8;

/**
 * A streaming oscilloscope. Replays a recorded or simulated signal in real time (the read
 * head advances at the true sample rate), with edge triggering, timebase and gain.
 * Drawing happens in a rAF loop on a canvas; React only renders the controls.
 */
export function Oscilloscope({ data, fs, unit, label }: { data: Float64Array; fs: number; unit: string; label: string }) {
  const { ref, w, h, dpr } = useCanvas();
  const [run, setRun] = useState(true);
  const [tb, setTb] = useState<(typeof TIMEBASE)[number]>(5);
  const [gain, setGain] = useState<(typeof GAIN)[number]>(unit === "A" ? 1 : 0.2);
  const [trig, setTrig] = useState(true);
  const [level, setLevel] = useState(0.1);
  const [readout, setReadout] = useState({ vpp: 0, rms: 0, freq: 0, triggered: false });
  const head = useRef(0);
  const state = useRef({ run, tb, gain, trig, level });
  useEffect(() => {
    state.current = { run, tb, gain, trig, level };
  }, [run, tb, gain, trig, level]);

  useEffect(() => {
    const cv = ref.current;
    if (!cv || !w || !h) return;
    const g = cv.getContext("2d")!;
    let raf = 0;
    let last = performance.now();
    let lastReadout = 0;
    const draw = (now: number) => {
      const st = state.current;
      const dt = Math.min(0.1, Math.max(0, now - last) / 1000);
      last = now;
      if (st.run) head.current = (head.current + dt * fs) % data.length;

      const span = Math.round(((st.tb * DIVX) / 1000) * fs); // samples across the screen
      let start = Math.floor(head.current) - span;
      let triggered = false;
      if (st.trig) {
        // search back from the head for a rising crossing of the level
        for (let i = Math.floor(head.current) - span; i > Math.floor(head.current) - span - Math.min(data.length / 2, fs * 0.05); i--) {
          const a = data[(i - 1 + data.length) % data.length];
          const b = data[(i + data.length) % data.length];
          if (a < st.level && b >= st.level) {
            start = i - Math.floor(span * 0.1);
            triggered = true;
            break;
          }
        }
      }

      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = "#151819";
      g.fillRect(0, 0, w, h);
      // graticule
      g.strokeStyle = C.grid;
      g.lineWidth = 1;
      for (let i = 1; i < DIVX; i++) {
        const x = Math.round((i / DIVX) * w) + 0.5;
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x, h);
        g.stroke();
      }
      for (let j = 1; j < DIVY; j++) {
        const y = Math.round((j / DIVY) * h) + 0.5;
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(w, y);
        g.stroke();
      }
      g.strokeStyle = C.axis;
      g.beginPath();
      g.moveTo(0, h / 2 + 0.5);
      g.lineTo(w, h / 2 + 0.5);
      g.moveTo(w / 2 + 0.5, 0);
      g.lineTo(w / 2 + 0.5, h);
      g.stroke();
      // ticks on the centre lines
      g.beginPath();
      for (let i = 0; i <= DIVX * 5; i++) {
        const x = (i / (DIVX * 5)) * w;
        g.moveTo(x, h / 2 - 3);
        g.lineTo(x, h / 2 + 3);
      }
      for (let j = 0; j <= DIVY * 5; j++) {
        const y = (j / (DIVY * 5)) * h;
        g.moveTo(w / 2 - 3, y);
        g.lineTo(w / 2 + 3, y);
      }
      g.stroke();

      // trace
      const Y = (v: number) => h / 2 - (v / (st.gain * DIVY)) * h;
      g.strokeStyle = C.trace;
      g.lineWidth = 1.4;
      g.beginPath();
      let lo = Infinity;
      let hi = -Infinity;
      let ss = 0;
      let crossings = 0;
      let prev = 0;
      const step = Math.max(1, span / (w * 2));
      let first = true;
      for (let k = 0; k < span; k += step) {
        const i = Math.floor(start + k);
        const v = data[((i % data.length) + data.length) % data.length];
        if (v < lo) lo = v;
        if (v > hi) hi = v;
        ss += v * v;
        if (!first && prev < 0 && v >= 0) crossings++;
        prev = v;
        const x = (k / span) * w;
        if (first) {
          g.moveTo(x, Y(v));
          first = false;
        } else g.lineTo(x, Y(v));
      }
      g.stroke();

      // trigger level marker
      if (st.trig) {
        g.fillStyle = C.brass;
        const y = Y(st.level);
        g.beginPath();
        g.moveTo(w - 1, y);
        g.lineTo(w - 9, y - 5);
        g.lineTo(w - 9, y + 5);
        g.fill();
      }
      g.font = MONO;
      g.fillStyle = C.faint;
      g.fillText(`${st.tb} ms/div`, 8, h - 8);
      g.fillText(`${st.gain} ${unit}/div`, 8, 14);
      if (!st.run) {
        g.fillStyle = C.brass;
        g.fillText("STOPPED", w - 64, 14);
      }

      if (now - lastReadout > 250) {
        lastReadout = now;
        const n = Math.ceil(span / step);
        const secs = span / fs;
        setReadout({ vpp: hi - lo, rms: Math.sqrt(ss / Math.max(1, n)), freq: crossings / secs, triggered });
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [ref, w, h, dpr, data, fs, unit]);

  return (
    <div className="instrument flex flex-col rounded-[2px]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)] px-3 py-2">
        <span className="font-mono text-[11px] text-fg-dim">{label}</span>
        <div className="flex items-center gap-4 font-mono text-[11px] tabular-nums text-fg">
          <span>
            <span className="text-fg-faint">Vpp </span>
            {readout.vpp.toFixed(3)} {unit}
          </span>
          <span>
            <span className="text-fg-faint">RMS </span>
            {readout.rms.toFixed(3)} {unit}
          </span>
          <span>
            <span className="text-fg-faint">f≈ </span>
            {readout.freq >= 1 ? `${readout.freq.toFixed(0)} Hz` : "n/a"}
          </span>
          <span className={clsx(trig ? (readout.triggered ? "text-ok" : "text-inspect") : "text-fg-faint")}>{trig ? (readout.triggered ? "TRIG'D" : "AUTO") : "FREE RUN"}</span>
        </div>
      </div>
      <canvas ref={ref} className="block h-[300px] w-full md:h-[360px]" role="img" aria-label={`Oscilloscope trace of ${label}`} />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-[var(--rule)] px-3 py-3">
        <button type="button" onClick={() => setRun((r) => !r)} aria-pressed={!run} className="inline-flex h-8 items-center gap-1.5 rounded-[1px] border border-[var(--rule)] px-3 font-mono text-[11px] uppercase text-fg hover:bg-graphite-3">
          {run ? <Pause size={13} /> : <Play size={13} />} {run ? "Stop" : "Run"}
        </button>
        <Seg label="Time/div" values={TIMEBASE} value={tb} onChange={setTb} fmt={(v) => `${v} ms`} />
        <Seg label={`${unit}/div`} values={GAIN} value={gain} onChange={setGain} fmt={(v) => String(v)} />
        <label className="inline-flex items-center gap-2 font-mono text-[11px] uppercase text-fg-dim">
          <input type="checkbox" checked={trig} onChange={(e) => setTrig(e.target.checked)} className="accent-[var(--brass)]" />
          Trigger
        </label>
        <label className={clsx("inline-flex items-center gap-2 font-mono text-[11px] text-fg-dim", !trig && "opacity-40")}>
          Level
          <input type="range" min={-1} max={1} step={0.01} value={level} disabled={!trig} onChange={(e) => setLevel(Number(e.target.value))} className="machined w-28" style={{ ["--p" as string]: `${((level + 1) / 2) * 100}%` }} />
          <span className="w-12 tabular-nums text-fg">{level.toFixed(2)}</span>
        </label>
      </div>
    </div>
  );
}

function Seg<T extends number>({ label, values, value, onChange, fmt }: { label: string; values: readonly T[]; value: T; onChange: (v: T) => void; fmt: (v: T) => string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex items-center gap-2">
      <span className="font-mono text-[10.5px] uppercase text-fg-faint">{label}</span>
      <div className="flex rounded-[1px] border border-[var(--rule)]">
        {values.map((v) => (
          <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)} className={clsx("h-7 px-2 font-mono text-[11px] tabular-nums", v === value ? "bg-paper text-ink" : "text-fg-dim hover:text-fg")}>
            {fmt(v)}
          </button>
        ))}
      </div>
    </div>
  );
}
