"use client";

import { useDeferredValue, useMemo, useState } from "react";
import clsx from "clsx";
import { analyze } from "@/lib/engine/analyze";
import { DEGRADED, simulateAxis, simulateSpindle } from "@/lib/engine/sim";
import { wearTrend } from "@/lib/engine/trend";
import { alarmLevel, timeToAlarm } from "@/lib/engine/prognosis";
import { Spectrum } from "@/components/charts/Spectrum";
import { Waveform } from "@/components/charts/Waveform";
import { InspectionTag } from "@/components/world/Tag";
import { ProvenanceMark } from "@/components/world/Marks";

/** wall clock for the timing readout; a helper so the render stays a pure function of its inputs */
const stopwatch = () => performance.now();

const PRESETS = [
  { label: "New", wear: 0 },
  { label: "Early", wear: 0.3 },
  { label: "Tagged", wear: 0.72 },
  { label: "Late", wear: 0.95 },
];

/**
 * The engine, live, on the landing page: one slider drives the bearing model, and the real
 * DSP and diagnosis pipeline re-runs on every change.
 */
export function LiveLab() {
  const [wear, setWear] = useState(0.45);
  const [rpm, setRpm] = useState(6000);
  const params = useMemo(() => ({ ...DEGRADED, bearingWear: wear, rpm, backlashUm: 6 }), [wear, rpm]);
  const p = useDeferredValue(params);
  const run = useMemo(() => {
    const t0 = stopwatch();
    const vib = simulateSpindle(p);
    const axis = simulateAxis(p);
    const a = analyze(p, vib, axis);
    const prog = timeToAlarm(wearTrend(p), alarmLevel(p));
    return { vib, a, prog, ms: stopwatch() - t0 };
  }, [p]);
  const { vib, a, prog } = run;
  const top = a.hypotheses[0];
  const flagged = top.strength >= 0.4;
  const stale = p !== params;

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[300px_minmax(0,1fr)] xl:gap-12">
      <div className="flex flex-col gap-6">
        <div>
          <div className="flex items-baseline justify-between">
            <label htmlFor="lab-wear" className="font-mono text-[11px] uppercase text-fg-faint">
              Outer-race wear
            </label>
            <span className="font-display text-[30px] font-bold tabular-nums leading-none text-fg">{Math.round(wear * 100)}%</span>
          </div>
          <input
            id="lab-wear"
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={wear}
            onChange={(e) => setWear(Number(e.target.value))}
            className="machined mt-2"
            style={{ ["--p" as string]: `${wear * 100}%` }}
          />
          <div className="mt-2 flex gap-1.5">
            {PRESETS.map((x) => (
              <button
                key={x.label}
                type="button"
                onClick={() => setWear(x.wear)}
                className={clsx(
                  "h-7 flex-1 rounded-[1px] font-mono text-[10.5px] uppercase transition-colors",
                  Math.abs(wear - x.wear) < 0.005 ? "bg-paper text-ink" : "border border-[var(--rule)] text-fg-dim hover:text-fg",
                )}
              >
                {x.label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className="font-mono text-[11px] uppercase text-fg-faint">Spindle speed</span>
          <div className="mt-2 flex gap-1.5">
            {[3000, 6000, 9000].map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={rpm === r}
                onClick={() => setRpm(r)}
                className={clsx("h-8 flex-1 rounded-[1px] font-mono text-[12px] tabular-nums", rpm === r ? "bg-paper text-ink" : "border border-[var(--rule)] text-fg-dim hover:text-fg")}
              >
                {r.toLocaleString("en-IN")}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-start gap-5 pt-2">
          <InspectionTag state={a.tag} machine="CNC-04" note={flagged ? top.fault.replace("Possible ", "") : "Within its own baseline."} size="sm" swing={false} />
        </div>

        <dl className={clsx("grid grid-cols-2 gap-x-4 gap-y-3 transition-opacity", stale && "opacity-60")}>
          <Read k="Envelope at BPFO" v={a.sf.bpfoEnv.toFixed(3)} u="g" z={a.z.bpfoEnv} />
          <Read k="Kurtosis" v={a.sf.kurtosis.toFixed(2)} z={a.z.kurtosis} />
          <Read k="RMS" v={a.sf.rms.toFixed(3)} u="g" z={a.z.rms} />
          <Read k="Bearing temp" v={a.sf.tempC.toFixed(1)} u="°C" z={a.z.tempC} />
        </dl>
        <p className="text-[13px] leading-snug text-fg-dim" aria-live="polite">
          {prog.kind === "trend" && !prog.alreadyAbove
            ? `Experimental: at this rate the envelope reaches the end-of-wear level in ${Math.round(prog.lo)} to ${Math.round(prog.hi)} days.`
            : prog.kind === "trend"
              ? "Experimental: already at the simulated end-of-wear level."
              : "No rising trend to extrapolate."}
        </p>
      </div>

      <div className={clsx("flex min-w-0 flex-col gap-5 transition-opacity", stale && "opacity-70")}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[11px] uppercase text-fg-faint">
            Spindle housing, {vib.fs.toLocaleString("en-IN")} Hz · BPFO {vib.freqs.bpfo.toFixed(1)} Hz · computed in {run.ms.toFixed(0)} ms in your browser
          </span>
          <ProvenanceMark kind="simulated" />
        </div>
        <Waveform key={`${rpm}`} data={vib.x} fs={vib.fs} unit="g" height={130} initialSpan={0.12} label="Vibration X (radial)" />
        <Spectrum
          spec={a.spectra.envSpec}
          fmax={Math.min(1600, vib.freqs.bpfo * 4.4)}
          markers={[
            { f: vib.freqs.fr, label: "1x", tone: "faint" },
            { f: vib.freqs.bpfo, label: "BPFO", tone: "brass" },
            { f: 2 * vib.freqs.bpfo, label: "2 BPFO", tone: "brass" },
            { f: vib.freqs.bpfi, label: "BPFI", tone: "faint" },
          ]}
          height={210}
          title="Envelope spectrum, 2.4 to 4.2 kHz band. Impacts from a spall show up as lines at BPFO and its harmonics."
        />
      </div>
    </div>
  );
}

function Read({ k, v, u, z }: { k: string; v: string; u?: string; z: number }) {
  const hot = z > 3;
  return (
    <div>
      <dt className="text-[11.5px] text-fg-faint">{k}</dt>
      <dd className="font-mono text-[15px] tabular-nums text-fg">
        {v}
        {u && <span className="ml-1 text-[10px] text-fg-faint">{u}</span>}
      </dd>
      <span className={clsx("font-mono text-[10.5px]", hot ? "text-inspect" : "text-fg-faint")}>
        {Number.isFinite(z) ? `${z >= 0 ? "+" : ""}${Math.abs(z) > 99 ? (z > 0 ? ">99" : "<-99") : z.toFixed(1)} σ vs baseline` : "n/a"}
      </span>
    </div>
  );
}
