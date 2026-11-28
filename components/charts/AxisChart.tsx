"use client";

import { useEffect, useRef } from "react";
import { C, MONO, niceStep, useCanvas } from "./useCanvas";
import { playhead } from "@/lib/playhead";
import type { AxisTrace } from "@/lib/engine/sim";

/**
 * X-axis command vs actual position, tracking error and servo-load proxy, with a live
 * cursor tied to the 3D machine's playhead. All series are simulated.
 */
export function AxisChart({ axis, height = 250, window = 3 }: { axis: AxisTrace; height?: number; window?: number }) {
  const { ref, w, h, dpr } = useCanvas();
  const raf = useRef(0);

  useEffect(() => {
    const cv = ref.current;
    if (!cv || !w) return;
    const g = cv.getContext("2d")!;
    const fs = axis.fs;
    const dur = axis.t.length / fs;
    const padL = 46;
    const pw = w - padL - 8;
    const bands = [
      { key: "pos", top: 6, hgt: (h - 30) * 0.46, label: "Position (mm)" },
      { key: "err", top: 6 + (h - 30) * 0.5, hgt: (h - 30) * 0.28, label: "Error (µm)" },
      { key: "load", top: 6 + (h - 30) * 0.82, hgt: (h - 30) * 0.18, label: "Load %" },
    ];

    const draw = () => {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      const tNow = playhead.t % dur;
      // scrolling window centred on the playhead
      const t0 = Math.max(0, Math.min(dur - window, tNow - window * 0.6));
      const t1 = t0 + window;
      const i0 = Math.floor(t0 * fs);
      const i1 = Math.min(axis.t.length, Math.ceil(t1 * fs));
      const X = (t: number) => padL + ((t - t0) / window) * pw;
      g.font = MONO;

      const series = (arr: ArrayLike<number>, band: (typeof bands)[number], color: string, range?: [number, number]) => {
        let lo = Infinity;
        let hi = -Infinity;
        if (range) [lo, hi] = range;
        else
          for (let i = i0; i < i1; i++) {
            lo = Math.min(lo, arr[i]);
            hi = Math.max(hi, arr[i]);
          }
        const pad = (hi - lo) * 0.1 || 1;
        lo -= pad;
        hi += pad;
        const Y = (v: number) => band.top + (1 - (v - lo) / (hi - lo)) * band.hgt;
        g.strokeStyle = color;
        g.lineWidth = 1.2;
        g.beginPath();
        for (let i = i0; i < i1; i++) {
          const x = X(i / fs);
          if (i === i0) g.moveTo(x, Y(arr[i]));
          else g.lineTo(x, Y(arr[i]));
        }
        g.stroke();
        return { lo, hi, Y };
      };

      for (const b of bands) {
        g.fillStyle = "rgba(229,225,212,0.025)";
        g.fillRect(padL, b.top, pw, b.hgt);
        g.fillStyle = C.faint;
        g.fillText(b.label, 2, b.top + 10);
      }

      const pos = series(axis.cmd, bands[0], "rgba(229,225,212,0.55)");
      series(axis.act, bands[0], C.trace, [pos.lo + (pos.hi - pos.lo) * 0.1 / 1.2, pos.hi - (pos.hi - pos.lo) * 0.1 / 1.2]);
      const er = series(axis.err, bands[1], C.warn);
      g.strokeStyle = C.grid;
      g.beginPath();
      g.moveTo(padL, er.Y(0));
      g.lineTo(padL + pw, er.Y(0));
      g.stroke();
      series(axis.load, bands[2], C.brass);

      // reversals
      for (const r of axis.reversals) {
        const t = r / fs;
        if (t < t0 || t > t1) continue;
        const x = Math.round(X(t)) + 0.5;
        g.strokeStyle = "rgba(219,141,105,0.45)";
        g.setLineDash([2, 3]);
        g.beginPath();
        g.moveTo(x, 6);
        g.lineTo(x, h - 24);
        g.stroke();
        g.setLineDash([]);
        g.fillStyle = C.warn;
        g.fillText("reversal", x + 3, bands[1].top - 2);
      }

      // time axis
      g.fillStyle = C.faint;
      const ts = niceStep(window, 6);
      for (let t = Math.ceil(t0 / ts) * ts; t <= t1; t += ts) g.fillText(`${t.toFixed(1)} s`, X(t) + 2, h - 8);

      // playhead
      const px = Math.round(X(tNow)) + 0.5;
      g.strokeStyle = C.trace2;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(px, 4);
      g.lineTo(px, h - 22);
      g.stroke();
      const i = Math.min(axis.t.length - 1, Math.floor(tNow * fs));
      g.fillStyle = C.trace2;
      g.fillText(`cmd ${axis.cmd[i].toFixed(3)} mm  act ${axis.act[i].toFixed(3)} mm  err ${axis.err[i].toFixed(1)} µm`, padL + 4, 16);

      raf.current = requestAnimationFrame(draw);
    };
    raf.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf.current);
  }, [ref, w, h, dpr, axis, window]);

  return <canvas ref={ref} style={{ height, width: "100%" }} className="block bg-[#1b1f20]" aria-label="X-axis command, actual position, tracking error and load (simulated)" />;
}
