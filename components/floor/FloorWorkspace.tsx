"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, ArrowsOutCardinal, CornersIn, Cube, MapTrifold, Lightning, Thermometer, Waveform, FilmSlate, Fire, Stop, Siren, Target, Trophy } from "@phosphor-icons/react";
import { plant } from "@/lib/plant";
import { useAnalysis, useMachineTag } from "@/lib/useAnalysis";
import { twinById } from "@/lib/twins/registry";
import { useFeed } from "@/lib/agents/feed";
import { liveOverride, useLive } from "@/lib/live";
import { useKarkhana } from "@/lib/store";
import { Engraved, Plate, PlateField } from "@/components/world/Plate";
import { InspectionTag } from "@/components/world/Tag";
import { ProvenanceMark } from "@/components/world/Marks";
import { PlantRegister } from "@/components/register/PlantRegister";
import type { FloorHandle, FloorMachine } from "@/components/three/FloorScene";

const FloorScene = dynamic(() => import("@/components/three/FloorScene").then((m) => m.FloorScene), {
  ssr: false,
  loading: () => <SceneLoading />,
});

function SceneLoading() {
  return (
    <div className="grid h-full place-items-center">
      <p className="font-mono text-[12px] uppercase tracking-[0.12em] text-fg-faint">Lighting the shed</p>
    </div>
  );
}

const sensorIcon = { vibration: Waveform, current: Lightning, temperature: Thermometer, position: Waveform, controller: Waveform } as const;

