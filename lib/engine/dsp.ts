/*
  Deterministic signal processing. No dependencies.
  All functions are pure and work on plain number arrays / Float64Arrays.
*/

export type Spectrum = { freq: Float64Array; amp: Float64Array; df: number };

const isPow2 = (n: number) => (n & (n - 1)) === 0 && n > 0;
export const nextPow2 = (n: number) => 1 << Math.ceil(Math.log2(Math.max(1, n)));

/** In-place iterative radix-2 Cooley-Tukey FFT. re/im length must be a power of two. */
export function fft(re: Float64Array, im: Float64Array, inverse = false) {
  const n = re.length;
  if (!isPow2(n)) throw new Error("FFT length must be a power of two");
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inverse ? 2 : -2) * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k;
        const b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci;
        const ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
  if (inverse) {
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
  }
}

export function hann(n: number) {
  const w = new Float64Array(n);
  for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
  return w;
}

function mean(x: ArrayLike<number>) {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i];
  return s / x.length;
}

/**
 * Single-sided amplitude spectrum with a Hann window and amplitude correction,
 * so a sine of amplitude A shows a peak of ~A at its frequency.
 */
export function amplitudeSpectrum(x: ArrayLike<number>, fs: number, n?: number): Spectrum {
  const N = n ?? (isPow2(x.length) ? x.length : nextPow2(x.length) >> 1);
  const w = hann(N);
  const m = mean(Array.from({ length: N }, (_, i) => x[i] ?? 0));
  let wsum = 0;
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    re[i] = ((x[i] ?? 0) - m) * w[i];
    wsum += w[i];
  }
  fft(re, im);
  const half = N / 2;
  const amp = new Float64Array(half);
  const freq = new Float64Array(half);
  const df = fs / N;
  for (let k = 0; k < half; k++) {
    amp[k] = ((k === 0 ? 1 : 2) * Math.hypot(re[k], im[k])) / wsum;
    freq[k] = k * df;
  }
  return { freq, amp, df };
}

/** Envelope (magnitude of the analytic signal) via FFT-based Hilbert transform. */
export function envelope(x: ArrayLike<number>): Float64Array {
  const N = nextPow2(x.length);
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  const m = mean(x);
  for (let i = 0; i < x.length; i++) re[i] = x[i] - m;
  fft(re, im);
  // analytic signal: keep DC and Nyquist, double positive, zero negative
  for (let k = 1; k < N / 2; k++) {
    re[k] *= 2;
    im[k] *= 2;
  }
  for (let k = N / 2 + 1; k < N; k++) {
    re[k] = 0;
    im[k] = 0;
  }
  fft(re, im, true);
  const env = new Float64Array(x.length);
  for (let i = 0; i < x.length; i++) env[i] = Math.hypot(re[i], im[i]);
  return env;
}

/** Simple windowed-sinc band-pass (FIR) used before envelope analysis. */
export function bandpass(x: ArrayLike<number>, fs: number, lo: number, hi: number, taps = 129): Float64Array {
  const h = new Float64Array(taps);
  const M = taps - 1;
  const w = hann(taps);
  const f1 = lo / fs;
  const f2 = hi / fs;
  for (let i = 0; i < taps; i++) {
    const k = i - M / 2;
    const s = k === 0 ? 2 * (f2 - f1) : (Math.sin(2 * Math.PI * f2 * k) - Math.sin(2 * Math.PI * f1 * k)) / (Math.PI * k);
    h[i] = s * w[i];
  }
  const y = new Float64Array(x.length);
  for (let n = 0; n < x.length; n++) {
    let acc = 0;
    for (let k = 0; k < taps; k++) {
      const idx = n - k;
      if (idx >= 0) acc += h[k] * x[idx];
    }
    y[n] = acc;
  }
  return y;
}

export type Features = {
  rms: number;
  peak: number;
  p2p: number;
  crest: number;
  kurtosis: number;
  mean: number;
  std: number;
};

/** Time-domain features. Kurtosis is the (non-excess) fourth standardised moment: 3 for Gaussian noise. */
export function timeFeatures(x: ArrayLike<number>): Features {
  const n = x.length;
  const m = mean(x);
  let s2 = 0;
  let s4 = 0;
  let sq = 0;
  let mx = -Infinity;
  let mn = Infinity;
  for (let i = 0; i < n; i++) {
    const v = x[i];
    const d = v - m;
    s2 += d * d;
    s4 += d * d * d * d;
    sq += v * v;
    if (v > mx) mx = v;
    if (v < mn) mn = v;
  }
  const variance = s2 / n;
  const rms = Math.sqrt(sq / n);
  const peak = Math.max(Math.abs(mx), Math.abs(mn));
  return {
    rms,
    peak,
    p2p: mx - mn,
    crest: rms > 0 ? peak / rms : 0,
    kurtosis: variance > 0 ? s4 / n / (variance * variance) : 0,
    mean: m,
    std: Math.sqrt(variance),
  };
}

