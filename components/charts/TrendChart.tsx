"use client";

import { niceStep } from "./useCanvas";

export type TrendSeries = { label: string; color: string; values: number[]; unit: string };

/** Daily feature trend with a baseline band and event markers. SVG so markers are inspectable. */
export function TrendChart({
  days,
  series,
  band,
  events = [],
  height = 170,
  title,
}: {
  days: number[];
  series: TrendSeries[];
  band?: { lo: number; hi: number; seriesIndex: number };
  events?: { day: number; label: string }[];
  height?: number;
  title?: string;
}) {
  const W = 640;
  const H = height;
  const padL = 44;
  const padR = 44;
  const padB = 20;
  const pw = W - padL - padR;
  const ph = H - padB - 10;
  const X = (d: number) => padL + ((d - days[0]) / (days[days.length - 1] - days[0] || 1)) * pw;
  const scales = series.map((s) => {
    const hi = Math.max(...s.values, band && band.seriesIndex === series.indexOf(s) ? band.hi : -Infinity) * 1.1 || 1;
    const lo = Math.min(0, ...s.values);
    return { lo, hi, Y: (v: number) => 10 + (1 - (v - lo) / (hi - lo)) * ph };
  });
  return (
    <figure>
      {title && <figcaption className="mb-1 font-mono text-[10.5px] text-fg-dim">{title}</figcaption>}
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full bg-[#1b1f20]" role="img" aria-label={title ?? "Trend"}>
        {days
          .filter((d) => d % niceStep(days.length, 6) === 0)
          .map((d) => (
            <g key={d}>
              <line x1={X(d)} x2={X(d)} y1={10} y2={10 + ph} stroke="rgba(229,225,212,0.07)" />
              <text x={X(d) + 3} y={H - 6} fill="#7c7c75" fontSize="10" fontFamily="var(--font-geist-mono)">
                day {d}
              </text>
            </g>
          ))}
        {band && (
          <rect
            x={padL}
            width={pw}
            y={scales[band.seriesIndex].Y(band.hi)}
            height={Math.max(1, scales[band.seriesIndex].Y(band.lo) - scales[band.seriesIndex].Y(band.hi))}
            fill="rgba(154,174,144,0.13)"
          />
        )}
        {events.map((e) => (
          <g key={e.label}>
            <line x1={X(e.day)} x2={X(e.day)} y1={10} y2={10 + ph} stroke="#db8d69" strokeDasharray="3 3" />
            <text x={X(e.day) - 3} y={22} textAnchor="end" fill="#db8d69" fontSize="10" fontFamily="var(--font-geist-mono)">
              {e.label}
            </text>
          </g>
        ))}
        {series.map((s, i) => (
          <g key={s.label}>
            <path
              d={s.values.map((v, k) => `${k ? "L" : "M"}${X(days[k]).toFixed(1)} ${scales[i].Y(v).toFixed(1)}`).join("")}
              fill="none"
              stroke={s.color}
              strokeWidth={1.4}
            />
            <text x={i === 0 ? 2 : W - 2} y={14} textAnchor={i === 0 ? "start" : "end"} fill={s.color} fontSize="10" fontFamily="var(--font-geist-mono)">
              {s.label} ({s.unit})
            </text>
            {[0.25, 0.5, 0.75, 1].map((f) => {
              const v = scales[i].lo + (scales[i].hi - scales[i].lo) * f;
              return (
                <text key={f} x={i === 0 ? 2 : W - 2} y={scales[i].Y(v) + 12} textAnchor={i === 0 ? "start" : "end"} fill="#7c7c75" fontSize="9.5" fontFamily="var(--font-geist-mono)">
                  {v < 1 ? v.toFixed(2) : v.toFixed(0)}
                </text>
              );
            })}
          </g>
        ))}
      </svg>
    </figure>
  );
}
