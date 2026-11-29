/*
  A trained visual-anomaly model in the style of PaDiM (Defard et al., 2020, "PaDiM: a Patch
  Distribution Modeling Framework for Anomaly Detection and Localization").

  Training (good parts only, no defect labels needed):
    1. For every pixel compute a feature vector: smoothed intensity, local mean, local contrast,
       edge strength (Sobel) and curvature (Laplacian).
    2. Average the features over each 4 x 4 patch, giving an 80 x 80 grid of patch descriptors.
    3. For every patch position, fit a multivariate Gaussian (mean and covariance, with shrinkage)
       across the training images. That is 6,400 small Gaussians: the model of "normal".
    4. Calibrate the alarm level from the training images' own distances.

  Inference: the Mahalanobis distance of each patch descriptor from its position's Gaussian is the
  anomaly score. Because training includes small shifts, rotations and lighting changes, the model
  tolerates normal fixture variation that a plain pixel difference would flag.

  Differences from the paper: hand-built features instead of a pretrained CNN's activations, so it
  runs in any browser with no download. It is a learned statistical model, not a deep network.
*/
import { boxBlur, gray, type InspectionResult } from "./vision";

const D = 5; // features per patch
const CELL = 4;

function pixelFeatures(img: ImageData): Float32Array[] {
  const w = img.width, h = img.height;
  const g = boxBlur(gray(img), w, h, 1);
  const mean = boxBlur(g, w, h, 4);
  const sq = new Float32Array(g.length);
  for (let i = 0; i < g.length; i++) sq[i] = g[i] * g[i];
  const msq = boxBlur(sq, w, h, 4);
  const std = new Float32Array(g.length);
  for (let i = 0; i < g.length; i++) std[i] = Math.sqrt(Math.max(0, msq[i] - mean[i] * mean[i]));
  const grad = new Float32Array(g.length);
  const lap = new Float32Array(g.length);
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const gx = g[i - w + 1] + 2 * g[i + 1] + g[i + w + 1] - g[i - w - 1] - 2 * g[i - 1] - g[i + w - 1];
      const gy = g[i + w - 1] + 2 * g[i + w] + g[i + w + 1] - g[i - w - 1] - 2 * g[i - w] - g[i - w + 1];
      grad[i] = Math.hypot(gx, gy);
      lap[i] = Math.abs(4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]);
    }
  return [g, mean, std, grad, lap];
}

/** Patch descriptors: (W/CELL) x (H/CELL) x D */
function patchFeatures(img: ImageData) {
  const w = img.width, h = img.height;
  const gw = Math.floor(w / CELL), gh = Math.floor(h / CELL);
  const f = pixelFeatures(img);
  const out = new Float32Array(gw * gh * D);
  for (let cy = 0; cy < gh; cy++)
    for (let cx = 0; cx < gw; cx++) {
      const o = (cy * gw + cx) * D;
      for (let d = 0; d < D; d++) {
        let s = 0;
        for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) s += f[d][(cy * CELL + y) * w + cx * CELL + x];
        out[o + d] = s / (CELL * CELL);
      }
    }
  return { out, gw, gh };
}

/** 5 x 5 symmetric positive-definite inverse via Gauss-Jordan. */
function invert(m: Float64Array) {
  const n = D;
  const a = new Float64Array(n * 2 * n);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) a[r * 2 * n + c] = m[r * n + c];
    a[r * 2 * n + n + r] = 1;
  }
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r * 2 * n + c]) > Math.abs(a[p * 2 * n + c])) p = r;
    if (p !== c) for (let k = 0; k < 2 * n; k++) [a[c * 2 * n + k], a[p * 2 * n + k]] = [a[p * 2 * n + k], a[c * 2 * n + k]];
    const piv = a[c * 2 * n + c] || 1e-12;
    for (let k = 0; k < 2 * n; k++) a[c * 2 * n + k] /= piv;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = a[r * 2 * n + c];
      if (f) for (let k = 0; k < 2 * n; k++) a[r * 2 * n + k] -= f * a[c * 2 * n + k];
    }
  }
  const inv = new Float64Array(n * n);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) inv[r * n + c] = a[r * 2 * n + n + c];
  return inv;
}

export type AnomalyModel = {
  gw: number;
  gh: number;
  mean: Float64Array; // per cell D
  inv: Float64Array; // per cell D x D
  tau: number; // calibrated alarm distance
  trainedOn: number;
  trainMs: number;
  trainMaxScore: number;
};