/** Largest amplitude within +/- tol Hz of a target frequency. */
export function amplitudeNear(spec: Spectrum, f: number, tol = 3) {
  const k0 = Math.max(1, Math.floor((f - tol) / spec.df));
  const k1 = Math.min(spec.amp.length - 1, Math.ceil((f + tol) / spec.df));
  let best = 0;
  let bk = k0;
  for (let k = k0; k <= k1; k++) {
    if (spec.amp[k] > best) {
      best = spec.amp[k];
      bk = k;
    }
  }
  // Hann main-lobe energy sum (ENBW = 1.5 bins) removes scalloping loss for off-bin tones
  let e = 0;
  for (let k = Math.max(1, bk - 2); k <= Math.min(spec.amp.length - 1, bk + 2); k++) e += spec.amp[k] * spec.amp[k];
  const amp = Math.sqrt(e / 1.5);
  // parabolic interpolation of the peak location
  const a = spec.amp[bk - 1] ?? 0;
  const c = spec.amp[bk + 1] ?? 0;
  const den = a - 2 * best + c;
  const off = den !== 0 ? (0.5 * (a - c)) / den : 0;
  return { amp, freq: (bk + Math.max(-0.5, Math.min(0.5, off))) * spec.df, raw: best };
}

/** Median of the spectrum in a band: a robust local noise floor. */
export function noiseFloor(spec: Spectrum, f0: number, f1: number) {
  const vals: number[] = [];
  for (let k = 0; k < spec.amp.length; k++) if (spec.freq[k] >= f0 && spec.freq[k] <= f1) vals.push(spec.amp[k]);
  vals.sort((a, b) => a - b);
  return vals.length ? vals[Math.floor(vals.length / 2)] : 0;
}

/** Local maxima above a threshold, strongest first. */
export function findPeaks(spec: Spectrum, opts: { fmin?: number; fmax?: number; count?: number; minRel?: number } = {}) {
  const { fmin = 0, fmax = Infinity, count = 8, minRel = 0.05 } = opts;
  let mx = 0;
  for (let k = 1; k < spec.amp.length; k++) if (spec.freq[k] >= fmin && spec.freq[k] <= fmax) mx = Math.max(mx, spec.amp[k]);
  const peaks: { freq: number; amp: number; k: number }[] = [];
  for (let k = 2; k < spec.amp.length - 2; k++) {
    const f = spec.freq[k];
    if (f < fmin || f > fmax) continue;
    const a = spec.amp[k];
    if (a < mx * minRel) continue;
    if (a > spec.amp[k - 1] && a >= spec.amp[k + 1] && a > spec.amp[k - 2] && a >= spec.amp[k + 2]) peaks.push({ freq: f, amp: a, k });
  }
  peaks.sort((a, b) => b.amp - a.amp);
  return peaks.slice(0, count);
}

/** Short-time Fourier transform magnitude (dB) for a spectrogram. */
export function spectrogram(x: ArrayLike<number>, fs: number, win = 512, hop = 256) {
  const w = hann(win);
  const frames: Float32Array[] = [];
  const times: number[] = [];
  for (let s = 0; s + win <= x.length; s += hop) {
    const re = new Float64Array(win);
    const im = new Float64Array(win);
    for (let i = 0; i < win; i++) re[i] = x[s + i] * w[i];
    fft(re, im);
    const row = new Float32Array(win / 2);
    for (let k = 0; k < win / 2; k++) row[k] = 20 * Math.log10(Math.hypot(re[k], im[k]) / win + 1e-9);
    frames.push(row);
    times.push((s + win / 2) / fs);
  }
  return { frames, times, df: fs / win, fmax: fs / 2 };
}

/** Rolling robust statistics. */
export function median(v: number[]) {
  const s = [...v].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
export function mad(v: number[]) {
  const m = median(v);
  return median(v.map((x) => Math.abs(x - m)));
}
/** Robust z-score using median and MAD scaled to sigma (1.4826). */
export function robustZ(value: number, ref: number[]) {
  const m = median(ref);
  const s = Math.max(mad(ref) * 1.4826, Math.abs(m) * 0.02, 1e-9);
  return (value - m) / s;
}

/** Exponentially weighted moving average. */
export function ewma(v: number[], alpha = 0.3) {
  const out: number[] = [];
  let s = v[0] ?? 0;
  for (const x of v) {
    s = alpha * x + (1 - alpha) * s;
    out.push(s);
  }
  return out;
}

/** Bearing defect frequencies (Hz) from geometry. */
export function bearingFrequencies(fr: number, n: number, d: number, D: number, contactDeg = 0) {
  const r = (d / D) * Math.cos((contactDeg * Math.PI) / 180);
  return {
    fr,
    ftf: (fr / 2) * (1 - r),
    bpfo: (n / 2) * fr * (1 - r),
    bpfi: (n / 2) * fr * (1 + r),
    bsf: (D / (2 * d)) * fr * (1 - r * r),
  };
}
