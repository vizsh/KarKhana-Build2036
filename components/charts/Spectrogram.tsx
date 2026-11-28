"use client";

import { useEffect, useMemo } from "react";
import { spectrogram } from "@/lib/engine/dsp";
import { C, MONO, useCanvas } from "./useCanvas";

/** Short-time Fourier transform magnitude in dB. Computed from the same samples as the waveform. */
export function Spectrogram({ data, fs, fmax, height = 170, win = 512 }: { data: ArrayLike<number>; fs: number; fmax: number; height?: number; win?: number }) {
  const { ref, w, h, dpr } = useCanvas();
  const sg = useMemo(() => spectrogram(data, fs, win, win / 2), [data, fs, win]);

  useEffect(() => {
    const cv = ref.current;
    if (!cv || !w || !sg.frames.length) return;
    const g = cv.getContext("2d")!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    const padL = 44 * dpr;
    const padB = 18 * dpr;
    const W = cv.width - padL;
    const H = cv.height - padB;
    const kmax = Math.min(sg.frames[0].length, Math.floor(fmax / sg.df));
    let lo = Infinity;
    let hi = -Infinity;
    for (const f of sg.frames)
      for (let k = 1; k < kmax; k++) {
        lo = Math.min(lo, f[k]);
        hi = Math.max(hi, f[k]);
      }
    lo = Math.max(lo, hi - 70);
    const img = g.createImageData(Math.max(1, Math.floor(W)), Math.max(1, Math.floor(H)));
    const ramp = (v: number) => {
      const raw = hi > lo ? (v - lo) / (hi - lo) : 0;
      const t = Number.isFinite(raw) ? Math.max(0, Math.min(1, raw)) : 0;
      // graphite -> deep teal -> signal cyan -> paper -> amber
      const stops = [
        [27, 31, 32],
        [40, 72, 78],
        [120, 170, 168],
        [229, 225, 212],
        [219, 141, 105],
      ];
      const x = t * (stops.length - 1);
      const i = Math.max(0, Math.min(stops.length - 2, Math.floor(x)));
      const f = x - i;
      return stops[i].map((c, j) => c + (stops[i + 1][j] - c) * f);
    };
    for (let px = 0; px < img.width; px++) {
      const fr = sg.frames[Math.min(sg.frames.length - 1, Math.floor((px / img.width) * sg.frames.length))];
      for (let py = 0; py < img.height; py++) {
        const k = Math.max(1, Math.floor((1 - py / img.height) * kmax));
        const [r, gg, b] = ramp(fr[k]);
        const o = (py * img.width + px) * 4;
        img.data[o] = r;
        img.data[o + 1] = gg;
        img.data[o + 2] = b;
        img.data[o + 3] = 255;
      }
    }
    g.clearRect(0, 0, cv.width, cv.height);
    g.putImageData(img, padL, 0);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.font = MONO;
    g.fillStyle = C.faint;
    for (let i = 0; i <= 4; i++) {
      const f = (fmax * i) / 4;
      g.fillText(f >= 1000 ? `${(f / 1000).toFixed(1)}k` : f.toFixed(0), 2, (H / dpr) * (1 - i / 4) + (i === 4 ? 10 : 0));
    }
    const dur = data.length / fs;
    for (let i = 0; i <= 4; i++) g.fillText(`${((dur * i) / 4).toFixed(2)} s`, 44 + ((w - 44) * i) / 4 - (i === 4 ? 40 : 0), h - 5);
  }, [ref, w, h, dpr, sg, fmax, data.length, fs]);

  return <canvas ref={ref} style={{ height, width: "100%" }} className="block bg-[#1b1f20]" aria-label="Spectrogram" />;
}
