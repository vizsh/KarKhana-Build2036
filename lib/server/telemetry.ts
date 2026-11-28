import { amplitudeNear, amplitudeSpectrum, bandpass, bearingFrequencies, envelope, findPeaks, noiseFloor, timeFeatures } from "@/lib/engine/dsp";
import { assessQuality } from "@/lib/engine/analyze";
import type { TelemetryIn, TelemetrySummary } from "./contracts";

/** Server-side analysis of one telemetry packet. The same DSP the browser runs. */
export function summarise(t: TelemetryIn, receivedAt: number): TelemetrySummary {
  const x = Float64Array.from(t.samples);
  const q = assessQuality(x, t.fs);
  const f = timeFeatures(x);
  const spec = amplitudeSpectrum(x, t.fs);
  const peaks = findPeaks(spec, { fmin: spec.df * 2, fmax: t.fs / 2.2, count: 8, minRel: 0.05 }).map((p) => ({ hz: round(p.freq, 2), amp: round(p.amp, 6) }));

  let defect: TelemetrySummary["defect"];
  if (t.rpm && t.bearing && t.fs >= 4000) {
    const bf = bearingFrequencies(t.rpm / 60, t.bearing.n, t.bearing.d, t.bearing.D, t.bearing.contactDeg);
    const lo = Math.min(2000, t.fs * 0.2);
    const hi = Math.min(5000, t.fs * 0.45);
    const env = amplitudeSpectrum(envelope(bandpass(x, t.fs, lo, hi, 97)), t.fs);
    defect = {
      bpfoHz: round(bf.bpfo, 2),
      bpfoEnv: round(amplitudeNear(env, bf.bpfo, 4).amp, 6),
      bpfiHz: round(bf.bpfi, 2),
      bpfiEnv: round(amplitudeNear(env, bf.bpfi, 4).amp, 6),
      floor: round(noiseFloor(env, 20, lo / 2), 6),
    };
  }

  // 400-point min/max preview so a list can draw the trace without the raw samples
  const preview: number[] = [];
  const step = Math.max(1, Math.floor(x.length / 200));
  for (let i = 0; i < x.length; i += step) {
    let lo = Infinity;
    let hi = -Infinity;
    for (let j = i; j < Math.min(x.length, i + step); j++) {
      lo = Math.min(lo, x[j]);
      hi = Math.max(hi, x[j]);
    }
    preview.push(round(lo, 5), round(hi, 5));
  }

  return {
    machineId: t.machineId,
    channel: t.channel,
    unit: t.unit,
    fs: t.fs,
    samples: x.length,
    durationS: round(x.length / t.fs, 4),
    receivedAt,
    source: t.source ?? "unspecified",
    quality: { verdict: q.verdict, notes: q.notes, clipped: q.clipped, flatline: q.flatline },
    features: { rms: round(f.rms, 6), peak: round(f.peak, 6), crest: round(f.crest, 3), kurtosis: round(f.kurtosis, 3) },
    peaks,
    defect,
    preview,
  };
}

const round = (v: number, d: number) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : 0);
