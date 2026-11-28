"use client";

import { useEffect, useRef, useState } from "react";
import { DeviceMobile, Stop } from "@phosphor-icons/react";
import { useImported, type ImportedSignal } from "@/lib/imported";
import { resampleUniform, type Raw } from "@/lib/phone";
import { PanelHead, GhostButton } from "@/components/ui/controls";
import { ProvenanceMark } from "@/components/world/Marks";

const G = 9.80665;
const SECONDS = 10;

type Phase = { s: "idle" } | { s: "asking" } | { s: "recording"; n: number; elapsed: number } | { s: "error"; msg: string } | { s: "done"; fs: number; n: number };

type MotionPermission = { requestPermission?: () => Promise<"granted" | "denied"> };


/**
 * Records the phone's own accelerometer through the DeviceMotion API and hands it to the
 * workbench as an imported, observed recording. Experimental: phone sensors run at tens to
 * a few hundred hertz, so this sees low-frequency vibration only.
 */
export function PhoneRecorder({ onReady }: { onReady: () => void }) {
  const setImported = useImported((s) => s.set);
  const [phase, setPhase] = useState<Phase>({ s: "idle" });
  const buf = useRef<Raw[]>([]);
  const started = useRef(0);
  const stopRef = useRef<() => void>(() => {});

  useEffect(() => () => stopRef.current(), []);

  const finish = () => {
    stopRef.current();
    const raw = buf.current;
    if (raw.length < 64) {
      setPhase({ s: "error", msg: raw.length === 0 ? "No motion events arrived. Open this page on a phone, over HTTPS, and allow motion access." : `Only ${raw.length} samples arrived; too few to analyse.` });
      return;
    }
    const r = resampleUniform(raw);
    const sig: ImportedSignal = {
      name: "Phone accelerometer",
      fs: Math.round(r.fs * 10) / 10,
      channels: [
        { name: "Phone X", unit: "g", data: r.x },
        { name: "Phone Y", unit: "g", data: r.y },
        { name: "Phone Z (through screen)", unit: "g", data: r.z },
      ],
      importedAt: Date.now(),
      rows: raw.length,
      quality: [
        `Measured rate ${r.fs.toFixed(1)} Hz, timing jitter ${r.jitterMs.toFixed(1)} ms, longest gap ${r.maxGapMs.toFixed(0)} ms. Resampled to a uniform grid.`,
        "Bearing defect frequencies are far above this rate and cannot be observed.",
        "Mounting is uncontrolled: a phone resting on a guard is not a bolted accelerometer.",
      ],
    };
    setImported(sig);
    setPhase({ s: "done", fs: r.fs, n: raw.length });
    onReady();
  };

  const start = async () => {
    const DM = (typeof window !== "undefined" ? window.DeviceMotionEvent : undefined) as (typeof DeviceMotionEvent & MotionPermission) | undefined;
    if (!DM) {
      setPhase({ s: "error", msg: "This browser has no motion sensor API." });
      return;
    }
    if (typeof DM.requestPermission === "function") {
      setPhase({ s: "asking" });
      try {
        if ((await DM.requestPermission()) !== "granted") {
          setPhase({ s: "error", msg: "Motion access was not granted." });
          return;
        }
      } catch {
        setPhase({ s: "error", msg: "Motion access could not be requested." });
        return;
      }
    }
    buf.current = [];
    started.current = performance.now();
    const onMotion = (e: DeviceMotionEvent) => {
      const a = e.acceleration?.x != null ? e.acceleration : e.accelerationIncludingGravity;
      if (!a || a.x == null || a.y == null || a.z == null) return;
      buf.current.push({ t: e.timeStamp || performance.now(), x: a.x / G, y: a.y / G, z: a.z / G });
    };
    window.addEventListener("devicemotion", onMotion);
    const tick = window.setInterval(() => {
      const elapsed = (performance.now() - started.current) / 1000;
      if (elapsed > 2 && buf.current.length === 0) {
        finish();
        return;
      }
      if (elapsed >= SECONDS) finish();
      else setPhase({ s: "recording", n: buf.current.length, elapsed });
    }, 200);
    stopRef.current = () => {
      window.removeEventListener("devicemotion", onMotion);
      window.clearInterval(tick);
      stopRef.current = () => {};
    };
    setPhase({ s: "recording", n: 0, elapsed: 0 });
  };

  return (
    <section className="instrument rounded-[2px] p-4" aria-labelledby="phone-rec">
      <PanelHead aside={<ProvenanceMark kind="observed" />}>
        <span id="phone-rec">Phone sensor</span>
      </PanelHead>
      <p className="mt-1 text-[12.5px] leading-snug text-fg-dim">
        Rest a phone flat on the spindle head guard and record {SECONDS} seconds from its accelerometer. <span className="text-inspect">Experimental.</span>
      </p>
      <div className="mt-3 flex items-center gap-3">
        {phase.s === "recording" ? (
          <GhostButton onClick={finish}>
            <Stop size={14} /> Stop · {phase.elapsed.toFixed(1)} s
          </GhostButton>
        ) : (
          <GhostButton onClick={start} disabled={phase.s === "asking"}>
            <DeviceMobile size={14} /> {phase.s === "done" ? "Record again" : "Record"}
          </GhostButton>
        )}
        {phase.s === "recording" && <span className="font-mono text-[11px] text-fg-faint">{phase.n} samples</span>}
      </div>
      <p className="mt-2 text-[12px] leading-snug text-fg-faint" aria-live="polite">
        {phase.s === "error"
          ? phase.msg
          : phase.s === "done"
            ? `${phase.n} samples at ${phase.fs.toFixed(1)} Hz loaded as the Imported source.`
            : "Phones sample at tens to a few hundred hertz, so this shows imbalance and looseness, not bearing frequencies."}
      </p>
    </section>
  );
}
