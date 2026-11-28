/*
  Deterministic, explainable analysis pipeline.
  validate -> operating state -> features -> baseline -> robust scores -> hypotheses -> evidence
  No numbers here come from a language model.
*/

import {
  amplitudeNear,
  amplitudeSpectrum,
  bandpass,
  envelope,
  noiseFloor,
  robustZ,
  timeFeatures,
  type Spectrum,
} from "./dsp";
import { NORMAL, SERVO_LAG_EFFECTIVE, simulateAxis, simulateSpindle, type AxisTrace, type SimParams, type VibTrace } from "./sim";

export type Provenance = "observed" | "calculated" | "inferred" | "simulated";

export type Quality = {
  fs: number;
  samples: number;
  durationS: number;
  missing: number;
  clipped: number;
  flatline: boolean;
  noiseFloorG: number;
  verdict: "good" | "usable" | "poor";
  notes: string[];
};

export function assessQuality(x: ArrayLike<number>, fs: number, rangeG = 16): Quality {
  let missing = 0;
  let clipped = 0;
  let mn = Infinity;
  let mx = -Infinity;
  for (let i = 0; i < x.length; i++) {
    const v = x[i];
    if (!Number.isFinite(v)) {
      missing++;
      continue;
    }
    if (Math.abs(v) >= rangeG * 0.98) clipped++;
    mn = Math.min(mn, v);
    mx = Math.max(mx, v);
  }
  const flatline = mx - mn < 1e-6;
  // noise floor: median absolute first difference / sqrt(2)
  const d: number[] = [];
  for (let i = 1; i < x.length; i += 7) d.push(Math.abs(x[i] - x[i - 1]));
  d.sort((a, b) => a - b);
  const noise = (d[Math.floor(d.length / 2)] ?? 0) / Math.SQRT2;
  const notes: string[] = [];
  if (missing) notes.push(`${missing} missing samples`);
  if (clipped) notes.push(`${clipped} samples at sensor range limit`);
  if (flatline) notes.push("Signal is flat: sensor may be disconnected");
  const verdict = flatline || clipped > x.length * 0.001 || missing > x.length * 0.01 ? "poor" : missing || clipped ? "usable" : "good";
  if (!notes.length) notes.push("Continuous, unclipped, sampling rate consistent");
  return { fs, samples: x.length, durationS: x.length / fs, missing, clipped, flatline, noiseFloorG: noise, verdict, notes };
}

export type SpindleFeatures = {
  rms: number;
  peak: number;
  p2p: number;
  crest: number;
  kurtosis: number;
  a1x: number;
  a2x: number;
  bpfoEnv: number;
  bpfoRatio: number;
  currentRms: number;
  tempC: number;
};

export type AxisFeatures = {
  lostMotionUm: number;
  reversalVibG: number;
  cruiseErrUm: number;
  loadMeanPct: number;
};

export type SpectraBundle = { spec: Spectrum; envSpec: Spectrum };

export function spindleSpectra(x: ArrayLike<number>, fs: number, band: [number, number]): SpectraBundle {
  const spec = amplitudeSpectrum(x, fs);
  const bp = bandpass(x, fs, band[0], band[1], 97);
  const env = envelope(bp);
  const envSpec = amplitudeSpectrum(env, fs);
  return { spec, envSpec };
}

export function spindleFeatures(v: VibTrace, spectra?: SpectraBundle): { f: SpindleFeatures; spectra: SpectraBundle } {
  const s = spectra ?? spindleSpectra(v.x, v.fs, [2400, 4200]);
  const tf = timeFeatures(v.x);
  const bp = amplitudeNear(s.envSpec, v.freqs.bpfo, 4);
  const floor = noiseFloor(s.envSpec, 200, 2400);
  const cur = timeFeatures(v.current);
  return {
    f: {
      rms: tf.rms,
      peak: tf.peak,
      p2p: tf.p2p,
      crest: tf.crest,
      kurtosis: tf.kurtosis,
      a1x: amplitudeNear(s.spec, v.freqs.fr, 1.5).amp,
      a2x: amplitudeNear(s.spec, 2 * v.freqs.fr, 1.5).amp,
      bpfoEnv: bp.amp,
      bpfoRatio: floor > 0 ? bp.amp / floor : 0,
      currentRms: cur.std,
      tempC: v.tempC,
    },
    spectra: s,
  };
}

