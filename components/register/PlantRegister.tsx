"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, Lightning, Thermometer, Waveform } from "@phosphor-icons/react";
import { Engraved, Plate, PlateField } from "@/components/world/Plate";
import { InspectionTag } from "@/components/world/Tag";
import Link from "next/link";
import { ProvenanceMark } from "@/components/world/Marks";
import { RulingLayer } from "@/components/world/RulingLayer";
import type { Machine, Plant } from "@/lib/schema";

const SHED = { w: 24, d: 14 }; // metres

const sensorIcon = {
  vibration: Waveform,
  current: Lightning,
  temperature: Thermometer,
  position: Waveform,
  controller: Waveform,
} as const;

const sensorWord = {
  vibration: "Vibration",
  current: "Current clamp",
  temperature: "Temperature",
  position: "Axis position",
  controller: "Controller tags",
} as const;

export function PlantRegister({ plant, heroId }: { plant: Plant; heroId: string }) {
  const [selectedId, setSelectedId] = useState(heroId);
  const reduce = useReducedMotion();
  const selected = plant.machines.find((m) => m.id === selectedId) ?? plant.machines[0];
  const attention = plant.machines.filter((m) => m.state !== "ok");

  const rules = useMemo(() => [{ from: `plate-${selected.id}`, to: "detail", via: "aisle" }], [selected.id]);

  return (
    <div className="flex flex-col">
      <main className="grid flex-1 grid-cols-1 gap-8 px-4 pb-10 pt-8 md:px-8 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-12 xl:grid-cols-[minmax(0,1fr)_440px]">
        {/* Floor register */}
        <section aria-labelledby="floor-heading" className="flex min-w-0 flex-col gap-5">
          <div className="max-w-[60ch]">
            <h1 id="floor-heading" className="font-display text-[34px] font-semibold leading-[1.05] tracking-[-0.005em] text-fg md:text-[44px]">
              {plant.machines.length} machines on the floor.{" "}
              <span className="text-inspect">
                {attention.length === 1 ? "One needs attention." : `${attention.length} need attention.`}
              </span>
            </h1>
            <p className="mt-3 text-[15px] leading-relaxed text-fg-dim">
              Each machine carries its nameplate. A tag on a plate means the engine found something worth a look. Select a plate to read it.
            </p>
          </div>

          <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:overflow-visible md:px-0">
          <div className="mat-board min-w-[600px] rounded-[2px] px-5 pb-20 pt-5">
          <div
            className="relative w-full"
            style={{ aspectRatio: `${SHED.w} / ${SHED.d}` }}
            role="listbox"
            aria-label="Shop floor layout"
          >
            {/* painted floor: central aisle and the compressor bay partition */}
            <div aria-hidden data-rule="aisle" className="absolute inset-x-[3%] top-[45%] h-[10%] border-y border-dashed border-paper/15" />
            <div aria-hidden className="absolute bottom-0 top-[58%] left-[78%] border-l border-paper/20" />
            <span aria-hidden className="absolute left-[3%] top-[47.5%] font-mono text-[10px] uppercase tracking-[0.14em] text-fg-faint">
              Aisle
            </span>
            <span aria-hidden className="absolute bottom-[3%] left-[80%] font-mono text-[10px] uppercase tracking-[0.14em] text-fg-faint">
              Utility bay
            </span>

            {plant.machines.map((m, i) => (
              <MachinePlate
                key={m.id}
                machine={m}
                index={i}
                selected={m.id === selected.id}
                onSelect={() => setSelectedId(m.id)}
                reduce={!!reduce}
              />
            ))}
          </div>
          </div>
          </div>

          <p className="font-mono text-[11px] leading-relaxed text-fg-faint">
            Demo plant. Machines, history and readings are synthetic and labelled as simulated wherever they appear.
          </p>
        </section>

        {/* Selected machine: the full nameplate */}
        <AnimatePresence mode="wait">
          <motion.div
            key={selected.id}
            initial={reduce ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, y: -6 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="lg:sticky lg:top-8 lg:self-start"
          >
            <MachineDetail machine={selected} />
          </motion.div>
        </AnimatePresence>
      </main>

      <RulingLayer rules={rules} minWidth={1024} />
    </div>
  );
}

function MachinePlate({
  machine: m,
  index,
  selected,
  onSelect,
  reduce,
}: {
  machine: Machine;
  index: number;
  selected: boolean;
  onSelect: () => void;
  reduce: boolean;
}) {
  const left = (m.floor.x / SHED.w) * 100;
  const top = (m.floor.z / SHED.d) * 100;

  return (
    <motion.button
      type="button"
      role="option"
      aria-selected={selected}
      onClick={onSelect}
      data-rule={`plate-${m.id}`}
      className="absolute w-[24%] max-w-[176px] min-w-[118px] -translate-x-1/2 -translate-y-1/2 text-left"
      style={{ left: `${left}%`, top: `${top}%` }}
    >
      <motion.div
        initial={reduce ? false : { opacity: 0, clipPath: "inset(0 100% 0 0)" }}
        animate={{ opacity: 1, clipPath: "inset(-8px -8px -8px -8px)" }}
        transition={{ duration: 0.5, delay: 0.08 * index, ease: [0.22, 1, 0.36, 1] }}
      >
      <Plate
        inset={5}
        className={clsx(
          "px-3 pb-2.5 pt-3 transition-[outline-color] duration-200",
          selected ? "outline outline-1 outline-offset-[3px] outline-signal" : "outline outline-1 outline-offset-[3px] outline-transparent",
        )}
      >
        <Engraved className="block text-[17px] font-bold leading-none tracking-[0.08em] md:text-[19px]">{m.name}</Engraved>
        <span className="engraved mt-1 block truncate text-[11px] text-ink-soft">{m.model}</span>
        <span className="engraved mt-1.5 block font-mono text-[10.5px]">
          {m.ratedKW} kW <span className="text-ink-soft">{m.year}</span>
        </span>
      </Plate>
      </motion.div>
      {m.state !== "ok" && (
        <div className="absolute right-3 top-full mt-3">
          <InspectionTag state={m.state} machine={m.name} size="xs" />
        </div>
      )}
    </motion.button>
  );
}

function MachineDetail({ machine: m }: { machine: Machine }) {
  return (
    <div className="flex flex-col gap-6">
      <Plate as="article" inset={10} className="px-7 pb-6 pt-7" data-rule="detail">
        <div className="flex items-start justify-between gap-4">
          <div>
            <Engraved as="h2" className="text-[44px] font-bold leading-[0.9] tracking-[0.06em]">
              {m.name}
            </Engraved>
            <p className="engraved mt-2 text-[14px]">{m.model}</p>
          </div>
          <ProvenanceMark kind="simulated" onPlate className="mt-1" />
        </div>

        <div className="mt-6 flex flex-col gap-2 border-t border-ink/20 pt-4">
          <PlateField label="Installed" value={m.year} />
          <PlateField label="Rated power" value={m.ratedKW} unit="kW" />
          {m.rpm && <PlateField label="Max spindle speed" value={m.rpm.toLocaleString("en-IN")} unit="rpm" />}
          <PlateField label="Floor position" value={`${m.floor.x} m, ${m.floor.z} m`} />
        </div>

        <p className="engraved mt-5 border-t border-ink/20 pt-4 text-[14.5px] leading-snug">
          <span className="font-display text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-soft">Temperament</span>
          <br />
          {m.temperament}
        </p>
      </Plate>

      <div className="flex items-start gap-6">
        <div className="shrink-0 pt-6">
          <InspectionTag state={m.state} machine={m.name} note={m.stateNote} size="lg" />
        </div>
        <div className="min-w-0 flex-1 pt-2">
          <h3 className="font-display text-[13px] font-semibold uppercase tracking-[0.1em] text-fg-dim">Sensors</h3>
          {m.sensors.length === 0 ? (
            <p className="mt-2 text-[14px] leading-relaxed text-fg-faint">
              No retrofit sensors yet. A current clamp at the panel is the first step.
            </p>
          ) : (
            <ul className="mt-2 flex flex-col gap-3">
              {m.sensors.map((s) => {
                const Icon = sensorIcon[s.kind];
                return (
                  <li key={s.id} className="flex items-start gap-2.5">
                    <Icon size={18} weight="regular" className="mt-0.5 shrink-0 text-signal" aria-hidden />
                    <div className="min-w-0">
                      <div className="text-[14px] text-fg">{sensorWord[s.kind]}</div>
                      <div className="text-[12.5px] leading-snug text-fg-dim">{s.placement}</div>
                      <div className="mt-0.5 font-mono text-[10.5px] text-fg-faint">
                        {s.sampleRateHz >= 1000 ? `${(s.sampleRateHz / 1000).toFixed(1)} kHz` : `${s.sampleRateHz} Hz`}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {m.id === "cnc-04" ? (
            <Link href="/inspect" className="mat-aluminium engraved mt-6 inline-flex h-10 items-center gap-2 rounded-[2px] px-4 font-display text-[14px] font-semibold uppercase tracking-[0.08em]">
              Inspect <ArrowRight size={16} weight="bold" aria-hidden />
            </Link>
          ) : (
            <Link href="/onboard" className="mt-6 inline-flex h-10 items-center gap-2 rounded-[2px] border border-[var(--rule)] px-4 font-display text-[14px] font-semibold uppercase tracking-[0.08em] text-fg hover:bg-graphite-3">
              Add sensors <ArrowRight size={16} weight="bold" aria-hidden />
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
