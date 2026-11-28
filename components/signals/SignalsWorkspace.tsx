"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { ArrowSquareOut, Crosshair } from "@phosphor-icons/react";
import { useAnalysis } from "@/lib/useAnalysis";
import { useKarkhana } from "@/lib/store";
import { useImported } from "@/lib/imported";
import { assessQuality, spindleSpectra, buildBaseline, type DatasetRecord } from "@/lib/engine/analyze";
import { bearingFrequencies, timeFeatures, amplitudeNear, noiseFloor, median } from "@/lib/engine/dsp";
import { associate } from "@/lib/engine/associate";
import { wearTrend, firstCrossing } from "@/lib/engine/trend";
import { componentLabel } from "@/lib/components";
import { Keys, PanelHead } from "@/components/ui/controls";
import { Waveform } from "@/components/charts/Waveform";
import { Spectrum } from "@/components/charts/Spectrum";
import { Spectrogram } from "@/components/charts/Spectrogram";
import { TrendChart } from "@/components/charts/TrendChart";
import { ProvenanceMark } from "@/components/world/Marks";
import { PhoneRecorder } from "./PhoneRecorder";
import { Listen } from "./Listen";
import dynamic from "next/dynamic";

const Waterfall3D = dynamic(() => import("@/components/charts/Waterfall3D").then((m) => m.Waterfall3D), { ssr: false });

type Source = "sim" | "cwru-normal-0hp" | "cwru-or007-0hp" | "imported";

