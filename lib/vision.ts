/*
  Classical visual inspection, computed in the browser. No trained model is used.
  - With a golden reference: aligned absolute difference after smoothing.
  - Without one: local contrast anomaly (pixel vs. its neighbourhood) to flag scratches and pits.
*/

export const SIZE = 320;

export function gray(img: ImageData) {
  const g = new Float32Array(img.width * img.height);
  for (let i = 0; i < g.length; i++) g[i] = (0.299 * img.data[i * 4] + 0.587 * img.data[i * 4 + 1] + 0.114 * img.data[i * 4 + 2]) / 255;
  return g;
}

export function boxBlur(src: Float32Array, w: number, h: number, r: number) {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  for (let y = 0; y < h; y++) {
    let acc = 0;
    for (let x = -r; x <= r; x++) acc += src[y * w + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) {
      tmp[y * w + x] = acc / (2 * r + 1);
      acc += src[y * w + Math.min(w - 1, x + r + 1)] - src[y * w + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = acc / (2 * r + 1);
      acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
    }
  }
  return out;
}

export type InspectionResult = {
  method: string;
  map: Float32Array; // 0..1 anomaly map
  score: number; // 99.5th percentile of the map
  threshold: number;
  box: [number, number, number, number] | null; // x0 y0 x1 y1
  areaPct: number;
  verdict: "pass" | "review" | "reject";
};

function finish(map: Float32Array, w: number, h: number, method: string, threshold: number): InspectionResult {
  const s = Array.from(map).sort((a, b) => a - b);
  const score = s[Math.floor(s.length * 0.995)];
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  let n = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (map[y * w + x] > threshold) {
        n++;
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
  const areaPct = (n / (w * h)) * 100;
  const box = n > 12 ? ([x0, y0, x1, y1] as [number, number, number, number]) : null;
  const verdict = !box ? "pass" : areaPct > 1.2 || score > threshold * 2.2 ? "reject" : "review";
  return { method, map, score, threshold, box, areaPct, verdict };
}

/** Difference against a golden reference of the same part, after smoothing both. */
export function compareToReference(test: ImageData, ref: ImageData): InspectionResult {
  const w = test.width;
  const h = test.height;
  const a = boxBlur(gray(test), w, h, 1);
  const b = boxBlur(gray(ref), w, h, 1);
  const d = new Float32Array(a.length);
  for (let i = 0; i < d.length; i++) d[i] = Math.min(1, Math.abs(a[i] - b[i]) * 4);
  const sm = boxBlur(d, w, h, 2);
  return finish(sm, w, h, "Golden-reference difference (smoothed absolute difference)", 0.18);
}

/** Without a reference: how much each pixel departs from its local neighbourhood. */
export function localAnomaly(test: ImageData): InspectionResult {
  const w = test.width;
  const h = test.height;
  const g = gray(test);
  const near = boxBlur(g, w, h, 2);
  const far = boxBlur(g, w, h, 9);
  const d = new Float32Array(g.length);
  for (let i = 0; i < d.length; i++) d[i] = Math.abs(near[i] - far[i]);
  const s = Array.from(d).sort((x, y) => x - y);
  const med = s[Math.floor(s.length / 2)];
  const p95 = s[Math.floor(s.length * 0.95)];
  const scale = Math.max(1e-4, p95 - med) * 3;
  for (let i = 0; i < d.length; i++) d[i] = Math.min(1, Math.max(0, (d[i] - med) / scale));
  return finish(boxBlur(d, w, h, 1), w, h, "Local contrast anomaly (no reference available)", 0.55);
}

/* ---------- Synthetic turned flange (for the demo set) ---------- */

export type Defect = "none" | "scratch" | "pit" | "burr";

export function drawFlange(ctx: CanvasRenderingContext2D, defect: Defect, seed = 3) {
  const S = SIZE;
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  ctx.fillStyle = "#2a2d2e";
  ctx.fillRect(0, 0, S, S);
  const cx = S / 2;
  const cy = S / 2;
  const g = ctx.createRadialGradient(cx - 30, cy - 40, 10, cx, cy, 140);
  g.addColorStop(0, "#d9dbd8");
  g.addColorStop(1, "#8e928f");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, 138, 0, Math.PI * 2);
  ctx.fill();
  // turning marks
  for (let r = 40; r < 138; r += 1.6) {
    ctx.strokeStyle = `rgba(${rnd() > 0.5 ? "255,255,255" : "40,42,44"},${0.03 + rnd() * 0.03})`;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  // bore and bolt holes
  ctx.fillStyle = "#1c1f20";
  ctx.beginPath();
  ctx.arc(cx, cy, 36, 0, Math.PI * 2);
  ctx.fill();
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * 96, cy + Math.sin(a) * 96, 9, 0, Math.PI * 2);
    ctx.fill();
  }
  if (defect === "scratch") {
    ctx.strokeStyle = "rgba(40,40,40,0.75)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx + 40, cy - 70);
    ctx.quadraticCurveTo(cx + 70, cy - 40, cx + 92, cy + 2);
    ctx.stroke();
  }
  if (defect === "pit") {
    ctx.fillStyle = "rgba(30,30,30,0.85)";
    for (let k = 0; k < 5; k++) {
      ctx.beginPath();
      ctx.arc(cx - 60 + rnd() * 10, cy + 55 + rnd() * 10, 1.6 + rnd() * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (defect === "burr") {
    ctx.fillStyle = "#f3f3ef";
    ctx.beginPath();
    ctx.moveTo(cx + 96 + 9, cy - 3);
    ctx.lineTo(cx + 96 + 16, cy);
    ctx.lineTo(cx + 96 + 9, cy + 4);
    ctx.fill();
  }
}
