"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { Copy, Check, PaperPlaneTilt, ArrowsClockwise } from "@phosphor-icons/react";
import { useAnalysis } from "@/lib/useAnalysis";
import { plant } from "@/lib/plant";
import { SPINDLE_BEARING } from "@/lib/engine/sim";
import type { TelemetrySummary } from "@/lib/server/contracts";
import { useCanvas, C, MONO } from "@/components/charts/useCanvas";
import { ProvenanceMark } from "@/components/world/Marks";
import { PanelHead } from "@/components/ui/controls";
import { SyncBadge } from "@/components/shell/SyncBadge";
import { Oscilloscope } from "./Oscilloscope";

type Ch = "vx" | "vy" | "current";

export function LiveConsole() {
  const { vib, analysis, params } = useAnalysis();
  const [ch, setCh] = useState<Ch>("vx");
  const scope = ch === "vx" ? { data: vib.x, unit: "g", label: "CNC-04 · spindle housing X, 12.8 kHz" } : ch === "vy" ? { data: vib.y, unit: "g", label: "CNC-04 · spindle housing Y, 12.8 kHz" } : { data: vib.current, unit: "A", label: "CNC-04 · spindle drive phase current" };

  return (
    <div className="mx-auto grid w-full max-w-[1600px] grid-cols-1 gap-x-8 gap-y-8 px-4 py-6 md:px-8 xl:grid-cols-[minmax(0,1fr)_440px]">
      <header className="flex flex-wrap items-end justify-between gap-4 xl:col-span-2">
        <div>
          <h1 className="font-headline text-[34px] font-semibold leading-[1.02] tracking-[-0.03em] text-fg md:text-[40px]">Live console</h1>
          <p className="mt-2 max-w-[74ch] text-[14px] leading-relaxed text-fg-dim">
            Plant channels stream in real time, CNC-04&apos;s spindle plays through an oscilloscope at its true sample rate, and real devices can post packets to the plant API, where the server runs the same DSP.
          </p>
        </div>
        <SyncBadge tone="dark" />
      </header>

      <main className="flex min-w-0 flex-col gap-8">
        <section aria-labelledby="strip-h">
          <PanelHead aside={<ProvenanceMark kind="simulated" />}>
            <span id="strip-h">Plant vibration, last 30 seconds</span>
          </PanelHead>
          <PlantStrips cnc04Rms={analysis.sf.rms} />
        </section>

        <section aria-labelledby="scope-h" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <PanelHead aside={<ProvenanceMark kind="simulated" />}>
              <span id="scope-h">Oscilloscope</span>
            </PanelHead>
            <div role="group" aria-label="Scope channel" className="flex rounded-[1px] border border-[var(--rule)]">
              {(
                [
                  ["vx", "Vib X"],
                  ["vy", "Vib Y"],
                  ["current", "Current"],
                ] as const
              ).map(([k, l]) => (
                <button key={k} type="button" aria-pressed={ch === k} onClick={() => setCh(k)} className={clsx("h-8 px-3 font-mono text-[11px] uppercase", ch === k ? "bg-paper text-ink" : "text-fg-dim hover:text-fg")}>
                  {l}
                </button>
              ))}
            </div>
          </div>
          <Oscilloscope key={ch} data={scope.data} fs={vib.fs} unit={scope.unit} label={scope.label} />
          <p className="text-[12.5px] leading-snug text-fg-faint">
            Bearing wear in the scenario: {Math.round(params.bearingWear * 100)}%. Raise the trigger level to catch the impact bursts a spall makes each time a ball passes it, about {(1000 / vib.freqs.bpfo).toFixed(1)} ms apart.
          </p>
        </section>
      </main>

      <aside className="flex flex-col gap-6">
        <Ingest sample={vib.x} fs={vib.fs} rpm={params.rpm} />
      </aside>
    </div>
  );
}

/* ---------------- plant strip charts ---------------- */

