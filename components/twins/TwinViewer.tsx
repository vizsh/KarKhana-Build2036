"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { CameraControls } from "@react-three/drei";
import { Pause, Play, X, Cube, Scan, ArrowsOutLineHorizontal, Thermometer, Lightning } from "@phosphor-icons/react";
import { TWINS, twinById, sampleScenario } from "@/lib/twins/registry";
import type { Stage, TwinDef, TwinFrame, ChannelDef } from "@/lib/twins/types";
import { KitCanvas } from "@/components/three/kit/KitCanvas";
import { Stage as FloorStage } from "@/components/three/kit/Stage";
import { useQuality, type Tier } from "@/components/three/kit/quality";
import { VMC } from "@/components/three/VMC";
import { Lathe } from "@/components/three/models/Lathe";
import { Compressor } from "@/components/three/models/Compressor";
import { PVArray } from "@/components/three/models/PVArray";
import type { ViewMode } from "@/components/three/kit/rig";
import { ProvenanceMark } from "@/components/world/Marks";

const N = 360;
const STAGE_TONE: Record<Stage, string> = { normal: "#4f8f63", degrading: "#d9a03a", fault: "#d2553f", recovery: "#4f86b8" };
const STAGE_WORD: Record<Stage, string> = { normal: "Normal", degrading: "Degrading", fault: "Fault", recovery: "Repaired" };
const VIEWS: { v: ViewMode; label: string; icon: typeof Cube }[] = [
  { v: "exterior", label: "Exterior", icon: Cube },
  { v: "cutaway", label: "X-ray", icon: Scan },
  { v: "exploded", label: "Exploded", icon: ArrowsOutLineHorizontal },
  { v: "thermal", label: "Thermal", icon: Thermometer },
];
const SPEEDS = [
  { label: "1x", secs: 90 },
  { label: "4x", secs: 30 },
  { label: "16x", secs: 10 },
];

const CAM: Record<TwinDef["kind"], { pos: [number, number, number]; look: [number, number, number]; min: number; max: number }> = {
  vmc: { pos: [4.6, 3.0, 5.4], look: [0.1, 1.25, 0], min: 1.2, max: 11 },
  lathe: { pos: [3.6, 2.6, 4.6], look: [0, 1.1, 0], min: 1.2, max: 10 },
  compressor: { pos: [3.8, 2.8, 4.8], look: [0, 1.1, 0], min: 1.2, max: 11 },
  pv: { pos: [13, 10, 14], look: [0, 0.6, 0], min: 4, max: 30 },
};

function fmtHours(h: number, span: number) {
  if (span <= 30) return `${Math.floor(h)} h ${String(Math.floor((h % 1) * 60)).padStart(2, "0")} m`;
  const day = Math.floor(h / 24) + 1;
  const hh = Math.floor(h % 24);
  return `Day ${day}, ${String(hh).padStart(2, "0")}:${String(Math.floor((h % 1) * 60)).padStart(2, "0")}`;
}