export function SignalsWorkspace() {
  const router = useRouter();
  const { analysis, vib, params } = useAnalysis();
  const select = useKarkhana((s) => s.select);
  const imported = useImported((s) => s.signal);
  const [source, setSource] = useState<Source>("sim");
  const [channel, setChannel] = useState(0);
  const [range, setRange] = useState<[number, number] | null>(null);
  const [peak, setPeak] = useState<number | null>(null);
  const [cwru, setCwru] = useState<Record<string, DatasetRecord>>({});
  const [loadErr, setLoadErr] = useState<string | null>(null);

  useEffect(() => {
    if (!source.startsWith("cwru") || cwru[source]) return;
    let live = true;
    fetch(`/data/${source}.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d: DatasetRecord) => live && setCwru((c) => ({ ...c, [source]: d })))
      .catch((e) => live && setLoadErr(`Could not load the dataset (${e.message}).`));
    return () => {
      live = false;
    };
  }, [source, cwru]);

  /* ---- resolve the active signal ---- */
  const spindleAmps = vib.current;
  const active = useMemo(() => {
    if (source === "sim") {
      const ch = [
        { name: "Vibration X (radial)", unit: "g", data: vib.x },
        { name: "Vibration Y (tangential)", unit: "g", data: vib.y },
        { name: "Vibration Z (axial)", unit: "g", data: vib.z },
        { name: "Spindle current", unit: "A", data: spindleAmps },
      ];
      return { kind: "sim" as const, fs: vib.fs, channels: ch, freqs: vib.freqs, band: [2400, 4200] as [number, number], provenance: "simulated" as const, title: "CNC-04 simulation", note: "Current scenario from the simulation engine." };
    }
    if (source === "imported") {
      if (!imported) return null;
      const fr = (imported.rpm ?? 1800) / 60;
      return { kind: "imported" as const, fs: imported.fs, channels: imported.channels, freqs: bearingFrequencies(fr, 9, 0.3126, 1.537, 0), band: [Math.min(2000, imported.fs * 0.2), Math.min(5000, imported.fs * 0.45)] as [number, number], provenance: "observed" as const, title: imported.name, note: imported.fs < 2000 ? `Recorded ${new Date(imported.importedAt).toLocaleString("en-IN")}. ${imported.quality.join(" ")}` : `Imported ${new Date(imported.importedAt).toLocaleString("en-IN")}. Bearing geometry assumed (6205) until configured.` };
    }
    const rec = cwru[source];
    if (!rec) return null;
    const fr = rec.rpm / 60;
    return {
      kind: "cwru" as const,
      fs: rec.fs,
      channels: [{ name: rec.sensor, unit: rec.unit, data: Float64Array.from(rec.samples) }],
      freqs: bearingFrequencies(fr, rec.bearing.n, rec.bearing.d_in, rec.bearing.D_in, rec.bearing.contact_deg),
      band: [2000, 5000] as [number, number],
      provenance: "observed" as const,
      title: rec.condition,
      note: `${rec.source}. Bearing ${rec.bearing.model}, ${rec.rpm.toFixed(0)} rpm.`,
    };
  }, [source, vib, spindleAmps, imported, cwru]);

  const ch = active ? active.channels[Math.min(channel, active.channels.length - 1)] : null;
  const isCurrent = ch?.unit === "A";
  /** too slow for envelope analysis: phone sensors, slow loggers */
  const lowRate = !!active && active.fs < 2000;

  const windowData = useMemo(() => {
    if (!ch || !active) return null;
    if (!range) return ch.data;
    return ch.data.slice(Math.floor(range[0] * active.fs), Math.ceil(range[1] * active.fs));
  }, [ch, active, range]);

  const spectra = useMemo(() => {
    if (!active || !windowData || windowData.length <= 256) return null;
    const band: [number, number] = active.fs < 2000 ? [active.fs * 0.1, active.fs * 0.4] : active.band;
    return spindleSpectra(windowData, active.fs, band);
  }, [active, windowData]);
  const feats = useMemo(() => (windowData ? timeFeatures(windowData) : null), [windowData]);
  const quality = useMemo(() => (ch && active ? assessQuality(ch.data, active.fs) : null), [ch, active]);

  const defect = useMemo(() => {
    if (!spectra || !active) return null;
    const bpfo = amplitudeNear(spectra.envSpec, active.freqs.bpfo, 4);
    const bpfi = amplitudeNear(spectra.envSpec, active.freqs.bpfi, 4);
    const floor = noiseFloor(spectra.envSpec, 20, active.band[0] / 2);
    return { bpfo, bpfi, floor };
  }, [spectra, active]);

  const trend = useMemo(() => wearTrend(params), [params]);
  const baseline = useMemo(() => buildBaseline(params), [params]);
  const blBpfo = median(baseline.spindle.bpfoEnv);
  const bandHi = blBpfo * 4 + 0.002;
  const crossing = firstCrossing(
    trend.map((t) => t.bpfoEnv),
    bandHi,
  );

  const markers = active
    ? lowRate
      ? []
      : isCurrent
      ? [{ f: 50, label: "50 Hz", tone: "faint" as const }]
      : [
          { f: active.freqs.fr, label: "1x", tone: "faint" as const },
          { f: active.freqs.bpfo, label: "BPFO", tone: "brass" as const },
          { f: 2 * active.freqs.bpfo, label: "2 BPFO", tone: "brass" as const },
          { f: active.freqs.bpfi, label: "BPFI", tone: "faint" as const },
        ]
    : [];

  const assoc = peak != null && active?.kind === "sim" ? associate(peak, vib, { envelope: true, feedMmMin: params.feed }) : null;

  const showInMachine = () => {
    if (!assoc) return;
    select({ component: assoc.componentId, markerHz: peak, evidence: assoc.evidenceId ?? null, sensor: "cnc-04-vib-1" });
    router.push("/inspect");
  };

  return (
    <div className="mx-auto grid w-full max-w-[1600px] grid-cols-1 gap-x-8 gap-y-6 px-4 py-6 md:px-8 xl:grid-cols-[minmax(0,1fr)_340px]">
      <header className="flex flex-wrap items-end justify-between gap-4 xl:col-span-2">
        <div>
          <h1 className="font-headline text-[34px] font-semibold leading-[1.02] tracking-[-0.03em] text-fg md:text-[40px]">Signal workbench</h1>
          <p className="mt-2 max-w-[70ch] text-[14px] leading-relaxed text-fg-dim">
            Every view below is calculated from the same samples: real FFT, envelope analysis and short-time spectra. Shift-drag on the waveform to analyse a window. Select a spectral peak to trace it to a component.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Keys
            label="Data source"
            size="sm"
            value={source}
            onChange={(s) => {
              setSource(s);
              setChannel(0);
              setRange(null);
              setPeak(null);
              setLoadErr(null);
            }}
            options={[
              { value: "sim", label: "CNC-04 sim" },
              { value: "cwru-normal-0hp", label: "CWRU healthy" },
              { value: "cwru-or007-0hp", label: "CWRU outer race" },
              ...(imported ? [{ value: "imported" as Source, label: "Imported" }] : []),
            ]}
          />
          <Link href="/data" className="font-display text-[13px] font-semibold uppercase tracking-[0.06em] text-signal underline-offset-4 hover:underline">
            Import data
          </Link>
        </div>
      </header>

      <main className="flex min-w-0 flex-col gap-6">
        {!active ? (
          <div className="instrument grid h-64 place-items-center rounded-[2px] px-6 text-center">
            <p className="text-[14px] text-fg-dim">{loadErr ?? "Loading the recording"}</p>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-display text-[18px] font-semibold text-fg">{active.title}</span>
                <ProvenanceMark kind={active.provenance} />
                {!isCurrent && <Listen key={`${source}-${channel}`} data={ch!.data} fs={active.fs} band={active.band} />}
              </div>
              {active.channels.length > 1 && (
                <Keys
                  label="Channel"
                  size="sm"
                  value={String(channel)}
                  onChange={(v) => {
                    setChannel(Number(v));
                    setPeak(null);
                  }}
                  options={active.channels.map((c, i) => ({ value: String(i), label: c.name.split(" (")[0] }))}
                />
              )}
            </div>
            <Waveform
              key={`${source}-${channel}`}
              data={ch!.data}
              fs={active.fs}
              unit={ch!.unit}
              height={200}
              initialSpan={Math.min(0.25, ch!.data.length / active.fs)}
              label={`${ch!.name}, ${active.fs.toLocaleString("en-IN")} Hz`}
              selection={range}
              onSelectRange={(r) => {
                setRange(r);
                setPeak(null);
              }}
            />
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {spectra && (
                <Spectrum
                  spec={spectra.spec}
                  fmax={isCurrent ? 400 : lowRate ? active.fs / 2 : active.fs / 2.6}
                  markers={markers.filter((m) => m.label !== "BPFO" || isCurrent)}
                  selectedHz={peak}
                  onPick={setPeak}
                  unit={ch!.unit}
                  title={`Amplitude spectrum${range ? ", selected window" : ""} (Hann window, ${Math.floor(Math.log2(windowData!.length))}-bit FFT)`}
                />
              )}
              {spectra && !isCurrent && !lowRate && (
                <Spectrum
                  spec={spectra.envSpec}
                  fmax={Math.min(600, active.fs / 4) > 300 && active.kind !== "sim" ? 600 : 2400}
                  markers={markers}
                  selectedHz={peak}
                  onPick={setPeak}
                  unit={ch!.unit}
                  title={`Envelope spectrum, ${active.band[0]} to ${active.band[1]} Hz band`}
                />
              )}
            </div>
            {lowRate && (
              <p className="max-w-[80ch] text-[13px] leading-relaxed text-fg-dim">
                This recording runs at {active.fs.toFixed(1)} Hz. Envelope analysis and bearing defect frequencies need kilohertz sampling, so they are hidden. The spectrum still shows low-frequency content such as imbalance, looseness and structural resonance below {(active.fs / 2).toFixed(0)} Hz.
              </p>
            )}
            <Spectrogram data={windowData!} fs={active.fs} fmax={isCurrent ? 500 : active.fs / 2} height={170} win={isCurrent ? 1024 : lowRate ? 64 : 256} />
          </>
        )}

        {source === "sim" && (
          <div className="flex flex-col gap-2 border-t border-[var(--rule)] pt-5">
            <PanelHead aside={<ProvenanceMark kind="simulated" />}>30-day feature trend, CNC-04</PanelHead>
            <TrendChart
              days={trend.map((t) => t.day)}
              series={[
                { label: "Envelope at BPFO", color: "#db8d69", values: trend.map((t) => t.bpfoEnv), unit: "g" },
                { label: "Bearing temp", color: "#b9d0cb", values: trend.map((t) => t.tempC), unit: "°C" },
              ]}
              band={{ lo: 0, hi: bandHi, seriesIndex: 0 }}
              events={crossing != null ? [{ day: crossing, label: "tag hung" }] : []}
              height={190}
              title="Each day is a separate simulated recording; the shaded band is the healthy baseline envelope."
            />
            <div className="mt-4">
              <Waterfall3D params={params} height={320} />
            </div>
          </div>
        )}
      </main>

      <aside className="flex flex-col gap-6" aria-label="Features and data quality">
        <PhoneRecorder
          onReady={() => {
            setSource("imported");
            setChannel(2);
            setRange(null);
            setPeak(null);
          }}
        />
        {feats && active && (
          <section className="instrument rounded-[2px] p-4">
            <PanelHead aside={<ProvenanceMark kind="calculated" />}>Features</PanelHead>
            <p className="mt-1 font-mono text-[10.5px] text-fg-faint">{range ? `Window ${range[0].toFixed(3)} to ${range[1].toFixed(3)} s` : "Whole recording"}</p>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5">
              <Feat k="RMS" v={feats.rms.toFixed(4)} u={ch!.unit} />
              <Feat k="Peak" v={feats.peak.toFixed(4)} u={ch!.unit} />
              <Feat k="Peak to peak" v={feats.p2p.toFixed(4)} u={ch!.unit} />
              <Feat k="Crest factor" v={feats.crest.toFixed(2)} />
              <Feat k="Kurtosis" v={feats.kurtosis.toFixed(2)} hint="3 for Gaussian noise" />
              {!isCurrent && !lowRate && defect && <Feat k="Env. at BPFO" v={defect.bpfo.amp.toFixed(4)} u={ch!.unit} hint={`${(defect.bpfo.amp / Math.max(defect.floor, 1e-9)).toFixed(1)}x floor`} />}
              {!isCurrent && !lowRate && defect && <Feat k="Env. at BPFI" v={defect.bpfi.amp.toFixed(4)} u={ch!.unit} />}
              {!isCurrent && !lowRate && <Feat k="BPFO" v={active.freqs.bpfo.toFixed(1)} u="Hz" hint="from geometry" />}
            </dl>
          </section>
        )}

        {peak != null && (
          <section className="mat-paper rounded-[1px] p-4 text-ink">
            <div className="flex items-center justify-between">
              <span className="font-display text-[14px] font-semibold uppercase tracking-[0.06em]">Selected peak</span>
              <span className="font-mono text-[12px]">{peak.toFixed(1)} Hz</span>
            </div>
            {active?.kind === "sim" ? (
              assoc ? (
                <>
                  <p className="mt-1.5 text-[13.5px] leading-snug">
                    {assoc.label}: {componentLabel(assoc.componentId).toLowerCase()}.
                  </p>
                  <p className="mt-1 font-mono text-[10.5px] text-ink-soft">{assoc.reason}</p>
                  <button type="button" onClick={showInMachine} className="mt-3 inline-flex items-center gap-1.5 bg-graphite px-3 py-1.5 font-display text-[12.5px] font-semibold uppercase tracking-[0.06em] text-paper hover:bg-steel">
                    <Crosshair size={14} /> Show in machine
                  </button>
                </>
              ) : (
                <p className="mt-1.5 text-[13px]">No configured fault frequency within tolerance.</p>
              )
            ) : (
              <p className="mt-1.5 text-[13px] leading-snug">
                {active && Math.abs(peak - active.freqs.bpfo) < 4
                  ? "Matches the outer-race frequency of the 6205 test bearing."
                  : active && Math.abs(peak - active.freqs.fr) < 2
                    ? "Matches shaft speed."
                    : "Component mapping needs a configured machine; this recording has no machine profile."}
              </p>
            )}
          </section>
        )}

        {quality && active && (
          <section className="instrument rounded-[2px] p-4">
            <PanelHead aside={<span className={clsx("font-mono text-[11px] uppercase", quality.verdict === "good" ? "text-ok" : quality.verdict === "usable" ? "text-inspect" : "text-stop")}>{quality.verdict}</span>}>Data quality</PanelHead>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5">
              <Feat k="Sampling rate" v={active.fs.toLocaleString("en-IN")} u="Hz" />
              <Feat k="Samples" v={quality.samples.toLocaleString("en-IN")} />
              <Feat k="Duration" v={quality.durationS.toFixed(3)} u="s" />
              <Feat k="Missing" v={String(quality.missing)} />
              <Feat k="Clipped" v={String(quality.clipped)} />
              <Feat k="Noise floor" v={quality.noiseFloorG.toFixed(4)} u={ch!.unit} />
            </dl>
            <ul className="mt-3 flex flex-col gap-1 text-[12.5px] leading-snug text-fg-dim">
              {quality.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </section>
        )}

        {active && (
          <section className="text-[12.5px] leading-relaxed text-fg-faint">
            <p>{active.note}</p>
            {active.kind === "cwru" && (
              <a href="https://engineering.case.edu/bearingdatacenter" target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-signal underline-offset-4 hover:underline">
                CWRU Bearing Data Center <ArrowSquareOut size={12} />
              </a>
            )}
            {active.kind === "sim" && (
              <p className="mt-1">
                Operating state: {analysis.state}. Baseline {analysis.baseline.version}, {analysis.baseline.samples} healthy windows at matched speed, load and feed.
              </p>
            )}
          </section>
        )}
      </aside>
    </div>
  );
}

function Feat({ k, v, u, hint }: { k: string; v: string; u?: string; hint?: string }) {
  return (
    <div className="flex flex-col">
      <dt className="text-[11.5px] text-fg-faint">{k}</dt>
      <dd className="font-mono text-[13px] tabular-nums text-fg">
        {v}
        {u && <span className="ml-1 text-[10px] text-fg-faint">{u}</span>}
      </dd>
      {hint && <span className="text-[10.5px] text-fg-faint">{hint}</span>}
    </div>
  );
}