export function FloorWorkspace() {
  const reduce = !!useReducedMotion();
  const { analysis, axis } = useAnalysis();
  const hero = useMachineTag("cnc-04", analysis.tag);
  const [view, setView] = useState<"3d" | "plan">("3d");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [heat, setHeat] = useState(false);
  const [touring, setTouring] = useState(false);
  const scene = useRef<FloorHandle>(null);
  const anchors = useRef<Record<string, { x: number; y: number; visible: boolean }>>({});
  const labelEls = useRef<Record<string, HTMLDivElement | null>>({});
  // move the DOM nameplates to the projected anchors every frame
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      for (const [id, el] of Object.entries(labelEls.current)) {
        const a = anchors.current[id];
        if (!el || !a) continue;
        el.style.transform = `translate3d(${a.x}px, ${a.y}px, 0) translate(-50%, -100%)`;
        el.style.opacity = a.visible ? "1" : "0";
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [view]);

  const liveTags = useLive((st) => st.tags);
  const liveDevices = useLive((st) => st.devices);
  const machines: FloorMachine[] = useMemo(
    () =>
      plant.machines.map((m) => {
        const lo = liveOverride(m.id, liveTags, liveDevices);
        if (lo) return { ...m, tag: lo.tag, running: lo.tag !== "stop", stateNote: lo.note };
        if (m.id === "cnc-04") return { ...m, tag: hero.tag, running: hero.tag !== "stop", stateNote: hero.note || (analysis.tag === "ok" ? "Running within monitored conditions." : analysis.hypotheses[0].fault + ".") };
        if (m.id === "lathe-05") return { ...m, tag: "idle", running: false, stateNote: "Idle: waiting for bar stock (shift plan)." };
        return { ...m, tag: m.state, running: true };
      }),
    [hero.tag, hero.note, analysis, liveTags, liveDevices],
  );
  // simulated surface temperatures for the floor heat map
  const temps = useMemo(() => {
    const t: Record<string, number> = {};
    machines.forEach((m) => {
      t[m.id] = m.id === "cnc-04" ? analysis.sf.tempC + 8 : m.tag === "idle" ? 27 : m.tag === "ok" ? 36 : 54;
    });
    return t;
  }, [machines, analysis.sf.tempC]);
  // follow alerts: when an agent raises an action on a machine, fly there
  const [follow, setFollow] = useState(false);
  const latest = useFeed((s) => s.msgs[0]);
  const [toast, setToast] = useState<{ id: string; text: string; agent: string } | null>(null);
  const lastSeen = useRef<string | null>(null);
  useEffect(() => {
    if (!follow || !latest || latest.id === lastSeen.current || latest.level !== "act") return;
    lastSeen.current = latest.id;
    const id = latest.machine.toLowerCase();
    const m = machines.find((x) => x.id === id);
    if (!m) return;
    const t0 = window.setTimeout(() => {
      setSelectedId(id);
      setTouring(false);
      scene.current?.focus(m);
      setToast({ id: latest.id, text: latest.text, agent: `${latest.agent} · ${latest.machine}` });
    }, 0);
    const t1 = window.setTimeout(() => setToast(null), 7000);
    return () => {
      window.clearTimeout(t0);
      window.clearTimeout(t1);
    };
  }, [follow, latest, machines]);

  const tagged = machines.filter((m) => m.tag !== "ok" && m.tag !== "idle");
  const selected = machines.find((m) => m.id === selectedId) ?? null;
  const twin = selected ? twinById(selected.id) : undefined;

  // challenge: find the failing machine in 30 seconds
  const [chal, setChal] = useState<{ t0: number; miss?: string; result?: { ok: boolean; s: number } } | null>(null);
  const [chalNow, setChalNow] = useState(0);
  useEffect(() => {
    if (!chal || chal.result) return;
    const id = window.setInterval(() => {
      const now = Date.now();
      setChalNow(now);
      if (now - chal.t0 >= 30000) {
        setChal((c) => (c ? { ...c, result: { ok: false, s: 30 } } : c));
        const m = machines.find((x) => x.id === "cnc-04");
        if (m) scene.current?.focus(m);
        setSelectedId("cnc-04");
      }
    }, 200);
    return () => window.clearInterval(id);
  }, [chal, machines]);
  const startChallenge = () => {
    if (useKarkhana.getState().scenario !== "degraded") useKarkhana.getState().setScenario("degraded");
    setSelectedId(null);
    scene.current?.reset();
    const t0 = Date.now();
    setChalNow(t0);
    setChal({ t0 });
  };
  const HINTS: Record<string, string> = {
    "lathe-05": "Not this one. It is idle, not failing. Look for a machine that is running hot.",
    default: "Not this one. It is inside its own baseline. Try the heat map or the beacons.",
  };

  const select = (id: string) => {
    if (chal && !chal.result) {
      if (id === "cnc-04") setChal({ ...chal, result: { ok: true, s: (Date.now() - chal.t0) / 1000 } });
      else setChal({ ...chal, miss: HINTS[id] ?? HINTS.default });
    }
    setSelectedId(id);
    setTouring(false);
    const m = machines.find((x) => x.id === id);
    if (m) scene.current?.focus(m);
  };
  const tour = async () => {
    if (touring) {
      scene.current?.stopTour();
      setTouring(false);
      return;
    }
    setSelectedId(null);
    setTouring(true);
    await scene.current?.tour();
    setTouring(false);
  };

  if (view === "plan") {
    return (
      <div className="flex flex-col">
        <ViewSwitch view={view} setView={setView} className="mx-4 mt-5 self-start md:mx-8" />
        <PlantRegister plant={{ ...plant, machines: machines.map((m) => ({ ...m, state: m.tag === "idle" ? "ok" : m.tag })) }} heroId="cnc-04" />
      </div>
    );
  }

  return (
    <div className="workspace relative overflow-hidden bg-[#101315]">
      <div className="absolute inset-0">
        <FloorScene ref={scene} machines={machines} selectedId={selectedId} onSelect={select} axis={axis} reduceMotion={reduce} heat={heat} temps={temps} anchors={anchors} />
      </div>

      {/* nameplates, positioned from the 3D projection */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {machines.map((m) => (
          <div key={m.id} ref={(el) => void (labelEls.current[m.id] = el)} className="absolute left-0 top-0 flex flex-col items-center gap-1.5 opacity-0 transition-opacity duration-200 will-change-transform">
            <button
              type="button"
              onClick={() => select(m.id)}
              className={clsx("glass pointer-events-auto whitespace-nowrap rounded-full px-3 py-1 text-left", selectedId === m.id && "outline outline-1 outline-offset-2 outline-[#7fd6c4]")}
              aria-label={`${m.name}, ${m.tag}`}
            >
              <span className="font-headline text-[13.5px] font-semibold tracking-[-0.01em] text-fg">{m.name}</span>
              <span className="ml-2 font-mono text-[9.5px] uppercase text-fg-faint">{m.tag === "idle" ? "idle" : m.running ? "running" : "stopped"}</span>
            </button>
            {m.tag !== "ok" && m.tag !== "idle" && <InspectionTag state={m.tag} machine={m.name} size="xs" swing={false} />}
          </div>
        ))}
      </div>

      {/* headline */}
      <div className="glass pointer-events-none absolute left-4 top-4 max-w-[30rem] rounded-[14px] px-5 py-4 md:left-6 md:top-6">
        <p className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-fg-faint">
          {plant.name} · {plant.shift} · live
        </p>
        <h1 className="mt-1.5 font-headline text-[26px] font-semibold leading-[1.05] tracking-[-0.02em] text-fg md:text-[32px]">
          {machines.length} machines on the floor.{" "}
          <span className={tagged.length ? "text-[#ff9a72]" : "text-[#6fd39a]"}>
            {tagged.length === 0 ? "None need attention." : tagged.length === 1 ? "One carries a tag." : `${tagged.length} carry tags.`}
          </span>
        </h1>
        <p className="mt-1.5 text-[13px] leading-relaxed text-fg-dim">Drag to orbit, scroll to zoom. Select a machine to fly in and open its twin.</p>
      </div>

      {/* view controls */}
      <div className="glass absolute bottom-4 left-4 flex flex-wrap items-center gap-1 rounded-full p-1 md:bottom-6 md:left-6">
        <ViewSwitch view={view} setView={setView} />
        <CtlButton onClick={tour} pressed={touring} icon={touring ? Stop : FilmSlate} label={touring ? "Stop tour" : "Fly-through"} />
        <CtlButton onClick={() => setHeat((h) => !h)} pressed={heat} icon={Fire} label="Heat map" />
        <CtlButton onClick={() => setFollow((f) => !f)} pressed={follow} icon={Siren} label="Follow alerts" />
        <CtlButton onClick={startChallenge} pressed={!!chal && !chal.result} icon={Target} label="Spot the fault" />
        <CtlButton onClick={() => scene.current?.top()} icon={ArrowsOutCardinal} label="Top" />
        <CtlButton
          onClick={() => {
            setSelectedId(null);
            setTouring(false);
            scene.current?.reset();
          }}
          icon={CornersIn}
          label="Reset"
        />
      </div>

      {/* challenge overlay */}
      <AnimatePresence>
        {chal && (
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="glass absolute left-1/2 top-20 z-20 w-[min(92vw,440px)] -translate-x-1/2 rounded-[16px] p-4" role="status" aria-live="polite">
            {chal.result ? (
              <div className="flex items-start gap-3">
                <span className={clsx("grid h-10 w-10 shrink-0 place-items-center rounded-full", chal.result.ok ? "bg-[#6fd39a]/15 text-[#6fd39a]" : "bg-[#ff8a6b]/15 text-[#ff8a6b]")}>
                  {chal.result.ok ? <Trophy size={20} weight="fill" /> : <Target size={20} />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-headline text-[17px] font-semibold text-fg">{chal.result.ok ? `Found it in ${chal.result.s.toFixed(1)} s` : "Time's up. It was CNC-04."}</div>
                  <p className="mt-0.5 text-[13px] leading-snug text-fg-dim">CNC-04&apos;s front bearing is spalling. Without sensors nobody would know until it seized. Karkhana spotted it days earlier.</p>
                  <div className="mt-3 flex gap-2">
                    <Link href="/twins/cnc-04?scenario=bearing-spall" className="inline-flex h-9 items-center gap-1.5 rounded-full bg-paper px-4 text-[13px] font-semibold text-ink">
                      See inside <ArrowRight size={13} weight="bold" />
                    </Link>
                    <button type="button" onClick={startChallenge} className="h-9 rounded-full border border-white/15 px-4 text-[13px] text-fg hover:bg-white/[0.06]">
                      Try again
                    </button>
                    <button type="button" onClick={() => setChal(null)} className="h-9 rounded-full px-3 text-[13px] text-fg-dim hover:text-fg">
                      Close
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div>
                <div className="flex items-baseline justify-between">
                  <div className="font-headline text-[17px] font-semibold text-fg">Spot the failing machine</div>
                  <div className="font-mono text-[20px] tabular-nums text-brass">{Math.max(0, 30 - (chalNow - chal.t0) / 1000).toFixed(1)} s</div>
                </div>
                <p className="mt-0.5 text-[13px] leading-snug text-fg-dim">{chal.miss ?? "One of these six is about to break. Click it. The heat map, beacons and rings will help."}</p>
                <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/[0.08]">
                  <div className="h-full bg-brass" style={{ width: `${Math.max(0, 100 - ((chalNow - chal.t0) / 30000) * 100)}%` }} />
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* production strip */}
      <div className="glass absolute bottom-4 right-4 hidden items-stretch overflow-hidden rounded-[14px] md:bottom-6 md:right-6 md:flex">
        {machines.map((m) => (
          <button key={m.id} type="button" onClick={() => select(m.id)} className={clsx("flex flex-col items-start gap-0.5 border-r border-white/10 px-3.5 py-2.5 text-left transition-colors last:border-r-0 hover:bg-white/[0.06]", selectedId === m.id && "bg-white/[0.08]")}>
            <span className="font-headline text-[13.5px] font-semibold text-fg">{m.name}</span>
            <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-fg-dim">
              <StateDot tag={m.tag} />
              {m.tag === "idle" ? "Idle" : m.tag === "ok" ? "Running" : m.tag}
            </span>
          </button>
        ))}
      </div>

      <AnimatePresence>
        {toast && (
          <motion.div key={toast.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="glass absolute bottom-24 left-1/2 w-[min(520px,calc(100%-2rem))] -translate-x-1/2 rounded-[14px] px-4 py-3" role="status">
            <div className="flex items-center gap-2 font-mono text-[10.5px] uppercase text-[#ff9a72]">
              <Siren size={13} /> {toast.agent}
            </div>
            <p className="mt-1 text-[13.5px] leading-snug text-fg">{toast.text}</p>
          </motion.div>
        )}
      </AnimatePresence>

      {heat && (
        <div className="glass absolute left-1/2 top-4 flex -translate-x-1/2 items-center gap-3 rounded-full px-4 py-1.5 md:top-6">
          <span className="font-mono text-[10.5px] uppercase text-fg-faint">Surface heat</span>
          <span className="h-1.5 w-28 rounded-full bg-[linear-gradient(90deg,#3caaff,#ffaa28,#ff4628)]" />
          <ProvenanceMark kind="simulated" />
        </div>
      )}

      {/* selected machine */}
      <AnimatePresence>
        {selected && (
          <motion.aside
            key={selected.id}
            initial={reduce ? false : { opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduce ? undefined : { opacity: 0, x: 16 }}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
            className="absolute right-4 top-4 w-[min(360px,calc(100%-2rem))] md:right-6 md:top-6"
            aria-label={`${selected.name} details`}
          >
            <Plate inset={9} className="px-6 pb-5 pt-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <Engraved as="h2" className="text-[34px] font-bold leading-[0.9] tracking-[0.06em]">
                    {selected.name}
                  </Engraved>
                  <p className="engraved mt-1.5 text-[13.5px]">{selected.model}</p>
                </div>
                <ProvenanceMark kind="simulated" onPlate className="mt-1" />
              </div>
              <div className="mt-4 flex flex-col gap-1.5 border-t border-ink/20 pt-3">
                <PlateField label="Installed" value={selected.year} />
                <PlateField label="Rated power" value={selected.ratedKW} unit="kW" />
                {selected.rpm && <PlateField label="Max speed" value={selected.rpm.toLocaleString("en-IN")} unit="rpm" />}
              </div>
              <p className="engraved mt-3 border-t border-ink/20 pt-3 text-[13.5px] leading-snug">{selected.temperament}</p>
            </Plate>
            <div className="glass mt-3 rounded-[14px] p-4">
              <div className="flex items-start gap-4">
                {selected.tag !== "idle" && <InspectionTag state={selected.tag} machine={selected.name} note={selected.stateNote} size="sm" className="shrink-0" />}
                <div className="min-w-0 flex-1">
                  {selected.tag === "idle" && <p className="mb-3 text-[13.5px] leading-snug text-fg-dim">{selected.stateNote}</p>}
                  <h3 className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-fg-faint">Sensors</h3>
                  {selected.sensors.length ? (
                    <ul className="mt-1.5 flex flex-col gap-1.5">
                      {selected.sensors.map((s) => {
                        const Icon = sensorIcon[s.kind];
                        return (
                          <li key={s.id} className="flex items-center gap-2 text-[13px] text-fg">
                            <Icon size={15} className="text-signal" aria-hidden />
                            {s.placement}
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="mt-1.5 text-[13px] leading-snug text-fg-faint">Not instrumented yet. A panel current clamp is enough to start.</p>
                  )}
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {twin ? (
                  <Link href={`/twins/${twin.id}`} className="group inline-flex h-10 items-center gap-2 rounded-full bg-paper pl-4 pr-1.5 text-[13.5px] font-semibold text-ink">
                    Open the digital twin
                    <span className="grid h-7 w-7 place-items-center rounded-full bg-ink text-paper transition-transform group-hover:translate-x-0.5">
                      <ArrowRight size={13} weight="bold" />
                    </span>
                  </Link>
                ) : (
                  <Link href="/onboard" className="inline-flex h-10 items-center gap-2 rounded-full border border-white/15 px-4 text-[13.5px] font-medium text-fg hover:bg-white/[0.06]">
                    Add sensors <ArrowRight size={13} weight="bold" />
                  </Link>
                )}
                {selected.id === "cnc-04" && (
                  <Link href="/inspect" className="inline-flex h-10 items-center rounded-full border border-white/15 px-4 text-[13.5px] font-medium text-fg hover:bg-white/[0.06]">
                    Inspection bench
                  </Link>
                )}
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  );
}

function CtlButton({ onClick, icon: Icon, label, pressed }: { onClick: () => void; icon: typeof Cube; label: string; pressed?: boolean }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={pressed} className={clsx("inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] transition-colors", pressed ? "bg-paper text-ink" : "text-fg-dim hover:bg-white/[0.07] hover:text-fg")}>
      <Icon size={15} aria-hidden /> {label}
    </button>
  );
}

function StateDot({ tag }: { tag: string }) {
  const c = tag === "ok" ? "#43c47a" : tag === "idle" ? "var(--fg-faint)" : tag === "stop" ? "#ff5a47" : tag === "scheduled" ? "#7fb2ff" : "#ffb21e";
  return <span aria-hidden className="inline-block h-2 w-2 rounded-full" style={{ background: c }} />;
}

function ViewSwitch({ view, setView, className }: { view: "3d" | "plan"; setView: (v: "3d" | "plan") => void; className?: string }) {
  return (
    <div role="group" aria-label="Floor view" className={clsx("flex rounded-full", view === "plan" && "glass p-1", className)}>
      {(
        [
          ["3d", "Floor", Cube],
          ["plan", "Plan", MapTrifold],
        ] as const
      ).map(([v, label, Icon]) => (
        <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={clsx("flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px]", view === v ? "bg-paper font-medium text-ink" : "text-fg-dim hover:text-fg")}>
          <Icon size={15} aria-hidden /> {label}
        </button>
      ))}
    </div>
  );
}
