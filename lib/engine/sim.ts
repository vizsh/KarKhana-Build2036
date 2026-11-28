/*
  CNC-04 mechanical simulation. Everything here is SIMULATED and deterministic:
  the same parameters and seed always produce the same signals.

  Two coupled models:
  1. X-axis ball-screw drive: trapezoidal command -> backlash (lost motion on reversal)
     -> first-order servo lag -> actual position. Error, servo load proxy and an axis
     vibration proxy are derived from that motion.
  2. Spindle housing vibration: 1x running speed (imbalance), 2x (misalignment),
     bearing outer-race impacts at BPFO exciting a housing resonance, ball-screw
     ball-pass content, reversal impacts and sensor noise.
*/

import { bearingFrequencies } from "./dsp";

export type SimParams = {
  /** spindle bearing outer-race wear, 0 healthy to 1 severe */
  bearingWear: number;
  /** X-axis backlash in micrometres */
  backlashUm: number;
  /** X-axis feed rate in mm/min */
  feed: number;
  /** cutting load, 0..1 */
  load: number;
  /** spindle speed in rpm */
  rpm: number;
  /** programmed X stroke (position command), mm */
  strokeMm: number;
  seed: number;
};

export const NORMAL: SimParams = { bearingWear: 0, backlashUm: 6, feed: 3000, load: 0.5, rpm: 6000, strokeMm: 72, seed: 7 };
export const DEGRADED: SimParams = { bearingWear: 0.72, backlashUm: 48, feed: 3000, load: 0.5, rpm: 6000, strokeMm: 72, seed: 7 };

/* Spindle front bearing (angular contact, synthetic geometry for the demo machine) */
export const SPINDLE_BEARING = { n: 18, d: 11.1, D: 92, contactDeg: 15, label: "7014-class angular contact (simulated geometry)" };
/* X-axis ball screw */
export const BALLSCREW = { leadMm: 10, balls: 30, strokeMm: 120, ballDiaMm: 4.76, pitchDiaMm: 32 };

export const VIB_FS = 12800;
export const VIB_N = 16384;
export const AXIS_FS = 1000;
export const AXIS_SECONDS = 6;
export const RESONANCE_HZ = 3200;
/** identified servo lag of the X axis (from drive tuning), seconds */
export const SERVO_TAU = 0.0015;
/** effective lag of the discrete servo model at AXIS_FS (what a ramp actually sees) */
export const SERVO_LAG_EFFECTIVE = (() => {
  const alpha = 1 - Math.exp(-1 / (1000 * SERVO_TAU));
  return (1 / 1000) * (1 / alpha - 1);
})();

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gauss(rand: () => number) {
  const u = Math.max(rand(), 1e-12);
  const v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export type AxisTrace = {
  fs: number;
  t: Float64Array;
  cmd: Float64Array; // mm
  act: Float64Array; // mm
  err: Float64Array; // micrometres
  dir: Int8Array; // +1, -1, 0
  load: Float64Array; // servo load proxy, % of rated
  vib: Float64Array; // axis vibration proxy (g rms, 20 ms window)
  screwAngle: Float64Array; // radians, for animation
  reversals: number[]; // sample indices
};

/** Trapezoidal back-and-forth X move with backlash and servo lag. */
export function simulateAxis(p: SimParams): AxisTrace {
  const fs = AXIS_FS;
  const n = AXIS_SECONDS * fs;
  const v = p.feed / 60; // mm/s
  const acc = 1500; // mm/s^2
  const stroke = Math.max(10, Math.min(BALLSCREW.strokeMm, p.strokeMm));
  const tau = SERVO_TAU; // servo lag time constant, s
  const b = p.backlashUm / 1000; // mm
  const rand = mulberry32(p.seed * 31 + 3);

  const t = new Float64Array(n);
  const cmd = new Float64Array(n);
  const act = new Float64Array(n);
  const err = new Float64Array(n);
  const dir = new Int8Array(n);
  const load = new Float64Array(n);
  const vib = new Float64Array(n);
  const screwAngle = new Float64Array(n);
  const reversals: number[] = [];

  // command: integrate a velocity profile that reverses at the stroke ends
  let x = 10;
  let vel = 0;
  let target = 1;
  for (let i = 0; i < n; i++) {
    const dt = 1 / fs;
    const goal = target * v;
    const dv = Math.max(-acc * dt, Math.min(acc * dt, goal - vel));
    vel += dv;
    x += vel * dt;
    if (target > 0 && x >= 10 + stroke) target = -1;
    if (target < 0 && x <= 10) target = 1;
    t[i] = i / fs;
    cmd[i] = x;
    dir[i] = vel > 1e-6 ? 1 : vel < -1e-6 ? -1 : 0;
    if (i > 0 && dir[i] !== 0 && dir[i - 1] !== 0 && dir[i] !== dir[i - 1]) reversals.push(i);
  }

  // backlash (play operator) followed by first-order servo lag
  let y = cmd[0];
  let a = cmd[0];
  const alpha = 1 - Math.exp(-1 / (fs * tau));
  for (let i = 0; i < n; i++) {
    const u = cmd[i];
    if (u - y > b / 2) y = u - b / 2;
    else if (y - u > b / 2) y = u + b / 2;
    a += alpha * (y - a);
    act[i] = a;
    err[i] = (u - a) * 1000; // micrometres
  }

  // servo load proxy and vibration proxy
  const friction = 18 + 22 * (p.backlashUm / 120); // % rated; a worn nut adds friction variation
  let angle = 0;
  const win = Math.round(0.02 * fs);
  const sq = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const accel = i > 1 ? ((act[i] - 2 * act[i - 1] + act[i - 2]) * fs * fs) / 1000 : 0; // m/s^2
    const vNow = i > 0 ? (act[i] - act[i - 1]) * fs : 0; // mm/s
    angle += ((vNow / BALLSCREW.leadMm) * 2 * Math.PI) / fs;
    screwAngle[i] = angle;
    const base = 6 + 30 * p.load + friction * Math.min(1, Math.abs(vNow) / Math.max(v, 1)) + Math.abs(accel) * 4;
    load[i] = base + gauss(rand) * 0.6;
    // vibration proxy: ball-pass ripple grows with play; reversal knock ~ backlash
    const fScrew = Math.abs(vNow) / BALLSCREW.leadMm;
    const ripple = 0.01 + 0.25 * (p.backlashUm / 120) * Math.abs(Math.sin(2 * Math.PI * fScrew * BALLSCREW.balls * 0.45 * t[i]));
    sq[i] = ripple * ripple + gauss(rand) ** 2 * 0.0004;
  }
  for (const r of reversals) {
    const knock = 0.04 + 0.9 * (p.backlashUm / 120) ** 1.2;
    for (let k = 0; k < 40 && r + k < n; k++) sq[r + k] += (knock * Math.exp(-k / 8)) ** 2;
  }
  let acc2 = 0;
  for (let i = 0; i < n; i++) {
    acc2 += sq[i];
    if (i >= win) acc2 -= sq[i - win];
    vib[i] = Math.sqrt(acc2 / Math.min(i + 1, win));
  }

  return { fs, t, cmd, act, err, dir, load, vib, screwAngle, reversals };
}