export function axisFeatures(a: AxisTrace): AxisFeatures {
  const fs = a.fs;
  const look = Math.round(0.08 * fs);
  const peaks: number[] = [];
  const vibs: number[] = [];
  for (const r of a.reversals) {
    let pk = 0;
    let vb = 0;
    for (let k = 0; k < look && r + k < a.err.length; k++) {
      pk = Math.max(pk, Math.abs(a.err[r + k]));
      vb = Math.max(vb, a.vib[r + k]);
    }
    peaks.push(pk);
    vibs.push(vb);
  }
  // Cruise error per direction, far from reversals. With backlash b and servo lag tau,
  // err(+) - err(-) = 2 v tau + b, so b = err(+) - err(-) - 2 v tau.
  let sp = 0;
  let cp = 0;
  let sm = 0;
  let cm = 0;
  let ls = 0;
  let vsum = 0;
  let vc = 0;
  for (let i = 1; i < a.err.length; i++) {
    ls += a.load[i];
    const near = a.reversals.some((r) => Math.abs(i - r) < fs * 0.25);
    if (near || a.dir[i] === 0) continue;
    const v = Math.abs(a.cmd[i] - a.cmd[i - 1]) * fs; // mm/s
    vsum += v;
    vc++;
    if (a.dir[i] > 0) {
      sp += a.err[i];
      cp++;
    } else {
      sm += a.err[i];
      cm++;
    }
  }
  const errPlus = cp ? sp / cp : 0;
  const errMinus = cm ? sm / cm : 0;
  const vCruise = vc ? vsum / vc : 0;
  const lost = errPlus - errMinus - 2 * vCruise * SERVO_LAG_EFFECTIVE * 1000;
  const cruise = (Math.abs(errPlus) + Math.abs(errMinus)) / 2;
  void peaks;
  return {
    lostMotionUm: Math.max(0, lost),
    reversalVibG: vibs.length ? vibs.reduce((x, y) => x + y, 0) / vibs.length : 0,
    cruiseErrUm: cruise,
    loadMeanPct: ls / a.err.length,
  };
}

/* ---------- Baseline: matched operating state, healthy machine ---------- */

export type Baseline = {
  key: string;
  samples: number;
  state: string;
  spindle: Record<keyof SpindleFeatures, number[]>;
  axis: Record<keyof AxisFeatures, number[]>;
  version: string;
};

const baselineCache = new Map<string, Baseline>();

export function buildBaseline(p: SimParams, runs = 8): Baseline {
  const key = `${p.rpm}|${p.load}|${p.feed}`;
  const hit = baselineCache.get(key);
  if (hit) return hit;
  const sp: Partial<Record<keyof SpindleFeatures, number[]>> = {};
  const ax: Partial<Record<keyof AxisFeatures, number[]>> = {};
  for (let r = 0; r < runs; r++) {
    const q: SimParams = { ...NORMAL, rpm: p.rpm, load: p.load, feed: p.feed, seed: 1000 + r * 17 };
    const { f } = spindleFeatures(simulateSpindle(q, 8192));
    const af = axisFeatures(simulateAxis(q));
    for (const k of Object.keys(f) as (keyof SpindleFeatures)[]) (sp[k] ??= []).push(f[k]);
    for (const k of Object.keys(af) as (keyof AxisFeatures)[]) (ax[k] ??= []).push(af[k]);
  }
  const b: Baseline = {
    key,
    samples: runs,
    state: "Running, matched speed, load and feed",
    spindle: sp as Baseline["spindle"],
    axis: ax as Baseline["axis"],
    version: `bl-${key.replaceAll("|", "-")}-v1`,
  };
  baselineCache.set(key, b);
  return b;
}

/* ---------- Hypotheses ---------- */

export type EvidenceItem = {
  id: string;
  label: string;
  value: number;
  baseline: number;
  unit: string;
  z: number;
  provenance: Provenance;
  /** which chart and marker proves it */
  chart: "envelope" | "spectrum" | "waveform" | "axis" | "trend" | "current";
  markerHz?: number;
  componentId: string;
  supports: boolean;
};

