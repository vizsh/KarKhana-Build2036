"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { C, MONO, minmax, niceStep, useCanvas } from "./useCanvas";
import { timeFeatures } from "@/lib/engine/dsp";

type Marker = { t: number; label?: string; color?: string };

/**
 * Time-domain waveform with wheel zoom, drag pan, shift-drag range selection and hover readout.
 * Rendering uses min/max decimation so peaks are never lost at low zoom.
 */
export function Waveform({
  data,
  fs,
  unit = "g",
  height = 180,
  markers = [],
  onSelectRange,
  selection,
  initialSpan,
  color = C.trace,
  label,
}: {
  data: ArrayLike<number>;
  fs: number;
  unit?: string;
  height?: number;
  markers?: Marker[];
  onSelectRange?: (r: [number, number] | null) => void;
  selection?: [number, number] | null;
  initialSpan?: number;
  color?: string;
  label?: string;
}) {
  const { ref, w, h, dpr } = useCanvas();
  const dur = data.length / fs;
  const [view, setView] = useState<[number, number]>([0, initialSpan ? Math.min(initialSpan, dur) : dur]);
  const [hover, setHover] = useState<{ x: number; t: number; v: number } | null>(null);
  const drag = useRef<{ x0: number; v0: [number, number]; mode: "pan" | "select"; t0: number } | null>(null);
  const [sel, setSel] = useState<[number, number] | null>(null);
  const activeSel = selection ?? sel;

  // reset the view when the signal length changes
  const [prevDur, setPrevDur] = useState(dur);
  if (prevDur !== dur) {
    setPrevDur(dur);
    setView([0, initialSpan ? Math.min(initialSpan, dur) : dur]);
  }

  const stats = useMemo(() => {
    const i0 = Math.max(0, Math.floor(view[0] * fs));
    const i1 = Math.min(data.length, Math.ceil(view[1] * fs));
    const slice = Array.prototype.slice.call(data, i0, i1) as number[];
    return slice.length ? timeFeatures(slice) : null;
  }, [data, fs, view]);

  useEffect(() => {
    const cv = ref.current;
    if (!cv || !w) return;
    const g = cv.getContext("2d")!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const padL = 44;
    const padB = 18;
    const pw = w - padL - 8;
    const ph = h - padB - 6;
    const i0 = Math.max(0, Math.floor(view[0] * fs));
    const i1 = Math.min(data.length, Math.ceil(view[1] * fs));
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = i0; i < i1; i++) {
      if (data[i] < lo) lo = data[i];
      if (data[i] > hi) hi = data[i];
    }
    const span = Math.max(1e-9, hi - lo);
    lo -= span * 0.08;
    hi += span * 0.08;
    const X = (t: number) => padL + ((t - view[0]) / (view[1] - view[0])) * pw;
    const Y = (v: number) => 6 + (1 - (v - lo) / (hi - lo)) * ph;

    // grid + ticks
    g.font = MONO;
    g.fillStyle = C.faint;
    g.strokeStyle = C.grid;
    g.lineWidth = 1;
    const ts = niceStep(view[1] - view[0], 6);
    for (let t = Math.ceil(view[0] / ts) * ts; t <= view[1]; t += ts) {
      const x = Math.round(X(t)) + 0.5;
      g.beginPath();
      g.moveTo(x, 6);
      g.lineTo(x, 6 + ph);
      g.stroke();
      g.fillText(ts < 0.01 ? `${(t * 1000).toFixed(1)} ms` : `${t.toFixed(ts < 0.1 ? 2 : 1)} s`, x + 3, h - 5);
    }
    const vs = niceStep(hi - lo, 4);
    for (let v = Math.ceil(lo / vs) * vs; v <= hi; v += vs) {
      const y = Math.round(Y(v)) + 0.5;
      g.beginPath();
      g.moveTo(padL, y);
      g.lineTo(padL + pw, y);
      g.stroke();
      g.fillText(Math.abs(v) < 1e-9 ? "0" : v.toFixed(vs < 0.1 ? 2 : 1), 2, y + 3);
    }

    // selection
    if (activeSel) {
      g.fillStyle = "rgba(185,208,203,0.10)";
      g.fillRect(X(activeSel[0]), 6, X(activeSel[1]) - X(activeSel[0]), ph);
    }

    // trace
    g.strokeStyle = color;
    g.lineWidth = 1;
    const n = i1 - i0;
    g.beginPath();
    if (n > pw * 2) {
      const mm = minmax(data, i0, i1, Math.floor(pw));
      mm.forEach(([a, b], k) => {
        const x = padL + k + 0.5;
        g.moveTo(x, Y(a));
        g.lineTo(x, Y(b) - 0.5);
      });
    } else {
      for (let i = i0; i < i1; i++) {
        const x = X(i / fs);
        const y = Y(data[i]);
        if (i === i0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
    }
    g.stroke();

    // markers
    for (const m of markers) {
      if (m.t < view[0] || m.t > view[1]) continue;
      const x = Math.round(X(m.t)) + 0.5;
      g.strokeStyle = m.color ?? C.brass;
      g.setLineDash([2, 3]);
      g.beginPath();
      g.moveTo(x, 6);
      g.lineTo(x, 6 + ph);
      g.stroke();
      g.setLineDash([]);
      if (m.label) {
        g.fillStyle = m.color ?? C.brass;
        g.fillText(m.label, x + 3, 16);
      }
    }

    // hover
    if (hover) {
      g.strokeStyle = C.axis;
      g.beginPath();
      g.moveTo(hover.x + 0.5, 6);
      g.lineTo(hover.x + 0.5, 6 + ph);
      g.stroke();
    }
  }, [ref, w, h, dpr, data, fs, view, markers, hover, activeSel, color]);

  const toT = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect();
    const pw = r.width - 52;
    return view[0] + ((clientX - r.left - 44) / pw) * (view[1] - view[0]);
  };

  return (
    <figure className="relative select-none" aria-label={label ?? "Waveform"}>
      <div className="mb-1 flex items-baseline justify-between gap-3 font-mono text-[10.5px] text-fg-dim">
        <span>{label}</span>
        {stats && (
          <span className="tabular-nums">
            RMS {stats.rms.toFixed(3)} {unit} · Peak {stats.peak.toFixed(3)} {unit} · {(view[1] - view[0]).toFixed(3)} s
          </span>
        )}
      </div>
      <canvas
        ref={ref}
        style={{ height, width: "100%" }}
        className="block cursor-crosshair touch-none bg-[#1b1f20]"
        onWheel={(e) => {
          const t = toT(e.clientX);
          const k = e.deltaY > 0 ? 1.25 : 0.8;
          const a = Math.max(0, t - (t - view[0]) * k);
          const b = Math.min(dur, t + (view[1] - t) * k);
          if (b - a > 40 / fs) setView([a, b]);
        }}
        onPointerDown={(e) => {
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
          drag.current = { x0: e.clientX, v0: view, mode: e.shiftKey ? "select" : "pan", t0: toT(e.clientX) };
        }}
        onPointerMove={(e) => {
          const t = toT(e.clientX);
          const i = Math.max(0, Math.min(data.length - 1, Math.round(t * fs)));
          const r = ref.current!.getBoundingClientRect();
          setHover({ x: e.clientX - r.left, t, v: data[i] });
          const d = drag.current;
          if (!d) return;
          if (d.mode === "pan") {
            const dt = ((d.x0 - e.clientX) / (r.width - 52)) * (d.v0[1] - d.v0[0]);
            const span = d.v0[1] - d.v0[0];
            const a = Math.max(0, Math.min(dur - span, d.v0[0] + dt));
            setView([a, a + span]);
          } else {
            setSel([Math.min(d.t0, t), Math.max(d.t0, t)]);
          }
        }}
        onPointerUp={() => {
          const d = drag.current;
          drag.current = null;
          if (d?.mode === "select" && sel) onSelectRange?.(sel);
        }}
        onPointerLeave={() => setHover(null)}
        onDoubleClick={() => {
          setView([0, dur]);
          setSel(null);
          onSelectRange?.(null);
        }}
      />
      {hover && (
        <div className="pointer-events-none absolute top-6 rounded-[1px] bg-graphite/90 px-1.5 py-0.5 font-mono text-[10px] text-fg" style={{ left: Math.min(hover.x + 8, (w || 300) - 120) }}>
          {hover.t.toFixed(4)} s · {hover.v.toFixed(3)} {unit}
        </div>
      )}
      <figcaption className="sr-only">Wheel to zoom, drag to pan, shift-drag to select a range, double-click to reset.</figcaption>
    </figure>
  );
}