export type VibTrace = {
  fs: number;
  x: Float64Array; // radial, g
  y: Float64Array; // tangential, g
  z: Float64Array; // axial, g
  current: Float64Array; // spindle drive phase current, A (resampled to VIB_FS)
  freqs: ReturnType<typeof bearingFrequencies>;
  tempC: number;
};

/** Spindle housing triaxial vibration and spindle-drive current. */
export function simulateSpindle(p: SimParams, samples = VIB_N): VibTrace {
  const fs = VIB_FS;
  const fr = p.rpm / 60;
  const freqs = bearingFrequencies(fr, SPINDLE_BEARING.n, SPINDLE_BEARING.d, SPINDLE_BEARING.D, SPINDLE_BEARING.contactDeg);
  const rand = mulberry32(p.seed);
  const x = new Float64Array(samples);
  const y = new Float64Array(samples);
  const z = new Float64Array(samples);
  const cur = new Float64Array(samples);

  const imb = 0.06 + 0.04 * p.load;
  const mis = 0.025;
  const w = p.bearingWear;
  const impactAmp = 0.015 + 1.6 * Math.pow(w, 1.6);
  const decay = 1 / 0.00045; // housing resonance damping
  const wres = 2 * Math.PI * RESONANCE_HZ;

  // outer-race impacts: fixed defect, so impacts are periodic at BPFO with ~1% slip jitter
  const impacts: number[] = [];
  let ti = rand() / freqs.bpfo;
  const T = samples / fs;
  while (ti < T) {
    impacts.push(ti);
    ti += (1 / freqs.bpfo) * (1 + (rand() - 0.5) * 0.02);
  }

  const noise = 0.018;
  for (let i = 0; i < samples; i++) {
    const t = i / fs;
    const s1 = imb * Math.sin(2 * Math.PI * fr * t + 0.4);
    const s2 = mis * Math.sin(2 * Math.PI * 2 * fr * t + 1.1);
    x[i] = s1 + s2 + noise * gauss(rand);
    y[i] = 0.8 * imb * Math.cos(2 * Math.PI * fr * t + 0.4) + 0.6 * mis * Math.sin(2 * Math.PI * 2 * fr * t) + noise * gauss(rand);
    z[i] = 0.5 * mis * Math.sin(2 * Math.PI * 2 * fr * t + 0.2) + 0.012 * Math.sin(2 * Math.PI * fr * t) + noise * gauss(rand);
  }
  // add decaying resonance bursts per impact (mostly radial)
  const burstLen = Math.round(0.004 * fs);
  for (const t0 of impacts) {
    const i0 = Math.round(t0 * fs);
    const a = impactAmp * (0.85 + 0.3 * rand());
    for (let k = 0; k < burstLen && i0 + k < samples; k++) {
      const tk = k / fs;
      const v = a * Math.exp(-decay * tk) * Math.sin(wres * tk);
      x[i0 + k] += v;
      y[i0 + k] += 0.45 * v;
      z[i0 + k] += 0.2 * v;
    }
  }

  // spindle drive current: 50 Hz supply, amplitude from load plus friction from wear
  const irms = 9 + 9 * p.load + 2.2 * w;
  for (let i = 0; i < samples; i++) {
    const t = i / fs;
    const mod = 1 + 0.015 * Math.sin(2 * Math.PI * fr * t) + 0.01 * w * Math.sin(2 * Math.PI * freqs.bpfo * t);
    cur[i] = irms * Math.SQRT2 * mod * Math.sin(2 * Math.PI * 50 * t) + 0.08 * gauss(rand);
  }

  const tempC = 31 + 9 * p.load + 17 * Math.pow(w, 1.3);
  return { fs, x, y, z, current: cur, freqs, tempC };
}

/** Bearing temperature trend over 30 simulated days for a linear wear path from 0 to `to`. */
export function wearHistory(to: SimParams, days = 30) {
  const rand = mulberry32(to.seed + 99);
  const out: { day: number; wear: number; tempC: number }[] = [];
  for (let d = 0; d <= days; d++) {
    const f = d / days;
    const wear = to.bearingWear * Math.pow(f, 1.8);
    out.push({ day: d, wear, tempC: 31 + 9 * to.load + 17 * Math.pow(wear, 1.3) + gauss(rand) * 0.4 });
  }
  return out;
}
