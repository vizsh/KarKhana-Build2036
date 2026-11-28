"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, ArrowsOutCardinal, CornersIn, Cube, MapTrifold, Lightning, Thermometer, Waveform } from "@phosphor-icons/react";
import { plant } from "@/lib/plant";
import { useAnalysis, useMachineTag } from "@/lib/useAnalysis";
import { Engraved, Plate, PlateField } from "@/components/world/Plate";
import { InspectionTag } from "@/components/world/Tag";
import { ProvenanceMark } from "@/components/world/Marks";
import { PlantRegister } from "@/components/register/PlantRegister";
import type { FloorHandle, FloorMachine } from "@/components/three/FloorScene";

const FloorScene = dynamic(() => import("@/components/three/FloorScene").then((m) => m.FloorScene), {
  ssr: false,
  loading: () => <SceneLoading />,
});

const Opening = dynamic(() => import("./Opening").then((m) => m.Opening), { ssr: false });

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
  const scene = useRef<FloorHandle>(null);

  const machines: FloorMachine[] = useMemo(
    () =>
      plant.machines.map((m) => {
        if (m.id === "cnc-04") return { ...m, tag: hero.tag, running: hero.tag !== "stop", stateNote: hero.note || (analysis.tag === "ok" ? "Running within monitored conditions." : analysis.hypotheses[0].fault + ".") };
        if (m.id === "lathe-05") return { ...m, tag: "idle", running: false, stateNote: "Idle: waiting for bar stock (shift plan)." };
        return { ...m, tag: m.state, running: true };
      }),
    [hero.tag, hero.note, analysis],
  );
  const tagged = machines.filter((m) => m.tag !== "ok" && m.tag !== "idle");
  const selected = machines.find((m) => m.id === selectedId) ?? null;

  const select = (id: string) => {
    setSelectedId(id);
    const m = machines.find((x) => x.id === id);
    if (m) scene.current?.focus(m);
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
    <div className="workspace relative overflow-hidden">
      <div className="absolute inset-0">
        <FloorScene ref={scene} machines={machines} selectedId={selectedId} onSelect={select} axis={axis} reduceMotion={reduce} />
      </div>
      <Opening />

      {/* headline: what the floor says right now */}
      <div className="pointer-events-none absolute left-4 top-5 max-w-[34rem] md:left-8 md:top-7">
        <h1 className="font-display text-[30px] font-semibold leading-[1.02] text-fg md:text-[40px]" style={{ textShadow: "0 2px 18px rgb(0 0 0 / 0.6)" }}>
          {machines.length} machines on the floor.
          <br />
          <span className={tagged.length ? "text-inspect" : "text-ok"}>
            {tagged.length === 0 ? "None need attention." : tagged.length === 1 ? "One carries a tag." : `${tagged.length} carry tags.`}
          </span>
        </h1>
        <p className="mt-2 max-w-[44ch] text-[14px] leading-relaxed text-fg-dim">
          {plant.name}, {plant.shift}. Drag to orbit, scroll to zoom, select a nameplate to focus a machine.
        </p>
      </div>

      {/* view controls */}
      <div className="absolute bottom-5 left-4 flex items-center gap-2 md:left-8">
        <ViewSwitch view={view} setView={setView} />
        <button type="button" onClick={() => scene.current?.top()} className="instrument flex h-9 items-center gap-1.5 rounded-[2px] px-3 font-display text-[13px] font-semibold uppercase tracking-[0.06em] text-fg hover:bg-graphite-3">
          <ArrowsOutCardinal size={15} aria-hidden /> Top
        </button>
        <button
          type="button"
          onClick={() => {
            setSelectedId(null);
            scene.current?.reset();
          }}
          className="instrument flex h-9 items-center gap-1.5 rounded-[2px] px-3 font-display text-[13px] font-semibold uppercase tracking-[0.06em] text-fg hover:bg-graphite-3"
        >
          <CornersIn size={15} aria-hidden /> Reset view
        </button>
      </div>

      {/* production strip */}
      <div className="instrument absolute bottom-5 right-4 hidden items-stretch rounded-[2px] md:flex md:right-8">
        {machines.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => select(m.id)}
            className={clsx("flex flex-col items-start gap-0.5 border-r border-[var(--rule)] px-3 py-2 text-left last:border-r-0 hover:bg-graphite-3", selectedId === m.id && "bg-graphite-3")}
          >
            <span className="font-display text-[13px] font-semibold tracking-[0.06em] text-fg">{m.name}</span>
            <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-fg-dim">
              <StateBar tag={m.tag} />
              {m.tag === "idle" ? "Idle" : m.tag === "ok" ? "Running" : m.tag}
            </span>
          </button>
        ))}
      </div>

      {/* selected machine: floating inspection plate */}
      <AnimatePresence>
        {selected && (
          <motion.aside
            key={selected.id}
            initial={reduce ? false : { opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduce ? undefined : { opacity: 0, x: 16 }}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
            className="absolute right-4 top-5 w-[min(360px,calc(100%-2rem))] md:right-8 md:top-7"
            aria-label={`${selected.name} details`}
          >
            <Plate inset={9} className="px-6 pb-5 pt-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <Engraved as="h2" className="text-[34px] font-bold leading-[0.9] tracking-[0.06em]">{selected.name}</Engraved>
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
            <div className="mt-4 flex items-start gap-4">
              {selected.tag !== "idle" && <InspectionTag state={selected.tag} machine={selected.name} note={selected.stateNote} size="lg" className="shrink-0" />}
              <div className="min-w-0 flex-1 pt-1">
                {selected.tag === "idle" && <p className="mb-3 text-[13.5px] leading-snug text-fg-dim">{selected.stateNote}</p>}
                <h3 className="font-display text-[12px] font-semibold uppercase tracking-[0.1em] text-fg-dim">Sensors</h3>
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
                  <p className="mt-1.5 text-[13px] leading-snug text-fg-faint">Not instrumented. Monitoring needs at least a panel current clamp.</p>
                )}
                {selected.id === "cnc-04" ? (
                  <Link href="/inspect" className="mat-aluminium engraved mt-4 inline-flex h-10 items-center gap-2 rounded-[2px] px-4 font-display text-[14px] font-semibold uppercase tracking-[0.08em]">
                    Open inspection <ArrowRight size={16} weight="bold" aria-hidden />
                  </Link>
                ) : (
                  <Link href="/onboard" className="mt-4 inline-flex h-10 items-center gap-2 rounded-[2px] border border-[var(--rule)] px-4 font-display text-[14px] font-semibold uppercase tracking-[0.08em] text-fg hover:bg-graphite-3">
                    Add sensors <ArrowRight size={16} weight="bold" aria-hidden />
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

function StateBar({ tag }: { tag: string }) {
  const c = tag === "ok" ? "var(--ok)" : tag === "idle" ? "var(--fg-faint)" : tag === "stop" ? "var(--stop)" : tag === "scheduled" ? "var(--brass)" : "var(--inspect)";
  return <span aria-hidden className="inline-block h-2.5 w-1" style={{ background: c }} />;
}

function ViewSwitch({ view, setView, className }: { view: "3d" | "plan"; setView: (v: "3d" | "plan") => void; className?: string }) {
  return (
    <div role="group" aria-label="Floor view" className={clsx("instrument flex rounded-[2px] p-0.5", className)}>
      {(
        [
          ["3d", "Floor", Cube],
          ["plan", "Plan", MapTrifold],
        ] as const
      ).map(([v, label, Icon]) => (
        <button
          key={v}
          type="button"
          aria-pressed={view === v}
          onClick={() => setView(v)}
          className={clsx(
            "flex h-8 items-center gap-1.5 rounded-[1px] px-3 font-display text-[13px] font-semibold uppercase tracking-[0.06em]",
            view === v ? "bg-paper text-ink" : "text-fg-dim hover:text-fg",
          )}
        >
          <Icon size={15} aria-hidden /> {label}
        </button>
      ))}
    </div>
  );
}
