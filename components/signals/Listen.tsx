"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { SpeakerHigh, Stop } from "@phosphor-icons/react";
import { bandpass, envelope } from "@/lib/engine/dsp";

/**
 * Listen to a vibration signal. "Raw" plays the accelerometer samples at their own rate;
 * "Stethoscope" plays the demodulated envelope, which is what a technician hears through a
 * listening rod: a bearing spall becomes a buzz at the defect frequency.
 */
export function Listen({ data, fs, band = [2400, 4200] as [number, number] }: { data: ArrayLike<number>; fs: number; band?: [number, number] }) {
  const ctx = useRef<AudioContext | null>(null);
  const src = useRef<AudioBufferSourceNode | null>(null);
  const [playing, setPlaying] = useState<null | "raw" | "env">(null);
  const usable = fs >= 3000 && data.length > 2048;

  useEffect(() => () => {
    src.current?.stop();
    void ctx.current?.close();
  }, []);

  const stop = () => {
    try {
      src.current?.stop();
    } catch {
      /* already stopped */
    }
    src.current = null;
    setPlaying(null);
  };

  const play = (mode: "raw" | "env") => {
    stop();
    const ac = ctx.current ?? new AudioContext();
    ctx.current = ac;
    let x: ArrayLike<number> = data;
    if (mode === "env") {
      const hi = Math.min(band[1], fs * 0.45);
      const lo = Math.min(band[0], hi * 0.6);
      const e = envelope(bandpass(data, fs, lo, hi, 97));
      let mean = 0;
      for (let i = 0; i < e.length; i++) mean += e[i];
      mean /= e.length;
      x = Array.from(e, (v) => v - mean);
    }
    let peak = 1e-9;
    for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
    const buf = ac.createBuffer(1, x.length, fs);
    const ch = buf.getChannelData(0);
    const fade = Math.min(400, x.length / 10);
    for (let i = 0; i < x.length; i++) {
      const g = Math.min(1, i / fade, (x.length - i) / fade);
      ch[i] = (x[i] / peak) * 0.7 * g;
    }
    const s = ac.createBufferSource();
    s.buffer = buf;
    s.loop = true;
    s.connect(ac.destination);
    s.start();
    src.current = s;
    setPlaying(mode);
  };

  if (!usable) return null;
  return (
    <div role="group" aria-label="Listen to the signal" className="inline-flex items-center gap-1 rounded-full border border-white/10 p-0.5">
      <span className="flex items-center gap-1.5 pl-2.5 pr-1 font-mono text-[10.5px] uppercase text-fg-faint">
        <SpeakerHigh size={13} className={clsx(playing && "text-signal")} /> Listen
      </span>
      {(["raw", "env"] as const).map((m) => (
        <button key={m} type="button" onClick={() => (playing === m ? stop() : play(m))} aria-pressed={playing === m} className={clsx("inline-flex h-7 items-center gap-1 rounded-full px-3 text-[12px]", playing === m ? "bg-paper text-ink" : "text-fg-dim hover:text-fg")}>
          {playing === m && <Stop size={11} weight="fill" />}
          {m === "raw" ? "Raw" : "Stethoscope"}
        </button>
      ))}
    </div>
  );
}
