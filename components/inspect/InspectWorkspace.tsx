"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { useReducedMotion } from "motion/react";
import { ArrowRight, Pause, Play, Repeat, SkipForward, ArrowCounterClockwise } from "@phosphor-icons/react";
import { useKarkhana, type InspectMode } from "@/lib/store";
import { useAnalysis, useMachineTag } from "@/lib/useAnalysis";
import { componentLabel } from "@/lib/components";
import { associate } from "@/lib/engine/associate";
import { amplitudeSpectrum } from "@/lib/engine/dsp";
import { DEGRADED, NORMAL } from "@/lib/engine/sim";
import { playhead, seek } from "@/lib/playhead";
import { Keys, Slide, PanelHead, GhostButton } from "@/components/ui/controls";
import { Waveform } from "@/components/charts/Waveform";
import { Spectrum } from "@/components/charts/Spectrum";
import { AxisChart } from "@/components/charts/AxisChart";
import { InspectionTag } from "@/components/world/Tag";
import { ProvenanceMark } from "@/components/world/Marks";
import { RulingLayer } from "@/components/world/RulingLayer";
import type { MachineHandle, SensorPin, ShotName } from "@/components/three/MachineScene";

const MachineScene = dynamic(() => import("@/components/three/MachineScene").then((m) => m.MachineScene), {
  ssr: false,
  loading: () => (
    <div className="grid h-full place-items-center font-mono text-[12px] uppercase tracking-[0.12em] text-fg-faint">Opening the machine</div>
  ),
});

const MODES: { value: InspectMode; label: string; title: string }[] = [
  { value: "exterior", label: "Exterior", title: "The machine as installed" },
  { value: "cutaway", label: "Cutaway", title: "Enclosure made transparent to expose the mechanism" },
  { value: "exploded", label: "Exploded", title: "Assemblies separated along their mounting axes" },
  { value: "motion", label: "Motion", title: "Spindle rotation and X-axis travel from the simulation" },
  { value: "sensors", label: "Sensors", title: "Sensor locations and their signals" },
  { value: "thermal", label: "Thermal", title: "Simulated temperatures mapped to components" },
];

const SENSORS: SensorPin[] = [
  { id: "cnc-04-vib-1", label: "Vibration", kind: "vibration" },
  { id: "cnc-04-ct-1", label: "Current", kind: "current" },
  { id: "cnc-04-temp-1", label: "Temperature", kind: "temperature" },
];

type Channel = "vx" | "vy" | "vz" | "current";

