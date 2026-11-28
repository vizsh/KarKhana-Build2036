import { spindleFeatures } from "./analyze";
import { simulateSpindle, type SimParams } from "./sim";
import type { TrendPoint } from "./trend";

/**
 * Experimental time-to-alarm estimate. Not a remaining-useful-life model.
 *
 * Fits ln(feature) = a + b * day by least squares to the most recent window (up to 12 days)
 * after the feature has clearly left its starting level, then extrapolates from the smoothed
 * latest value to an alarm level. A second, slower growth model (a power law in time) is fitted
 * to the same window. The band spans both models and each slope's 90% standard-error range,
 * so it shows model disagreement as well as noise.
 * The alarm level is the feature value the simulator produces at full bearing wear, so the
 * estimate is only as meaningful as the simulation itself.
 */
export type Prognosis =
  | { kind: "none"; reason: string }
  | {
      kind: "trend";
      threshold: number;
      fitFrom: number;
      a: number;
      b: number;
      seB: number;
      r2: number;
      daysLeft: number;
      lo: number;
      hi: number;
      doublingDays: number;
      powerDays: number;
      points: { day: number; v: number; fitted: boolean }[];
      alreadyAbove: boolean;
    };

const thresholdCache = new Map<string, number>();

/** BPFO envelope amplitude at end-of-life wear (1.0) for this operating point. */
export function alarmLevel(p: SimParams) {
  const key = `${p.rpm}|${p.load}`;
  const hit = thresholdCache.get(key);
  if (hit !== undefined) return hit;
  const v = simulateSpindle({ ...p, bearingWear: 1, seed: 991 }, 8192);
  const t = spindleFeatures(v).f.bpfoEnv;
  thresholdCache.set(key, t);
  return t;
}

const HORIZON = 365;
const Z90 = 1.645;

export function timeToAlarm(trend: TrendPoint[], threshold: number): Prognosis {
  const pts = trend.map((t) => ({ day: t.day, v: t.bpfoEnv }));
  if (pts.length < 8) return { kind: "none", reason: "Fewer than 8 days of history." };
  const start = pts.slice(0, 4).reduce((s, p) => s + p.v, 0) / 4;
  const rise = pts.findIndex((p) => p.v > start * 2);
  const recent = pts.slice(-3).reduce((s, p) => s + p.v, 0) / 3;
  if (rise < 0 || pts.length - rise < 5 || recent < start * 3)
    return { kind: "none", reason: "No sustained rise above the starting level, so there is no trend to extrapolate." };
  const from = Math.max(rise, pts.length - 12);

  const fit = pts.slice(from).filter((p) => p.v > 0);
  const n = fit.length;
  const xs = fit.map((p) => p.day);
  const ys = fit.map((p) => Math.log(p.v));
  const mx = xs.reduce((s, x) => s + x, 0) / n;
  const my = ys.reduce((s, y) => s + y, 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    sxx += (xs[i] - mx) ** 2;
    sxy += (xs[i] - mx) * (ys[i] - my);
  }
  const b = sxy / sxx;
  const a = my - b * mx;
  let sse = 0;
  let sst = 0;
  for (let i = 0; i < n; i++) {
    sse += (ys[i] - (a + b * xs[i])) ** 2;
    sst += (ys[i] - my) ** 2;
  }
  const seB = Math.sqrt(sse / Math.max(1, n - 2) / sxx);
  const r2 = sst > 0 ? 1 - sse / sst : 0;
  if (!(b > 0)) return { kind: "none", reason: "The fitted trend is flat or falling." };
  if (r2 < 0.6) return { kind: "none", reason: `The rise is too noisy to extrapolate (fit R² ${r2.toFixed(2)}).` };

  const last = pts[pts.length - 1];
  // power-law alternative: ln v = c + k ln(day)
  const lx = xs.map((x) => Math.log(Math.max(1, x)));
  const mlx = lx.reduce((s2, x) => s2 + x, 0) / n;
  let lxx = 0;
  let lxy = 0;
  for (let i = 0; i < n; i++) {
    lxx += (lx[i] - mlx) ** 2;
    lxy += (lx[i] - mlx) * (ys[i] - my);
  }
  const k = lxy / lxx;
  let psse = 0;
  for (let i = 0; i < n; i++) psse += (ys[i] - (my + k * (lx[i] - mlx))) ** 2;
  const seK = Math.sqrt(psse / Math.max(1, n - 2) / lxx);
  const lnT = Math.log(threshold);
  // anchor the extrapolation at the smoothed latest value, not a single noisy day
  const yLast = Math.log(recent);
  const daysAt = (slope: number) => (slope > 0 ? Math.max(0, (lnT - yLast) / slope) : Infinity);
  const alreadyAbove = recent >= threshold;
  const powAt = (kk: number) => (kk > 0 ? Math.max(0, last.day * Math.pow(threshold / recent, 1 / kk) - last.day) : Infinity);
  const cap = (d: number) => Math.min(HORIZON, d);
  const daysLeft = alreadyAbove ? 0 : cap(daysAt(b));
  const powerDays = alreadyAbove ? 0 : cap(powAt(k));
  const lo = alreadyAbove ? 0 : cap(Math.min(daysAt(b + Z90 * seB), powAt(k + Z90 * seK)));
  const hi = alreadyAbove ? 0 : cap(Math.max(daysAt(b - Z90 * seB), powAt(k - Z90 * seK)));

  return {
    kind: "trend",
    threshold,
    fitFrom: pts[from].day,
    a,
    b,
    seB,
    r2,
    daysLeft,
    lo,
    hi,
    doublingDays: Math.LN2 / b,
    powerDays,
    points: pts.map((p, i) => ({ ...p, fitted: i >= from })),
    alreadyAbove,
  };
}