function mahal(model: AnomalyModel, f: Float32Array, cell: number) {
  const m = model.mean.subarray(cell * D, cell * D + D);
  const iv = model.inv.subarray(cell * D * D, cell * D * D + D * D);
  let s = 0;
  for (let r = 0; r < D; r++) {
    const dr = f[cell * D + r] - m[r];
    let t = 0;
    for (let c = 0; c < D; c++) t += iv[r * D + c] * (f[cell * D + c] - m[c]);
    s += dr * t;
  }
  return Math.sqrt(Math.max(0, s));
}

/** Fit the per-patch Gaussians on good parts only. */
export function train(images: ImageData[]): AnomalyModel {
  const t0 = performance.now();
  const feats = images.map(patchFeatures);
  const { gw, gh } = feats[0];
  const cells = gw * gh;
  const n = feats.length;
  const mean = new Float64Array(cells * D);
  const inv = new Float64Array(cells * D * D);
  // a small global floor per feature keeps flat regions from producing near-singular covariances
  const gsum = new Float64Array(D), gsq = new Float64Array(D);
  for (const { out } of feats) for (let i = 0; i < out.length; i++) { gsum[i % D] += out[i]; gsq[i % D] += out[i] * out[i]; }
  const gvar = new Float64Array(D);
  for (let d = 0; d < D; d++) gvar[d] = gsq[d] / (n * cells) - (gsum[d] / (n * cells)) ** 2;
  for (let c = 0; c < cells; c++) {
    for (const { out } of feats) for (let d = 0; d < D; d++) mean[c * D + d] += out[c * D + d] / n;
    const cov = new Float64Array(D * D);
    for (const { out } of feats)
      for (let r = 0; r < D; r++) {
        const dr = out[c * D + r] - mean[c * D + r];
        for (let k = 0; k < D; k++) cov[r * D + k] += (dr * (out[c * D + k] - mean[c * D + k])) / Math.max(1, n - 1);
      }
    for (let d = 0; d < D; d++) cov[d * D + d] += 0.01 * gvar[d] + 1e-5; // shrinkage
    inv.set(invert(cov), c * D * D);
  }
  const model: AnomalyModel = { gw, gh, mean, inv, tau: 0, trainedOn: n, trainMs: 0, trainMaxScore: 0 };
  // calibrate on the training set: the alarm sits above the worst good patch seen in training
  const all: number[] = [];
  let worst = 0;
  for (const { out } of feats)
    for (let c = 0; c < cells; c++) {
      const d = mahal(model, out, c);
      all.push(d);
      if (d > worst) worst = d;
    }
  all.sort((a, b) => a - b);
  model.tau = Math.max(all[Math.floor(all.length * 0.999)] * 1.9, 4);
  model.trainMaxScore = worst / model.tau;
  model.trainMs = performance.now() - t0;
  return model;
}

/** Score a part: Mahalanobis distance per patch, mapped to 0..1 with the alarm at 0.5. */
export function score(model: AnomalyModel, img: ImageData): InspectionResult & { maxRatio: number } {
  const { out, gw, gh } = patchFeatures(img);
  const w = img.width, h = img.height;
  const map = new Float32Array(w * h);
  let x0 = w, y0 = h, x1 = -1, y1 = -1, hot = 0, maxRatio = 0;
  const cellMap = new Float32Array(gw * gh);
  for (let c = 0; c < gw * gh; c++) {
    const ratio = mahal(model, out, c) / model.tau;
    cellMap[c] = ratio;
    if (ratio > maxRatio) maxRatio = ratio;
  }
  for (let cy = 0; cy < gh; cy++)
    for (let cx = 0; cx < gw; cx++) {
      const ratio = cellMap[cy * gw + cx];
      const v = Math.min(1, ratio / 2);
      for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) map[(cy * CELL + y) * w + cx * CELL + x] = v;
      if (ratio > 1) {
        hot++;
        x0 = Math.min(x0, cx * CELL); y0 = Math.min(y0, cy * CELL);
        x1 = Math.max(x1, cx * CELL + CELL); y1 = Math.max(y1, cy * CELL + CELL);
      }
    }
  const areaPct = (hot / (gw * gh)) * 100;
  const box = hot >= 2 ? ([x0, y0, x1, y1] as [number, number, number, number]) : null;
  const verdict = !box ? "pass" : maxRatio >= 2.5 || areaPct > 1.2 ? "reject" : "review";
  return { method: `Trained anomaly model (PaDiM-style, ${model.trainedOn} good parts, ${gw * gh} patch Gaussians)`, map, score: maxRatio, threshold: 0.5, box, areaPct, verdict, maxRatio };
}