export function InspectWorkspace() {
  const reduce = !!useReducedMotion();
  const { analysis, vib, axis, params, stale } = useAnalysis();
  const tag = useMachineTag("cnc-04", analysis.tag);
  const mode = useKarkhana((s) => s.mode);
  const setMode = useKarkhana((s) => s.setMode);
  const selectedComponent = useKarkhana((s) => s.selectedComponent);
  const markerHz = useKarkhana((s) => s.markerHz);
  const select = useKarkhana((s) => s.select);
  const setSim = useKarkhana((s) => s.setSim);
  const setScenario = useKarkhana((s) => s.setScenario);
  const scenario = useKarkhana((s) => s.scenario);
  const log = useKarkhana((s) => s.log);
  const [hover, setHover] = useState<string | null>(null);
  const [channel, setChannel] = useState<Channel>("vx");
  const [view, setView] = useState<"envelope" | "spectrum">("envelope");
  const [playing, setPlaying] = useState(true);
  const scene = useRef<MachineHandle>(null);

  const sensorOf = (c: Channel) => (c === "current" ? "cnc-04-ct-1" : "cnc-04-vib-1");
  const data = channel === "current" ? vib.current : channel === "vx" ? vib.x : channel === "vy" ? vib.y : vib.z;
  const spec = useMemo(() => {
    if (channel === "vx" && view === "envelope") return analysis.spectra.envSpec;
    if (channel === "vx" && view === "spectrum") return analysis.spectra.spec;
    return amplitudeSpectrum(data, vib.fs);
  }, [channel, view, analysis, data, vib.fs]);

  const envMode = channel !== "current" && view === "envelope" && channel === "vx";
  const fmax = channel === "current" ? 400 : envMode ? 2400 : 4800;
  const markers =
    channel === "current"
      ? [{ f: 50, label: "50 Hz supply", tone: "faint" as const }]
      : [
          { f: vib.freqs.fr, label: "1x", tone: "faint" as const },
          { f: vib.freqs.bpfo, label: "BPFO", tone: "brass" as const },
          { f: 2 * vib.freqs.bpfo, label: "2 BPFO", tone: "brass" as const },
          { f: vib.freqs.bpfi, label: "BPFI", tone: "faint" as const },
          ...(envMode ? [] : [{ f: 3200, label: "housing resonance", tone: "faint" as const }]),
        ];

  const assoc = markerHz != null ? associate(markerHz, vib, { envelope: envMode, feedMmMin: params.feed }) : null;

  const thermal = useMemo(() => {
    const t = analysis.sf.tempC;
    return {
      "cnc-04-brg-front": t,
      "cnc-04-spindle": t - 5,
      "cnc-04-spindle-motor": 36 + 16 * params.load,
      "cnc-04-x-nut": 29 + 26 * (params.backlashUm / 120) + 6 * params.load,
      "cnc-04-x-screw": 27 + 12 * (params.backlashUm / 120),
      "cnc-04-x-motor": 30 + analysis.af.loadMeanPct * 0.35,
      "cnc-04-cabinet": 35,
      "cnc-04-column": 28,
      "cnc-04-table": 27,
      "cnc-04-saddle": 27,
    };
  }, [analysis, params]);

  const pick = (id: string) => {
    select({ component: id });
    if (id === "cnc-04-brg-front" || id === "cnc-04-spindle" || id === "cnc-04-vib-1") setChannel("vx");
    if (id === "cnc-04-ct-1" || id === "cnc-04-spindle-motor") setChannel("current");
  };

  const onPeak = (hz: number) => {
    const a = associate(hz, vib, { envelope: envMode, feedMmMin: params.feed });
    select({ markerHz: hz, component: a?.componentId ?? null, evidence: a?.evidenceId ?? null, sensor: sensorOf(channel) });
    if (a) {
      if (a.componentId.includes("brg") || a.componentId.includes("spindle")) scene.current?.shot("spindle");
      if (mode === "exterior") setMode("cutaway");
    }
  };

  const rules = useMemo(() => (markerHz != null && assoc ? [{ from: "peak", to: "component-label", exit: "right" as const }] : []), [markerHz, assoc]);
  const top = analysis.hypotheses[0];

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 lg:flex-none lg:h-[calc(100dvh_-_3.5rem)] lg:grid-rows-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_minmax(400px,38%)]">
      {/* 3D stage */}
      <section className="relative h-[62vh] min-h-[420px] lg:h-auto" aria-label="CNC-04 machine model">
        <div className="absolute inset-0">
          <MachineScene
            ref={scene}
            mode={mode}
            highlight={selectedComponent}
            hover={hover}
            setHover={setHover}
            pick={pick}
            thermal={thermal}
            axis={axis}
            vibration={params.bearingWear}
            status={tag.tag}
            sensors={SENSORS}
            selectedSensor={sensorOf(channel)}
            onSensor={(id) => {
              select({ sensor: id, component: id });
              setChannel(id === "cnc-04-ct-1" ? "current" : "vx");
            }}
            componentLabel={componentLabel}
            reduceMotion={reduce}
          />
        </div>

        <div className="absolute left-4 top-4 flex flex-col gap-3 md:left-6 md:top-5">
          <div className="flex items-end gap-3">
            <h1 className="font-headline text-[34px] font-semibold leading-[1.02] tracking-[-0.03em] text-fg md:text-[40px]">CNC-04</h1>
            <span className="pb-1 text-[13px] text-fg-dim">VMC 850 class, 2014</span>
          </div>
          <Keys label="Inspection mode" value={mode} onChange={setMode} options={MODES} size="sm" className="flex-wrap" />
        </div>

        <div className="absolute bottom-4 left-4 flex flex-wrap items-center gap-2 md:left-6">
          {(
            [
              ["machine", "Machine"],
              ["spindle", "Spindle"],
              ["xaxis", "X axis"],
              ["panel", "Panel"],
            ] as [ShotName, string][]
          ).map(([s, l]) => (
            <GhostButton key={s} onClick={() => scene.current?.shot(s)} className="bg-graphite/70">
              {l}
            </GhostButton>
          ))}
          {selectedComponent && (
            <GhostButton onClick={() => select({ component: null, markerHz: null, evidence: null })} className="bg-graphite/70">
              Clear selection
            </GhostButton>
          )}
        </div>

        <div className="absolute bottom-4 right-4 flex max-w-[280px] flex-col items-end gap-2 text-right">
          {mode === "thermal" && <ThermalLegend />}
          {mode === "motion" && (
            <p className="instrument rounded-[2px] px-2.5 py-1.5 font-mono text-[10.5px] leading-snug text-fg-dim">
              Simulated motion. Axis travel shown x6 and spindle slowed so both are visible. Head vibration exaggerated.
            </p>
          )}
          {mode === "exploded" && <p className="instrument rounded-[2px] px-2.5 py-1.5 font-mono text-[10.5px] text-fg-dim">Select any part to identify it.</p>}
        </div>
      </section>

      {/* instrument column */}
      <section className="flex min-h-0 flex-col gap-6 overflow-y-auto border-l border-[var(--rule)] bg-graphite px-5 py-5 md:px-6" aria-label="Signals and simulation">
        {/* state */}
        <div className="flex items-start gap-4">
          <InspectionTag state={tag.tag} machine="CNC-04" size="sm" className="mt-3 shrink-0" />
          <div className="min-w-0">
            <p className="text-[15px] leading-snug text-fg">
              {tag.tag === "scheduled" ? tag.note : top.strength < 0.4 ? "No fault hypothesis passes the evidence threshold." : top.fault + "."}
            </p>
            <p className="mt-1 text-[13px] leading-snug text-fg-dim">
              {analysis.hypotheses.filter((h) => h.strength >= 0.4).length > 1 ? `Also: ${analysis.hypotheses[1].fault.toLowerCase()}. ` : ""}
              Evidence from the signals below. <Link href="/diagnosis" className="text-signal underline">Open the diagnosis</Link>
            </p>
          </div>
        </div>

        {/* signal */}
        <div className="flex flex-col gap-3">
          <PanelHead aside={<ProvenanceMark kind="simulated" />}>Signal</PanelHead>
          <div className="flex flex-wrap items-center gap-2">
            <Keys
              label="Channel"
              size="sm"
              value={channel}
              onChange={(c) => {
                setChannel(c);
                select({ sensor: sensorOf(c), markerHz: null });
              }}
              options={[
                { value: "vx", label: "Vib X" },
                { value: "vy", label: "Vib Y" },
                { value: "vz", label: "Vib Z" },
                { value: "current", label: "Current" },
              ]}
            />
            {channel === "vx" && (
              <Keys
                label="Spectrum type"
                size="sm"
                value={view}
                onChange={(v) => {
                  setView(v);
                  select({ markerHz: null });
                }}
                options={[
                  { value: "envelope", label: "Envelope", title: "Envelope spectrum of the 2.4 to 4.2 kHz band: reveals bearing impact rates" },
                  { value: "spectrum", label: "Spectrum" },
                ]}
              />
            )}
          </div>
          <Waveform
            data={data}
            fs={vib.fs}
            unit={channel === "current" ? "A" : "g"}
            height={120}
            initialSpan={channel === "current" ? 0.1 : 0.12}
            label={channel === "current" ? "Spindle drive phase current" : `Spindle housing, ${channel === "vx" ? "radial X" : channel === "vy" ? "tangential Y" : "axial Z"}`}
          />
          <Spectrum
            spec={spec}
            fmax={fmax}
            markers={markers}
            selectedHz={markerHz}
            onPick={onPeak}
            height={180}
            unit={channel === "current" ? "A" : "g"}
            title={envMode ? "Envelope spectrum. Select a peak to find its source." : "Amplitude spectrum. Select a peak to find its source."}
            ruleId="peak"
          />
          {markerHz != null && (
            <div className="mat-paper relative px-4 py-3 text-ink">
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-display text-[14px] font-semibold uppercase tracking-[0.06em]">Selected feature</span>
                <span className="font-mono text-[12px]">{markerHz.toFixed(1)} Hz</span>
              </div>
              {assoc ? (
                <>
                  <p className="mt-1 text-[13.5px] leading-snug">
                    {assoc.label}. Points to the <b>{componentLabel(assoc.componentId).toLowerCase()}</b>.
                  </p>
                  <p className="mt-1 font-mono text-[10.5px] leading-snug text-ink-soft">{assoc.reason}</p>
                  <p className="mt-2 text-[12px] leading-snug text-ink-soft">A peak is a lead, not a diagnosis. The engine weighs it with kurtosis, RMS and temperature against this machine&apos;s baseline.</p>
                </>
              ) : (
                <p className="mt-1 text-[13px] leading-snug">No configured fault frequency within tolerance. Likely structural or process content.</p>
              )}
            </div>
          )}
          {stale && <p className="font-mono text-[10.5px] text-fg-faint">Recalculating</p>}
        </div>

        {/* ball-screw lab */}
        <div className="flex flex-col gap-3 border-t border-[var(--rule)] pt-5">
          <PanelHead aside={<ProvenanceMark kind="simulated" />}>X-axis ball-screw lab</PanelHead>
          <p className="text-[13px] leading-snug text-fg-dim">
            A coherent model, not a measurement: command, backlash play, servo lag and friction produce the position, error, load and vibration you see. Change the condition and watch the signals follow.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Keys
              label="Condition"
              size="sm"
              value={scenario === "custom" ? ("custom" as never) : scenario}
              onChange={(v) => {
                setScenario(v as "normal" | "degraded");
                seek(0);
              }}
              options={[
                { value: "normal", label: "Normal" },
                { value: "degraded", label: "Degraded" },
              ]}
            />
            <GhostButton
              onClick={() => {
                playhead.playing = !playhead.playing;
                setPlaying(playhead.playing);
              }}
              title={playing ? "Pause" : "Play"}
            >
              {playing ? <Pause size={14} weight="fill" /> : <Play size={14} weight="fill" />} {playing ? "Pause" : "Play"}
            </GhostButton>
            <GhostButton onClick={() => seek(0)} title="Replay the cycle from the start">
              <Repeat size={14} /> Replay
            </GhostButton>
            <GhostButton
              title="Jump to the next direction reversal"
              onClick={() => {
                const now = Math.round((playhead.t % (axis.t.length / axis.fs)) * axis.fs);
                const next = axis.reversals.find((r) => r > now + 5) ?? axis.reversals[0];
                seek(Math.max(0, next / axis.fs - 0.15));
                if (mode !== "motion") setMode("motion");
                scene.current?.shot("xaxis");
              }}
            >
              <SkipForward size={14} /> Reversal
            </GhostButton>
            <GhostButton
              title="Restore the preset"
              onClick={() => {
                setScenario(scenario === "normal" ? "normal" : "degraded");
                seek(0);
              }}
            >
              <ArrowCounterClockwise size={14} /> Reset
            </GhostButton>
          </div>
          <AxisChart axis={axis} height={230} />
          <div className="grid grid-cols-3 gap-x-4 gap-y-1 font-mono text-[11px]">
            <Readout label="Lost motion" value={`${analysis.af.lostMotionUm.toFixed(1)} µm`} warn={analysis.z.lostMotionUm > 3} />
            <Readout label="Reversal knock" value={`${analysis.af.reversalVibG.toFixed(3)} g`} warn={analysis.z.reversalVibG > 3} />
            <Readout label="Servo load" value={`${analysis.af.loadMeanPct.toFixed(0)} %`} warn={analysis.z.loadMeanPct > 3} />
          </div>
          <div className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
            <Slide label="Backlash" value={params.backlashUm} min={0} max={120} step={1} unit="µm" onChange={(v) => setSim({ backlashUm: v })} />
            <Slide label="Bearing wear" value={params.bearingWear} min={0} max={1} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => setSim({ bearingWear: v })} />
            <Slide label="Feed rate" value={params.feed} min={500} max={6000} step={50} unit="mm/min" onChange={(v) => setSim({ feed: v })} />
            <Slide label="Load" value={params.load} min={0} max={1} step={0.05} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => setSim({ load: v })} />
            <Slide label="Position command (stroke)" value={params.strokeMm} min={20} max={120} step={1} unit="mm" onChange={(v) => setSim({ strokeMm: v })} />
            <Slide label="Spindle speed" value={params.rpm} min={1500} max={8000} step={100} unit="rpm" onChange={(v) => setSim({ rpm: v })} hint="The baseline is rebuilt for each speed, load and feed." />
          </div>
          <div className="flex gap-2">
            <GhostButton
              onClick={() => {
                setSim({ ...NORMAL, strokeMm: params.strokeMm });
                log({ machineId: "cnc-04", kind: "simulation", text: "Ball-screw lab set to normal mechanical condition.", simulated: true });
              }}
            >
              Normal mechanics
            </GhostButton>
            <GhostButton
              onClick={() => {
                setSim({ ...DEGRADED, strokeMm: params.strokeMm });
                log({ machineId: "cnc-04", kind: "simulation", text: "Ball-screw lab set to degraded mechanical condition.", simulated: true });
              }}
            >
              Degraded mechanics
            </GhostButton>
          </div>
        </div>

        <Link href="/signals" className="group flex items-center justify-between border-t border-[var(--rule)] pt-4 font-display text-[14px] font-semibold uppercase tracking-[0.06em] text-fg hover:text-signal">
          Full signal workbench <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />
        </Link>
      </section>
      <RulingLayer rules={rules} minWidth={1024} />
    </div>
  );
}

function Readout({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="flex flex-col">
      <span className="text-[10px] uppercase text-fg-faint">{label}</span>
      <span className={clsx("text-[13px] tabular-nums", warn ? "text-inspect" : "text-fg")}>{value}</span>
    </div>
  );
}

function ThermalLegend() {
  return (
    <div className="instrument rounded-[2px] px-3 py-2">
      <div className="mb-1 font-mono text-[10px] uppercase text-fg-dim">Simulated temperature</div>
      <div className="h-2 w-52" style={{ background: "linear-gradient(90deg,#2b3b52,#4f7a86 35%,#c9b46a 60%,#db8d69 80%,#c4473a)" }} />
      <div className="mt-1 flex justify-between font-mono text-[10px] text-fg-faint">
        <span>25 °C</span>
        <span>55 °C</span>
        <span>85 °C</span>
      </div>
    </div>
  );
}
