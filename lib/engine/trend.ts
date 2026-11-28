import { spindleFeatures } from "./analyze";
import { simulateSpindle, type SimParams } from "./sim";

export type TrendPoint = { day: number; wear: number; rms: number; kurtosis: number; bpfoEnv: number; tempC: number };

const cache = new Map<string, TrendPoint[]>();

/**
 * 30 simulated days for CNC-04: bearing wear grows from 0 to the scenario's level along a
 * power curve; each day's features are computed from that day's simulated signal.
 */
export function wearTrend(p: SimParams, days = 30): TrendPoint[] {
  const key = `${p.bearingWear}|${p.rpm}|${p.load}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const out: TrendPoint[] = [];
  for (let d = 0; d <= days; d++) {
    const wear = p.bearingWear * Math.pow(d / days, 1.8);
    const v = simulateSpindle({ ...p, bearingWear: wear, seed: 500 + d }, 8192);
    const { f } = spindleFeatures(v);
    out.push({ day: d, wear, rms: f.rms, kurtosis: f.kurtosis, bpfoEnv: f.bpfoEnv, tempC: f.tempC });
  }
  cache.set(key, out);
  return out;
}

/** First day a series exceeds a threshold, if any. */
export function firstCrossing(values: number[], threshold: number) {
  const i = values.findIndex((v) => v > threshold);
  return i < 0 ? null : i;
}
