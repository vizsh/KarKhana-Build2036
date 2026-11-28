"use client";

import { useMemo, useRef, useState } from "react";
import { findPeaks, type Spectrum as Spec } from "@/lib/engine/dsp";
import { niceStep } from "./useCanvas";

export type FreqMarker = { f: number; label: string; tone?: "brass" | "warn" | "signal" | "faint" };

const tone = { brass: "#b99b70", warn: "#db8d69", signal: "#b9d0cb", faint: "#7c7c75" };

/**
 * Amplitude spectrum as SVG so frequency markers and peaks are real, clickable elements.
 * Clicking anywhere snaps to the nearest detected peak and reports its frequency.
 */
export function Spectrum({
  spec,
  fmin = 0,
  fmax,
  markers = [],
  selectedHz,
  onPick,
  height = 190,
  unit = "g",
  title,
  ruleId,
}: {
  spec: Spec;
  fmin?: number;
  fmax: number;
  markers?: FreqMarker[];
  selectedHz?: number | null;
  onPick?: (hz: number, amp: number) => void;
  height?: number;
  unit?: string;
  title?: string;
  /** data-rule id placed on the selected-peak marker for the ruling layer */
  ruleId?: string;
}) {
  const W = 640;
  const H = height;
  const padL = 44;
  const padB = 20;
  const pw = W - padL - 10;
  const ph = H - padB - 8;
  const svg = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<{ f: number; a: number } | null>(null);

  const { pts, amax, peaks } = useMemo(() => {
    const k0 = Math.max(1, Math.floor(fmin / spec.df));
    const k1 = Math.min(spec.amp.length - 1, Math.ceil(fmax / spec.df));
    const buckets = 900;
    const per = Math.max(1, (k1 - k0) / buckets);
    const out: [number, number][] = [];
    let amax = 0;
    for (let b = 0; b * per + k0 < k1; b++) {
      const s = Math.floor(k0 + b * per);
      const e = Math.min(k1, Math.floor(k0 + (b + 1) * per));
      let best = 0;
      let bk = s;
      for (let k = s; k <= e; k++) {
        if (spec.amp[k] > best) {
          best = spec.amp[k];
          bk = k;
        }
      }
      out.push([spec.freq[bk], best]);
      amax = Math.max(amax, best);
    }
    return { pts: out, amax: amax || 1, peaks: findPeaks(spec, { fmin: Math.max(fmin, spec.df * 2), fmax, count: 14, minRel: 0.04 }) };
  }, [spec, fmin, fmax]);

  const X = (f: number) => padL + ((f - fmin) / (fmax - fmin)) * pw;
  const Y = (a: number) => 8 + (1 - a / (amax * 1.12)) * ph;
  const path = pts.map(([f, a], i) => `${i ? "L" : "M"}${X(f).toFixed(1)} ${Y(a).toFixed(1)}`).join("");
  const fs = niceStep(fmax - fmin, 7);
  const as = niceStep(amax * 1.12, 4);

  const pick = (clientX: number) => {
    const r = svg.current!.getBoundingClientRect();
    const f = fmin + (((clientX - r.left) * (W / r.width) - padL) / pw) * (fmax - fmin);
    if (!peaks.length) return;
    const best = peaks.reduce((a, b) => (Math.abs(b.freq - f) < Math.abs(a.freq - f) ? b : a));
    onPick?.(best.freq, best.amp);
  };

  return (
    <figure className="select-none">
      {title && <figcaption className="mb-1 font-mono text-[10.5px] text-fg-dim">{title}</figcaption>}
      <svg
        ref={svg}
        viewBox={`0 0 ${W} ${H}`}
        className="block w-full cursor-crosshair bg-[#1b1f20]"
        role="img"
        aria-label={title ?? "Spectrum"}
        onClick={(e) => pick(e.clientX)}
        onMouseMove={(e) => {
          const r = svg.current!.getBoundingClientRect();
          const f = fmin + (((e.clientX - r.left) * (W / r.width) - padL) / pw) * (fmax - fmin);
          const k = Math.round(f / spec.df);
          setHover(k > 0 && k < spec.amp.length ? { f, a: spec.amp[k] } : null);
        }}
        onMouseLeave={() => setHover(null)}
      >
        {/* grid */}
        {Array.from({ length: Math.floor((fmax - fmin) / fs) + 1 }, (_, i) => fmin + i * fs).map((f) => (
          <g key={f}>
            <line x1={X(f)} x2={X(f)} y1={8} y2={8 + ph} stroke="rgba(229,225,212,0.07)" />
            <text x={X(f) + 3} y={H - 6} fill="#7c7c75" fontSize="10" fontFamily="var(--font-geist-mono)">
              {f >= 1000 ? `${(f / 1000).toFixed(f % 1000 ? 1 : 0)}k` : f}
            </text>
          </g>
        ))}
        {Array.from({ length: Math.floor((amax * 1.12) / as) + 1 }, (_, i) => i * as).map((a) => (
          <g key={a}>
            <line x1={padL} x2={padL + pw} y1={Y(a)} y2={Y(a)} stroke="rgba(229,225,212,0.07)" />
            <text x={2} y={Y(a) + 3} fill="#7c7c75" fontSize="10" fontFamily="var(--font-geist-mono)">
              {a === 0 ? "0" : a < 0.01 ? a.toExponential(0) : a.toFixed(as < 0.1 ? 2 : 1)}
            </text>
          </g>
        ))}
        <text x={W - 10} y={H - 6} textAnchor="end" fill="#7c7c75" fontSize="10" fontFamily="var(--font-geist-mono)">
          Hz
        </text>

        {/* reference markers */}
        {markers
          .filter((m) => m.f >= fmin && m.f <= fmax)
          .map((m) => (
            <g key={m.label + m.f}>
              <line x1={X(m.f)} x2={X(m.f)} y1={14} y2={8 + ph} stroke={tone[m.tone ?? "brass"]} strokeDasharray="2 3" />
              <text x={X(m.f) + 3} y={20} fill={tone[m.tone ?? "brass"]} fontSize="10" fontFamily="var(--font-geist-mono)">
                {m.label}
              </text>
            </g>
          ))}

        <path d={path} fill="none" stroke="#b9d0cb" strokeWidth={1} vectorEffect="non-scaling-stroke" />

        {/* detected peaks: clickable */}
        {peaks.map((p) => (
          <rect
            key={p.k}
            x={X(p.freq) - 3}
            y={Y(p.amp) - 3}
            width={6}
            height={6}
            fill="#1b1f20"
            stroke="#e5e1d4"
            strokeWidth={1}
            className="cursor-pointer"
            onClick={(e) => {
              e.stopPropagation();
              onPick?.(p.freq, p.amp);
            }}
          >
            <title>{`${p.freq.toFixed(1)} Hz, ${p.amp.toFixed(4)} ${unit}`}</title>
          </rect>
        ))}

        {/* selected */}
        {selectedHz != null && selectedHz >= fmin && selectedHz <= fmax && (
          <g data-rule={ruleId}>
            <line x1={X(selectedHz)} x2={X(selectedHz)} y1={8} y2={8 + ph} stroke="#b9d0cb" strokeWidth={1.5} />
            <rect x={X(selectedHz) - 5} y={4} width={10} height={10} fill="#b9d0cb" />
          </g>
        )}

        {hover && (
          <text x={padL + pw - 2} y={34} textAnchor="end" fill="#e5e1d4" fontSize="10.5" fontFamily="var(--font-geist-mono)">
            {hover.f.toFixed(1)} Hz · {hover.a.toFixed(4)} {unit}
          </text>
        )}
      </svg>
    </figure>
  );
}