function PlantStrips({ cnc04Rms }: { cnc04Rms: number }) {
  const { ref, w, h, dpr } = useCanvas();
  const rows = useMemo(
    () =>
      plant.machines.map((m, i) => ({
        id: m.id,
        name: m.name,
        base: m.id === "cnc-04" ? cnc04Rms : m.id === "comp-06" ? 0.14 : m.id === "lathe-05" ? 0.01 : 0.045 + i * 0.006,
        noise: m.id === "cnc-04" ? cnc04Rms * 0.14 : 0.008,
        idle: m.id === "lathe-05",
      })),
    [cnc04Rms],
  );
  const [now, setNow] = useState<number[]>(rows.map((r) => r.base));
  const hist = useRef<number[][]>(rows.map(() => []));

  useEffect(() => {
    const cv = ref.current;
    if (!cv || !w || !h) return;
    const g = cv.getContext("2d")!;
    const N = 600; // 30 s at 20 Hz
    let s = 7;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647) - 0.5;
    let raf = 0;
    let acc = 0;
    let last = performance.now();
    let lastSet = 0;
    const tick = (t: number) => {
      acc += t - last;
      last = t;
      while (acc > 50) {
        acc -= 50;
        rows.forEach((r, i) => {
          const a = hist.current[i];
          const prev = a.length ? a[a.length - 1] : r.base;
          // mean-reverting random walk around each machine's level
          const v = r.idle ? Math.abs(rnd()) * 0.004 : Math.max(0, prev + (r.base - prev) * 0.08 + rnd() * r.noise);
          a.push(v);
          if (a.length > N) a.shift();
        });
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = C.bg;
      g.fillRect(0, 0, w, h);
      const rh = h / rows.length;
      const vmax = Math.max(0.3, cnc04Rms * 1.6);
      rows.forEach((r, i) => {
        const y0 = i * rh;
        g.strokeStyle = C.grid;
        g.beginPath();
        g.moveTo(0, y0 + rh - 0.5);
        g.lineTo(w, y0 + rh - 0.5);
        g.stroke();
        const a = hist.current[i];
        g.strokeStyle = r.id === "cnc-04" ? C.warn : r.id === "comp-06" ? C.brass : C.trace;
        g.lineWidth = 1.3;
        g.beginPath();
        const left = 150;
        a.forEach((v, k) => {
          const x = left + ((k + (N - a.length)) / (N - 1)) * (w - left - 70);
          const y = y0 + rh - 6 - Math.min(1, v / vmax) * (rh - 14);
          if (k === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        });
        g.stroke();
        g.font = "600 13px var(--font-barlow-condensed), sans-serif";
        g.fillStyle = C.trace2;
        g.fillText(r.name, 10, y0 + rh / 2 + 4);
        g.font = MONO;
        g.fillStyle = C.faint;
        g.fillText(r.idle ? "idle" : "rms g", 82, y0 + rh / 2 + 4);
      });
      g.fillStyle = C.faint;
      g.fillText("-30 s", 150, h - 4);
      g.fillText("now", w - 96, h - 4);
      if (t - lastSet > 500) {
        lastSet = t;
        setNow(hist.current.map((a, i) => a[a.length - 1] ?? rows[i].base));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [ref, w, h, dpr, rows, cnc04Rms]);

  return (
    <div className="relative mt-3">
      <canvas ref={ref} className="block h-[280px] w-full rounded-[2px]" role="img" aria-label="Rolling vibration level for each machine" />
      <ul className="pointer-events-none absolute inset-y-0 right-0 flex w-[66px] flex-col">
        {rows.map((r, i) => (
          <li key={r.id} className="flex flex-1 items-center justify-end pr-3 font-mono text-[12px] tabular-nums text-fg">
            {r.idle ? "-" : now[i]?.toFixed(3)}
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------- device ingest ---------------- */

function Ingest({ sample, fs, rpm }: { sample: Float64Array; fs: number; rpm: number }) {
  const [items, setItems] = useState<TelemetrySummary[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState("https://your-host");

  const load = async () => {
    try {
      const r = await fetch("/api/telemetry", { cache: "no-store" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const d = (await r.json()) as { items: TelemetrySummary[] };
      setItems(d.items);
    } catch (e) {
      setMsg(`Could not reach the plant API (${(e as Error).message}).`);
    }
  };

  useEffect(() => {
    const id = window.setTimeout(() => setOrigin(window.location.origin), 0);
    let alive = true;
    const loop = async () => {
      if (!alive) return;
      await load();
      if (alive) t = window.setTimeout(loop, 4000);
    };
    let t = window.setTimeout(loop, 0);
    return () => {
      alive = false;
      window.clearTimeout(t);
      window.clearTimeout(id);
    };
  }, []);

  const send = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch("/api/telemetry", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          machineId: "cnc-04",
          channel: "vib_x",
          unit: "g",
          fs,
          rpm,
          bearing: { n: SPINDLE_BEARING.n, d: SPINDLE_BEARING.d, D: SPINDLE_BEARING.D, contactDeg: SPINDLE_BEARING.contactDeg },
          samples: Array.from(sample.subarray(0, 8192), (v) => Math.round(v * 1e5) / 1e5),
          source: "Live console test packet (simulated signal)",
        }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? `HTTP ${r.status}`);
      setMsg(`Server analysed ${d.summary.samples.toLocaleString("en-IN")} samples. Stored in ${d.mode === "postgres" ? "the database" : "server memory"}.`);
      await load();
    } catch (e) {
      setMsg(`Send failed: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const curl = `curl -X POST ${origin}/api/telemetry \\
  -H "content-type: application/json" \\
  -d '{"machineId":"cnc-04","channel":"vib_x",
       "unit":"g","fs":12800,"rpm":6000,
       "samples":[0.012,-0.034, ...]}'`;

  return (
    <>
      <section className="instrument rounded-[2px] p-4" aria-labelledby="ingest-h">
        <PanelHead aside={<ProvenanceMark kind="observed" />}>
          <span id="ingest-h">Device ingest</span>
        </PanelHead>
        <p className="mt-1 text-[12.5px] leading-snug text-fg-dim">
          Any logger, ESP32 or PLC gateway can post a packet of up to 65,536 samples. The server validates it, runs the FFT, envelope and quality checks, and keeps the latest packet per channel.
        </p>
        <div className="relative mt-3">
          <pre className="overflow-x-auto rounded-[1px] bg-[#151819] p-3 font-mono text-[10.5px] leading-relaxed text-signal">{curl}</pre>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(curl.replace("0.012,-0.034, ...", "0.012,-0.034,0.021"));
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1500);
            }}
            className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-[1px] text-fg-faint hover:bg-graphite-3 hover:text-fg"
            aria-label="Copy the example request"
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
          </button>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" onClick={send} disabled={busy} className="mat-aluminium engraved inline-flex h-9 items-center gap-2 rounded-[2px] px-4 font-display text-[13px] font-semibold uppercase tracking-[0.06em] disabled:opacity-60">
            <PaperPlaneTilt size={15} /> {busy ? "Sending" : "Send a test packet"}
          </button>
          <button type="button" onClick={() => void load()} className="inline-flex h-9 items-center gap-1.5 rounded-[2px] border border-[var(--rule)] px-3 font-mono text-[11px] uppercase text-fg-dim hover:text-fg" aria-label="Refresh received packets">
            <ArrowsClockwise size={13} /> Refresh
          </button>
        </div>
        {msg && (
          <p className="mt-2 text-[12px] leading-snug text-fg-dim" aria-live="polite">
            {msg}
          </p>
        )}
      </section>

      <section aria-labelledby="rx-h">
        <PanelHead aside={<span className="font-mono text-[10.5px] text-fg-faint">{items.length} channels</span>}>
          <span id="rx-h">Received on the server</span>
        </PanelHead>
        {items.length === 0 ? (
          <p className="mt-3 text-[13px] leading-snug text-fg-faint">No packets yet. Send one above, or post from a device.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-3">
            {items.map((t) => (
              <li key={`${t.machineId}:${t.channel}`} className="border-t border-[var(--rule)] pt-3">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-display text-[16px] font-semibold uppercase tracking-[0.04em]">
                    {t.machineId} · {t.channel}
                  </span>
                  <span className={clsx("font-mono text-[10.5px] uppercase", t.quality.verdict === "good" ? "text-ok" : t.quality.verdict === "usable" ? "text-inspect" : "text-stop")}>{t.quality.verdict}</span>
                </div>
                <Spark preview={t.preview} />
                <dl className="mt-1.5 grid grid-cols-4 gap-2 font-mono text-[11px] tabular-nums">
                  <KV k="rms" v={t.features.rms.toFixed(3)} />
                  <KV k="kurt" v={t.features.kurtosis.toFixed(2)} />
                  <KV k="crest" v={t.features.crest.toFixed(2)} />
                  <KV k="fs" v={`${(t.fs / 1000).toFixed(1)}k`} />
                </dl>
                <p className="mt-1.5 font-mono text-[10.5px] leading-snug text-fg-faint">
                  Peaks {t.peaks.slice(0, 3).map((p) => `${p.hz.toFixed(0)} Hz`).join(", ")}
                  {t.defect && t.defect.floor > 0 && ` · BPFO env ${(t.defect.bpfoEnv / t.defect.floor).toFixed(0)}x floor`}
                </p>
                <p className="mt-0.5 font-mono text-[10px] text-fg-faint">
                  {new Date(t.receivedAt).toLocaleTimeString("en-IN")} · {t.source}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function KV({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="text-[9.5px] uppercase text-fg-faint">{k}</dt>
      <dd className="text-fg">{v}</dd>
    </div>
  );
}

function Spark({ preview }: { preview: number[] }) {
  const lo = Math.min(...preview);
  const hi = Math.max(...preview);
  const n = preview.length / 2;
  const Y = (v: number) => 30 - ((v - lo) / (hi - lo || 1)) * 28;
  let d = "";
  for (let i = 0; i < n; i++) d += `M${((i / n) * 300).toFixed(1)} ${Y(preview[2 * i]).toFixed(1)}V${Y(preview[2 * i + 1]).toFixed(1)}`;
  return (
    <svg viewBox="0 0 300 32" className="mt-2 block h-8 w-full bg-[#151819]" aria-hidden preserveAspectRatio="none">
      <path d={d} stroke={C.trace} strokeWidth="1" vectorEffect="non-scaling-stroke" fill="none" />
    </svg>
  );
}
