"use client";

import { useMemo } from "react";
import type { SimParams } from "@/lib/engine/sim";
import { wearTrend } from "@/lib/engine/trend";
import { alarmLevel, timeToAlarm } from "@/lib/engine/prognosis";
import { ProvenanceMark } from "@/components/world/Marks";

const fmtD = (d: number) => (d >= 365 ? "over a year" : d < 1 ? "under a day" : `${Math.round(d)} days`);

/** Experimental time-to-alarm band for the outer-race envelope feature. */
export function PrognosisBand({ params, slot }: { params: SimParams; slot?: { short: string; daysAway: number } }) {
  const p = useMemo(() => timeToAlarm(wearTrend(params), alarmLevel(params)), [params]);

  if (p.kind === "none") {
    return (
      <section aria-labelledby="prog-h" className="border-t border-[var(--rule)] pt-5">
        <Head />
        <p className="mt-2 max-w-[70ch] text-[13.5px] leading-relaxed text-fg-dim">No estimate. {p.reason}</p>
      </section>
    );
  }

  const W = 640;
  const H = 190;
  const padL = 48;
  const padR = 92;
  const padT = 12;
  const padB = 22;
  const last = p.points[p.points.length - 1].day;
  const xMax = Math.min(last + 60, Math.max(last + 10, Math.ceil((last + Math.max(p.hi, slot?.daysAway ?? 0) + 4) / 5) * 5));
  const vals = p.points.map((q) => q.v).filter((v) => v > 0);
  const yLo = Math.log(Math.max(1e-4, Math.min(...vals) * 0.8));
  const yHi = Math.log(p.threshold * 1.6);
  const X = (d: number) => padL + (d / xMax) * (W - padL - padR);
  const Y = (v: number) => padT + (1 - (Math.log(Math.max(v, 1e-6)) - yLo) / (yHi - yLo)) * (H - padT - padB);
  const recent = p.points.slice(-3).reduce((s, q) => s + q.v, 0) / 3;
  const ticks = Array.from({ length: Math.floor(xMax / 10) + 1 }, (_, i) => i * 10);

  return (
    <section aria-labelledby="prog-h" className="border-t border-[var(--rule)] pt-5">
      <Head />
      <p className="mt-2 max-w-[70ch] text-[15px] leading-relaxed text-fg">
        {p.alreadyAbove ? (
          "The envelope feature is already at the simulated end-of-wear level."
        ) : (
          <>
            At the current rate, the outer-race envelope reaches the simulated end-of-wear level in{" "}
            <span className="font-semibold tabular-nums text-inspect">
              {fmtD(p.lo)} to {fmtD(p.hi)}
            </span>
            .
          </>
        )}
      </p>
      {slot && !p.alreadyAbove && (
        <p className={slot.daysAway > p.lo ? "mt-1 text-[13.5px] leading-snug text-inspect" : "mt-1 text-[13.5px] leading-snug text-fg-dim"}>
          {slot.daysAway > p.lo
            ? `The planned window (${slot.short}) is ${slot.daysAway} days away, which is ${slot.daysAway > p.hi ? "after" : "inside"} this band. Consider an earlier stop or a faster part, and inspect before then.`
            : `The planned window (${slot.short}) is ${slot.daysAway} days away, before this band.`}
        </p>
      )}

      <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 block w-full bg-[#1b1f20]" role="img" aria-label={`Envelope amplitude history and extrapolation band, ${fmtD(p.lo)} to ${fmtD(p.hi)}`}>
        {ticks.map((d) => (
          <g key={d}>
            <line x1={X(d)} x2={X(d)} y1={padT} y2={H - padB} stroke="rgba(229,225,212,0.06)" />
            <text x={X(d) + 3} y={H - 7} fill="#7c7c75" fontSize="10" fontFamily="var(--font-geist-mono)">
              {d === last ? "today" : `day ${d}`}
            </text>
          </g>
        ))}
        <line x1={X(last)} x2={X(last)} y1={padT} y2={H - padB} stroke="rgba(229,225,212,0.35)" strokeDasharray="2 3" />
        {/* alarm level */}
        <line x1={padL} x2={W - padR} y1={Y(p.threshold)} y2={Y(p.threshold)} stroke="var(--stop)" strokeWidth="1.2" />
        <text x={W - padR + 6} y={Y(p.threshold) + 3.5} fill="var(--stop)" fontSize="10" fontFamily="var(--font-geist-mono)">
          end-of-wear
        </text>
        <text x={W - padR + 6} y={Y(p.threshold) + 16} fill="#7c7c75" fontSize="10" fontFamily="var(--font-geist-mono)">
          {p.threshold.toFixed(3)} g
        </text>
        {/* band */}
        {!p.alreadyAbove && (
          <>
            <polygon points={`${X(last)},${Y(recent)} ${X(last + p.lo)},${Y(p.threshold)} ${X(last + p.hi)},${Y(p.threshold)}`} fill="rgba(219,141,105,0.22)" />
            <line x1={X(last)} y1={Y(recent)} x2={X(last + p.daysLeft)} y2={Y(p.threshold)} stroke="var(--inspect)" strokeDasharray="4 3" />
            <rect x={X(last + p.lo)} y={Y(p.threshold) - 3} width={Math.max(2, X(last + p.hi) - X(last + p.lo))} height={6} fill="var(--inspect)" />
          </>
        )}
        {slot && slot.daysAway <= 60 && (
          <g>
            <line x1={X(last + slot.daysAway)} x2={X(last + slot.daysAway)} y1={padT} y2={H - padB} stroke="var(--brass)" strokeWidth="1.2" />
            <text x={X(last + slot.daysAway) + 4} y={H - padB - 6} fill="var(--brass)" fontSize="10" fontFamily="var(--font-geist-mono)">
              planned {slot.short}
            </text>
          </g>
        )}
        {/* history */}
        {p.points.map((q) => (
          <circle key={q.day} cx={X(q.day)} cy={Y(q.v)} r={2.4} fill={q.fitted ? "var(--signal)" : "rgba(185,208,203,0.35)"} />
        ))}
        <text x={padL - 6} y={H - padB - 4} textAnchor="end" fill="#7c7c75" fontSize="9.5" fontFamily="var(--font-geist-mono)">
          log g
        </text>
      </svg>

      <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1.5 font-mono text-[11px] text-fg-dim sm:grid-cols-4">
        <div>
          <dt className="text-fg-faint">Exponential fit</dt>
          <dd>{fmtD(p.daysLeft)}</dd>
        </div>
        <div>
          <dt className="text-fg-faint">Power-law fit</dt>
          <dd>{fmtD(p.powerDays)}</dd>
        </div>
        <div>
          <dt className="text-fg-faint">Doubling time</dt>
          <dd>{p.doublingDays.toFixed(1)} days</dd>
        </div>
        <div>
          <dt className="text-fg-faint">Fit window</dt>
          <dd>
            day {p.fitFrom} to {last}, R² {p.r2.toFixed(2)}
          </dd>
        </div>
      </dl>
      <p className="mt-3 max-w-[78ch] text-[12px] leading-relaxed text-fg-faint">
        Experimental. This is a trend extrapolation, not a remaining-useful-life prediction. The history is 30 simulated days, and the end-of-wear level is what the simulator produces at full wear, not a
        measured failure point. The band spans two growth models and their 90% slope ranges; real bearings can fail well outside it. Use it to judge urgency, not to set a date.
      </p>
    </section>
  );
}

function Head() {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <h2 id="prog-h" className="font-display text-[18px] font-semibold text-fg">
        Time to alarm level
      </h2>
      <span className="rounded-[1px] border border-[var(--inspect)] px-1.5 py-px font-mono text-[9.5px] uppercase text-inspect">Experimental</span>
      <ProvenanceMark kind="inferred" />
    </div>
  );
}