export type HypothesisOut = {
  id: string;
  fault: string;
  componentId: string;
  strength: number; // 0..1, evidence strength, not a probability
  confidence: "low" | "medium" | "high";
  evidence: EvidenceItem[];
  alternatives: string[];
  limitations: string[];
  nextCheck: string;
};

const med = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

const squash = (z: number) => 1 - Math.exp(-Math.max(0, z) / 6);

function level(s: number): "low" | "medium" | "high" {
  return s > 0.72 ? "high" : s > 0.4 ? "medium" : "low";
}

export type Analysis = {
  state: "off" | "idle" | "running";
  quality: Quality;
  sf: SpindleFeatures;
  af: AxisFeatures;
  spectra: SpectraBundle;
  baseline: Baseline;
  z: Record<string, number>;
  hypotheses: HypothesisOut[];
  tag: "ok" | "inspect" | "attention" | "stop";
};

export function analyze(p: SimParams, vib: VibTrace, axis: AxisTrace): Analysis {
  const quality = assessQuality(vib.x, vib.fs);
  const { f: sf, spectra } = spindleFeatures(vib);
  const af = axisFeatures(axis);
  const baseline = buildBaseline(p);
  const z: Record<string, number> = {};
  for (const k of Object.keys(sf) as (keyof SpindleFeatures)[]) z[k] = robustZ(sf[k], baseline.spindle[k]);
  for (const k of Object.keys(af) as (keyof AxisFeatures)[]) z[k] = robustZ(af[k], baseline.axis[k]);

  const state: Analysis["state"] = sf.currentRms < 1 ? "off" : sf.currentRms < 6 ? "idle" : "running";
  const B = (k: keyof SpindleFeatures) => med(baseline.spindle[k]);
  const A = (k: keyof AxisFeatures) => med(baseline.axis[k]);

  const bearing: HypothesisOut = (() => {
    const ev: EvidenceItem[] = [
      { id: "bpfo", label: "Envelope amplitude at outer-race frequency (BPFO)", value: sf.bpfoEnv, baseline: B("bpfoEnv"), unit: "g", z: z.bpfoEnv, provenance: "calculated", chart: "envelope", markerHz: vib.freqs.bpfo, componentId: "cnc-04-brg-front", supports: z.bpfoEnv > 3 },
      { id: "kurt", label: "Kurtosis (impulsiveness)", value: sf.kurtosis, baseline: B("kurtosis"), unit: "", z: z.kurtosis, provenance: "calculated", chart: "waveform", componentId: "cnc-04-brg-front", supports: z.kurtosis > 3 },
      { id: "rms", label: "Overall vibration RMS", value: sf.rms, baseline: B("rms"), unit: "g", z: z.rms, provenance: "calculated", chart: "waveform", componentId: "cnc-04-brg-front", supports: z.rms > 3 },
      { id: "temp", label: "Bearing housing temperature", value: sf.tempC, baseline: B("tempC"), unit: "°C", z: z.tempC, provenance: "simulated", chart: "trend", componentId: "cnc-04-brg-front", supports: z.tempC > 3 },
    ];
    const s = 0.5 * squash(z.bpfoEnv) + 0.25 * squash(z.kurtosis) + 0.15 * squash(z.rms) + 0.1 * squash(z.tempC);
    return {
      id: "h-bearing",
      fault: "Possible spindle-bearing degradation (outer race)",
      componentId: "cnc-04-brg-front",
      strength: s,
      confidence: level(s),
      evidence: ev,
      alternatives: [
        "Lubrication loss in the spindle cartridge",
        "Tool or tool-holder imbalance on the current job",
        "Sensor mounting changed or loosened",
        "Change in cutting load not captured by the job record",
      ],
      limitations: [
        "Bearing geometry is a simulated assumption; confirm against the spindle maker's data",
        "One sensor position; a second axis would separate housing resonance from defect energy",
        "Baseline built from 8 matched healthy windows",
      ],
      nextCheck: "Inspect the front spindle bearing in a planned window: listen with a stethoscope, check play and grease condition.",
    };
  })();

  const backlash: HypothesisOut = (() => {
    const ev: EvidenceItem[] = [
      { id: "lost", label: "Lost motion at direction reversal", value: af.lostMotionUm, baseline: A("lostMotionUm"), unit: "µm", z: z.lostMotionUm, provenance: "calculated", chart: "axis", componentId: "cnc-04-x-screw", supports: z.lostMotionUm > 3 },
      { id: "revvib", label: "Reversal knock (axis vibration)", value: af.reversalVibG, baseline: A("reversalVibG"), unit: "g", z: z.reversalVibG, provenance: "calculated", chart: "axis", componentId: "cnc-04-x-nut", supports: z.reversalVibG > 3 },
      { id: "load", label: "Mean servo load", value: af.loadMeanPct, baseline: A("loadMeanPct"), unit: "%", z: z.loadMeanPct, provenance: "simulated", chart: "axis", componentId: "cnc-04-x-motor", supports: z.loadMeanPct > 3 },
    ];
    const s = 0.6 * squash(z.lostMotionUm) + 0.3 * squash(z.reversalVibG) + 0.1 * squash(z.loadMeanPct);
    return {
      id: "h-backlash",
      fault: "Possible X-axis backlash (ball-screw nut preload loss)",
      componentId: "cnc-04-x-screw",
      strength: s,
      confidence: level(s),
      evidence: ev,
      alternatives: ["Worn thrust bearing at the screw support", "Loose coupling between servo motor and screw", "Gib or way wear on the linear guides"],
      limitations: ["Position error is simulated from the axis model, not read from the controller", "Backlash compensation parameters are not modelled"],
      nextCheck: "Run a reversal test with a dial indicator on the table; compare to the controller's backlash compensation value.",
    };
  })();

  const imbalance: HypothesisOut = (() => {
    const ev: EvidenceItem[] = [
      { id: "1x", label: "Running-speed (1x) amplitude", value: sf.a1x, baseline: B("a1x"), unit: "g", z: z.a1x, provenance: "calculated", chart: "spectrum", markerHz: vib.freqs.fr, componentId: "cnc-04-spindle", supports: z.a1x > 3 },
      { id: "2x", label: "Twice running-speed (2x) amplitude", value: sf.a2x, baseline: B("a2x"), unit: "g", z: z.a2x, provenance: "calculated", chart: "spectrum", markerHz: 2 * vib.freqs.fr, componentId: "cnc-04-spindle", supports: z.a2x > 3 },
    ];
    const s = 0.6 * squash(z.a1x) + 0.4 * squash(z.a2x);
    return {
      id: "h-imbalance",
      fault: "Imbalance or misalignment at the spindle",
      componentId: "cnc-04-spindle",
      strength: s,
      confidence: level(s),
      evidence: ev,
      alternatives: ["Tool holder not seated", "Heavier tooling on the current job"],
      limitations: ["Phase information is not available from a single accelerometer"],
      nextCheck: "Check tool-holder seating and runout before deeper work.",
    };
  })();

  const sensor: HypothesisOut = {
    id: "h-sensor",
    fault: "Sensor or data problem",
    componentId: "cnc-04-vib-1",
    strength: quality.verdict === "good" ? 0.02 : quality.verdict === "usable" ? 0.35 : 0.9,
    confidence: quality.verdict === "good" ? "low" : quality.verdict === "usable" ? "medium" : "high",
    evidence: [],
    alternatives: [],
    limitations: [],
    nextCheck: quality.verdict === "good" ? "No action: data quality checks passed." : "Check sensor mounting, cable and range.",
  };

  const hypotheses = [bearing, backlash, imbalance, sensor].sort((a, b) => b.strength - a.strength);
  const top = hypotheses[0];
  const tag: Analysis["tag"] = top.strength > 0.85 && sf.tempC > 60 ? "stop" : top.strength > 0.72 ? "attention" : top.strength > 0.4 ? "inspect" : "ok";
  return { state, quality, sf, af, spectra, baseline, z, hypotheses, tag };
}

/* ---------- Real dataset analysis (CWRU) ---------- */

export type DatasetRecord = {
  id: string;
  source: string;
  url: string;
  condition: string;
  sensor: string;
  unit: string;
  fs: number;
  rpm: number;
  bearing: { model: string; n: number; d_in: number; D_in: number; contact_deg: number };
  samples: number[];
};
