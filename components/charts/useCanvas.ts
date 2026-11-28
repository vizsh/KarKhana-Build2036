"use client";

import { useEffect, useRef, useState } from "react";

/** Canvas sized to its container at device pixel ratio. Returns ref + CSS size. */
export function useCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0, dpr: 1 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(e.contentRect.width));
      const h = Math.max(1, Math.round(e.contentRect.height));
      el.width = w * dpr;
      el.height = h * dpr;
      setSize({ w, h, dpr });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, ...size };
}

export const C = {
  bg: "#1f2324",
  grid: "rgba(229,225,212,0.07)",
  axis: "rgba(229,225,212,0.28)",
  text: "#a8a69d",
  faint: "#7c7c75",
  trace: "#b9d0cb",
  trace2: "#e5e1d4",
  ok: "#9aae90",
  warn: "#db8d69",
  fault: "#c46b5a",
  brass: "#b99b70",
};

export const MONO = "10px var(--font-geist-mono), ui-monospace, monospace";

/** Nice tick step for a range. */
export function niceStep(range: number, target = 5) {
  const raw = range / target;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const m = raw / p;
  return (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p;
}

/** Min/max decimation so dense signals render honestly at any width. */
export function minmax(data: ArrayLike<number>, i0: number, i1: number, buckets: number) {
  const out: [number, number][] = [];
  const n = Math.max(1, i1 - i0);
  const per = n / buckets;
  for (let b = 0; b < buckets; b++) {
    const s = Math.floor(i0 + b * per);
    const e = Math.min(i1, Math.floor(i0 + (b + 1) * per) + 1);
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = s; i < e; i++) {
      const v = data[i];
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    if (lo !== Infinity) out.push([lo, hi]);
  }
  return out;
}
