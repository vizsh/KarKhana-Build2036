/* Phone accelerometer helpers (DeviceMotion samples arrive at irregular times). */

export type Raw = { t: number; x: number; y: number; z: number };

/** Resample irregular samples onto a uniform grid at their mean rate, by linear interpolation. */
export function resampleUniform(raw: Raw[]) {
  const t0 = raw[0].t;
  const span = (raw[raw.length - 1].t - t0) / 1000;
  const fs = (raw.length - 1) / span;
  const n = Math.floor(span * fs);
  const out = { x: new Float64Array(n), y: new Float64Array(n), z: new Float64Array(n) };
  let j = 0;
  for (let i = 0; i < n; i++) {
    const t = t0 + (i / fs) * 1000;
    while (j < raw.length - 2 && raw[j + 1].t < t) j++;
    const a = raw[j];
    const b = raw[j + 1];
    const f = b.t > a.t ? (t - a.t) / (b.t - a.t) : 0;
    out.x[i] = a.x + (b.x - a.x) * f;
    out.y[i] = a.y + (b.y - a.y) * f;
    out.z[i] = a.z + (b.z - a.z) * f;
  }
  for (const k of ["x", "y", "z"] as const) {
    const m = out[k].reduce((s, v) => s + v, 0) / n;
    for (let i = 0; i < n; i++) out[k][i] -= m;
  }
  const gaps = raw.slice(1).map((r, i) => r.t - raw[i].t);
  const meanGap = gaps.reduce((s, g) => s + g, 0) / gaps.length;
  const jitter = Math.sqrt(gaps.reduce((s, g) => s + (g - meanGap) ** 2, 0) / gaps.length);
  return { fs, ...out, jitterMs: jitter, maxGapMs: Math.max(...gaps) };
}