export function TwinViewer({ machineId }: { machineId: string }) {
  const router = useRouter();
  const reduce = !!useReducedMotion();
  const twin = twinById(machineId) ?? TWINS[0];
  const [scenarioId, setScenarioId] = useState(() => {
    if (typeof window === "undefined") return twin.scenarios[0].id;
    const q = new URLSearchParams(window.location.search).get("scenario");
    return twin.scenarios.find((s) => s.id === q)?.id ?? twin.scenarios[0].id;
  });
  const scenario = twin.scenarios.find((s) => s.id === scenarioId) ?? twin.scenarios[0];
  const series = useMemo(() => sampleScenario(twin.id, scenario.id, N), [twin.id, scenario.id]);
  // ?clean=1&view=cutaway&u=0.7 renders a HUD-free beauty shot (used for the landing renders)
  const q = useMemo(() => (typeof window === "undefined" ? new URLSearchParams() : new URLSearchParams(window.location.search)), []);
  const clean = q.get("clean") === "1";
  const u0 = Math.min(0.99, Math.max(0, Number(q.get("u") ?? 0.02) || 0.02));
  const [view, setView] = useState<ViewMode>((q.get("view") as ViewMode) || "exterior");
  const [playing, setPlaying] = useState(!reduce && !clean);
  const [speed, setSpeed] = useState(1);
  const [u, setU] = useState(u0);
  const uRef = useRef(u0);
  const [picked, setPicked] = useState<string | null>(scenario.componentId);
  const [hover, setHover] = useState<string | null>(null);
  const cc = useRef<CameraControls>(null);

  // playback clock: u advances in a rAF loop; React sees ~12 updates a second
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    let lastSet = 0;
    const secs = SPEEDS[speed].secs;
    const tick = (now: number) => {
      const dt = Math.max(0, now - last) / 1000;
      last = now;
      uRef.current = (uRef.current + dt / secs) % 1;
      if (now - lastSet > 80) {
        lastSet = now;
        setU(uRef.current);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed]);

  const frame: TwinFrame = useMemo(() => scenario.frame(u), [scenario, u]);
  const cam = CAM[twin.kind];

  const seek = (v: number) => {
    uRef.current = Math.max(0, Math.min(0.999, v));
    setU(uRef.current);
  };
  const chooseScenario = (id: string) => {
    setScenarioId(id);
    const sc = twin.scenarios.find((s) => s.id === id)!;
    setPicked(sc.componentId);
    seek(0.02);
    setPlaying(true);
    window.history.replaceState(null, "", `/twins/${twin.id}?scenario=${id}`);
  };

  const story = scenario.story[frame.stage];
  const comp = twin.components.find((c) => c.id === picked);
  const hoverComp = twin.components.find((c) => c.id === hover);
  const shown = twin.channels.filter((c) => Number.isFinite(frame.channels[c.id]) || c.id in frame.channels);

  // per-model props
  const common = {
    mode: view,
    highlight: picked,
    hover,
    thermal: frame.temps,
    faults: frame.faults,
    status: frame.state,
    running: frame.running,
    pick: (id: string) => setPicked(id),
    setHover,
  } as const;

  const hmiVmc = () => ({ rpm: frame.running ? frame.speed : 0, load: frame.channels.load ?? 45, vib: frame.channels.vib ?? 0.06, temp: frame.channels.brgTemp ?? frame.channels.spTemp ?? 38, alarm: frame.alarm });
  const hmiGeneric = () => ({
    title: `${twin.name}  ${frame.running ? "RUN" : "STOP"}`,
    lines: twin.channels
      .filter((c) => c.id in frame.channels && Number.isFinite(frame.channels[c.id]))
      .slice(0, 4)
      .map((c) => [c.label.split(" ").slice(0, 2).join(" ").toUpperCase(), `${frame.channels[c.id].toFixed(c.dp)} ${c.unit}`, level(c, frame.channels[c.id]) === "alarm" ? "bad" : level(c, frame.channels[c.id]) === "warn" ? "warn" : undefined] as [string, string, string?]),
    alarm: frame.alarm,
  });

  return (
    <div className="workspace relative overflow-hidden bg-[#0c0f10]">
      {/* 3D */}
      <div className="absolute inset-0">
        <KitCanvas hdri={twin.kind === "pv" ? "sky" : "warehouse"} showEnvBackground={twin.kind === "pv"} envIntensity={twin.kind === "pv" ? 0.7 : 0.9} background={twin.kind === "pv" ? "#1a2329" : "#0f1213"} camera={{ position: cam.pos, fov: 34, near: 0.05, far: 120 }} ariaLabel={`3D twin of ${twin.name}`}>
          {twin.kind !== "pv" && <FloorStage size={10} />}
          <Suspense fallback={null}>
            {twin.kind === "vmc" && (
              <VMC
                detail="hero"
                mode={view}
                highlight={picked}
                hover={hover}
                thermal={frame.temps}
                faults={frame.faults}
                status={frame.state}
                running={frame.running}
                rpm={frame.speed}
                vibration={frame.faults[0]?.severity ?? 0}
                pick={(id) => setPicked(id)}
                setHover={setHover}
                hmi={hmiVmc}
              />
            )}
            {twin.kind === "lathe" && <Lathe {...common} speed={frame.speed} vis={frame.vis} hmi={hmiGeneric} />}
            {twin.kind === "compressor" && <Compressor {...common} speed={frame.speed} vis={{ ...frame.vis, pressure: frame.channels.pressure ?? 7.2 }} hmi={hmiGeneric} />}
            {twin.kind === "pv" && <PVArray {...common} vis={frame.vis} hmi={hmiGeneric} />}
          </Suspense>
          <CameraControls ref={cc} makeDefault minDistance={cam.min} maxDistance={cam.max} maxPolarAngle={Math.PI / 2.05} smoothTime={0.6} />
          <CamShot cc={cc} pos={cam.pos} look={cam.look} animate={!reduce && !clean} />
        </KitCanvas>
      </div>

      {!clean && (
      <>
      {/* hover tag */}
      <AnimatePresence>
        {hoverComp && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="pointer-events-none absolute left-1/2 top-5 -translate-x-1/2 rounded-full border border-white/10 bg-[#0e1213]/80 px-4 py-1.5 font-mono text-[11px] uppercase text-fg backdrop-blur-md">
            {hoverComp.label}
          </motion.div>
        )}
      </AnimatePresence>

      {/* left: machines and scenarios */}
      <aside className="glass pointer-events-auto absolute left-4 top-4 flex max-h-[calc(100%-9rem)] w-[300px] flex-col overflow-hidden rounded-[6px] md:left-6 md:top-6">
        <nav aria-label="Twins" className="grid grid-cols-4 border-b border-white/10">
          {TWINS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => router.push(`/twins/${t.id}`)}
              aria-current={t.id === twin.id ? "page" : undefined}
              className={clsx("px-1 py-2.5 font-mono text-[10px] uppercase transition-colors", t.id === twin.id ? "bg-white/10 text-fg" : "text-fg-faint hover:text-fg")}
            >
              {t.name}
            </button>
          ))}
        </nav>
        <div className="border-b border-white/10 px-4 py-3">
          <h1 className="font-headline text-[22px] font-semibold leading-tight tracking-[-0.01em] text-fg">{twin.name}</h1>
          <p className="mt-0.5 text-[12.5px] leading-snug text-fg-dim">{twin.model}</p>
        </div>
        <ul className="flex-1 overflow-y-auto p-2" aria-label="Scenarios">
          {twin.scenarios.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => chooseScenario(s.id)}
                aria-pressed={s.id === scenario.id}
                className={clsx("group w-full rounded-[4px] px-3 py-2.5 text-left transition-colors", s.id === scenario.id ? "bg-white/[0.08]" : "hover:bg-white/[0.04]")}
              >
                <span className="flex items-center justify-between">
                  <span className="text-[14px] font-medium text-fg">{s.name}</span>
                  {s.id === scenario.id && <span className="h-1.5 w-1.5 rounded-full" style={{ background: STAGE_TONE[frame.stage] }} />}
                </span>
                <span className="mt-0.5 block text-[12px] leading-snug text-fg-faint">{s.failureMode}</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      {/* top right: view modes and quality */}
      <div className="glass absolute right-4 top-4 hidden items-center gap-1 rounded-full p-1 md:right-[412px] md:top-6 md:flex">
        {VIEWS.map(({ v, label, icon: I }) => (
          <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v} className={clsx("inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12.5px] transition-colors", view === v ? "bg-paper text-ink" : "text-fg-dim hover:text-fg")}>
            <I size={14} /> {label}
          </button>
        ))}
        <QualitySwitch />
      </div>

      {/* right: story, channels, component */}
      <aside className="glass absolute bottom-[104px] right-4 top-4 hidden w-[380px] flex-col overflow-hidden rounded-[6px] md:right-6 md:top-6 md:flex">
        <div className="border-b border-white/10 p-4">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 font-mono text-[10.5px] uppercase" style={{ color: STAGE_TONE[frame.stage] }}>
              <span className="h-2 w-2 rounded-full" style={{ background: STAGE_TONE[frame.stage] }} />
              {STAGE_WORD[frame.stage]} · {fmtHours(frame.hours, scenario.durationH)}
            </span>
            <ProvenanceMark kind="simulated" />
          </div>
          <div>
            <motion.div key={`${scenario.id}-${frame.stage}`} initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
              <p className="mt-2 text-[15px] font-medium leading-snug text-fg">{story.what}</p>
              <p className="mt-1.5 text-[13px] leading-snug text-fg-dim">
                <span className="text-fg-faint">Why. </span>
                {story.why}
              </p>
              <p className="mt-1.5 text-[13px] leading-snug text-fg">
                <span className="text-fg-faint">Do. </span>
                {story.todo}
              </p>
            </motion.div>
          </div>
          {frame.alarm && <p className="mt-2 rounded-[3px] bg-[#5a1d14]/70 px-2.5 py-1.5 font-mono text-[11px] uppercase text-[#ffb3a6]">{frame.alarm}</p>}
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3">
          {comp && (
            <div className="mb-3 rounded-[4px] border border-white/10 bg-white/[0.03] p-3">
              <div className="flex items-center justify-between">
                <span className="text-[13.5px] font-medium text-fg">{comp.label}</span>
                <button type="button" onClick={() => setPicked(null)} aria-label="Clear the selected part" className="text-fg-faint hover:text-fg">
                  <X size={14} />
                </button>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-3">
                <div>
                  <div className="font-mono text-[10px] uppercase text-fg-faint">Health</div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${Math.max(2, (frame.health[comp.id] ?? 1) * 100)}%`, background: (frame.health[comp.id] ?? 1) > 0.7 ? "#4f8f63" : (frame.health[comp.id] ?? 1) > 0.4 ? "#d9a03a" : "#d2553f" }} />
                  </div>
                  <div className="mt-1 font-mono text-[12px] tabular-nums text-fg">{Math.round((frame.health[comp.id] ?? 1) * 100)}%</div>
                </div>
                <div>
                  <div className="font-mono text-[10px] uppercase text-fg-faint">Temperature</div>
                  <div className="mt-1 font-mono text-[18px] tabular-nums text-fg">{frame.temps[comp.id] !== undefined ? `${frame.temps[comp.id].toFixed(1)} °C` : "not sensed"}</div>
                </div>
              </div>
            </div>
          )}
          <ul className="flex flex-col gap-3">
            {shown.map((c) => (
              <ChannelRow key={c.id} c={c} series={series} u={u} hot={!!comp?.channels.includes(c.id)} onSeek={seek} />
            ))}
          </ul>
        </div>
      </aside>

      {/* bottom: timeline */}
      <div className="glass absolute inset-x-4 bottom-4 rounded-[6px] px-4 py-3 md:inset-x-6 md:bottom-6">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => setPlaying((v) => !v)} className="grid h-9 w-9 place-items-center rounded-full bg-paper text-ink" aria-label={playing ? "Pause the scenario" : "Play the scenario"}>
            {playing ? <Pause size={15} weight="fill" /> : <Play size={15} weight="fill" />}
          </button>
          <div className="flex rounded-full border border-white/10 p-0.5" role="group" aria-label="Playback speed">
            {SPEEDS.map((s, i) => (
              <button key={s.label} type="button" aria-pressed={speed === i} onClick={() => setSpeed(i)} className={clsx("h-7 rounded-full px-2.5 font-mono text-[11px]", speed === i ? "bg-white/15 text-fg" : "text-fg-faint hover:text-fg")}>
                {s.label}
              </button>
            ))}
          </div>
          <div className="flex gap-1.5">
            {scenario.stages.map((m) => (
              <button key={m.stage} type="button" onClick={() => seek(m.at + 0.02)} className="inline-flex h-7 items-center gap-1.5 rounded-full border border-white/10 px-2.5 text-[11.5px] text-fg-dim hover:text-fg">
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: STAGE_TONE[m.stage] }} />
                {m.label}
              </button>
            ))}
          </div>
          <span className="ml-auto hidden font-mono text-[11px] text-fg-faint lg:inline">
            {scenario.name} · {Math.round(scenario.durationH / (scenario.durationH > 48 ? 24 : 1))} {scenario.durationH > 48 ? "days" : "hours"} simulated
          </span>
          <Link href={`/diagnosis`} className="hidden items-center gap-1 text-[12px] text-signal hover:underline lg:inline-flex">
            <Lightning size={13} /> Diagnosis
          </Link>
        </div>
        <Timeline stages={scenario.stages} u={u} onSeek={seek} series={series} />
      </div>

      </>
      )}
      {/* mobile: view and story fallback */}
      <div className={clsx("glass absolute inset-x-4 top-[calc(100%-15rem)] rounded-[6px] p-3 md:hidden", clean && "hidden")}>
        <p className="text-[13px] leading-snug text-fg">{story.what}</p>
        <div className="mt-2 flex gap-1">
          {VIEWS.map(({ v, label }) => (
            <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v} className={clsx("h-7 flex-1 rounded-full text-[11px]", view === v ? "bg-paper text-ink" : "text-fg-dim")}>
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Sets the camera once the canvas has mounted CameraControls (a parent effect runs too early). */
function CamShot({ cc, pos, look, animate }: { cc: React.RefObject<CameraControls | null>; pos: [number, number, number]; look: [number, number, number]; animate: boolean }) {
  useEffect(() => {
    void cc.current?.setLookAt(...pos, ...look, animate);
  }, [cc, pos, look, animate]);
  return null;
}

function level(c: ChannelDef, v: number): "ok" | "warn" | "alarm" {
  if (!Number.isFinite(v)) return "ok";
  if (c.lowIsBad) {
    if (c.alarm !== undefined && v <= c.alarm) return "alarm";
    if (c.warn !== undefined && v <= c.warn) return "warn";
    return "ok";
  }
  if (c.alarm !== undefined && v >= c.alarm) return "alarm";
  if (c.warn !== undefined && v >= c.warn) return "warn";
  return "ok";
}

function ChannelRow({ c, series, u, hot, onSeek }: { c: ChannelDef; series: TwinFrame[]; u: number; hot: boolean; onSeek: (u: number) => void }) {
  const vals = series.map((f) => f.channels[c.id]);
  const finite = vals.filter(Number.isFinite) as number[];
  const lo = Math.min(...finite, c.lowIsBad ? (c.alarm ?? Infinity) : Infinity);
  const hi = Math.max(...finite, c.lowIsBad ? -Infinity : (c.alarm ?? -Infinity));
  const span = hi - lo || 1;
  const W = 340;
  const H = 46;
  const k = Math.round(u * (series.length - 1));
  const now = vals[k];
  const lv = level(c, now);
  const Y = (v: number) => H - 4 - ((v - lo) / span) * (H - 8);
  let past = "";
  let all = "";
  vals.forEach((v, i) => {
    if (!Number.isFinite(v)) return;
    const x = (i / (vals.length - 1)) * W;
    const seg = `${all ? "L" : "M"}${x.toFixed(1)} ${Y(v).toFixed(1)}`;
    all += seg;
    if (i <= k) past += `${past ? "L" : "M"}${x.toFixed(1)} ${Y(v).toFixed(1)}`;
  });
  const tone = lv === "alarm" ? "#ff6b55" : lv === "warn" ? "#f0b544" : "#7fd6c4";
  return (
    <li className={clsx("rounded-[4px] px-2 py-1.5 transition-colors", hot && "bg-white/[0.04]")}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="truncate text-[12px] text-fg-dim">
          {c.label}
          {c.source === "engine" && <span className="ml-1.5 font-mono text-[9.5px] uppercase text-signal">engine</span>}
        </span>
        <span className="font-mono text-[14px] tabular-nums" style={{ color: tone }}>
          {Number.isFinite(now) ? now.toFixed(c.dp) : "n/a"}
          <span className="ml-1 text-[10px] text-fg-faint">{c.unit}</span>
        </span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mt-1 block h-[46px] w-full cursor-pointer"
        preserveAspectRatio="none"
        onClick={(e) => {
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          onSeek((e.clientX - r.left) / r.width);
        }}
        role="img"
        aria-label={`${c.label} over the scenario; select to jump`}
      >
        {c.warn !== undefined && <line x1={0} x2={W} y1={Y(c.warn)} y2={Y(c.warn)} stroke="#f0b544" strokeOpacity={0.35} strokeDasharray="3 3" />}
        {c.alarm !== undefined && <line x1={0} x2={W} y1={Y(c.alarm)} y2={Y(c.alarm)} stroke="#ff6b55" strokeOpacity={0.45} strokeDasharray="3 3" />}
        <path d={all} fill="none" stroke="rgba(229,225,212,0.16)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        <path d={past} fill="none" stroke={tone} strokeWidth={1.6} vectorEffect="non-scaling-stroke" />
        {Number.isFinite(now) && <circle cx={(k / (vals.length - 1)) * W} cy={Y(now)} r={2.6} fill={tone} />}
      </svg>
    </li>
  );
}

function Timeline({ stages, u, onSeek, series }: { stages: { stage: Stage; at: number }[]; u: number; onSeek: (u: number) => void; series: TwinFrame[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef(false);
  const at = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect();
    onSeek((clientX - r.left) / r.width);
  };
  // severity ribbon: max fault severity over time
  const sev = series.map((f) => f.faults.reduce((m, x) => Math.max(m, x.severity), 0));
  return (
    <div
      ref={ref}
      role="slider"
      aria-label="Scenario time"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(u * 100)}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") onSeek(Math.min(0.999, u + 0.01));
        if (e.key === "ArrowLeft") onSeek(Math.max(0, u - 0.01));
      }}
      onPointerDown={(e) => {
        drag.current = true;
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        at(e.clientX);
      }}
      onPointerMove={(e) => drag.current && at(e.clientX)}
      onPointerUp={() => (drag.current = false)}
      className="relative mt-3 h-10 cursor-pointer select-none"
    >
      <div className="absolute inset-x-0 top-0 flex h-2 overflow-hidden rounded-full">
        {stages.map((s, i) => (
          <div key={s.stage} style={{ width: `${((stages[i + 1]?.at ?? 1) - s.at) * 100}%`, background: STAGE_TONE[s.stage], opacity: 0.75 }} />
        ))}
      </div>
      <svg viewBox="0 0 360 24" preserveAspectRatio="none" className="absolute inset-x-0 top-3 h-6 w-full">
        <path d={`M0 24 ${sev.map((v, i) => `L${(i / (sev.length - 1)) * 360} ${24 - v * 22}`).join(" ")} L360 24 Z`} fill="rgba(255,107,85,0.18)" stroke="rgba(255,107,85,0.55)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="absolute -top-1 bottom-0 w-[2px] bg-paper" style={{ left: `${u * 100}%` }}>
        <div className="absolute -left-[5px] -top-0.5 h-3 w-3 rounded-full border-2 border-paper bg-[#0c0f10]" />
      </div>
    </div>
  );
}

function QualitySwitch() {
  const tier = useQuality((s) => s.tier);
  const set = useQuality((s) => s.set);
  const next: Record<Tier, Tier> = { high: "medium", medium: "low", low: "high" };
  return (
    <button type="button" onClick={() => set(next[tier], true)} title="Render quality: select to change" className="ml-1 inline-flex h-8 items-center rounded-full border border-white/10 px-3 font-mono text-[10.5px] uppercase text-fg-faint hover:text-fg">
      {tier}
    </button>
  );
}


