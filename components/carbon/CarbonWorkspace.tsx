"use client";

import { useMemo, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { DownloadSimple, Info } from "@phosphor-icons/react";
import { useKarkhana } from "@/lib/store";
import { simulateShift } from "@/lib/engine/shift";
import { Slide } from "@/components/ui/controls";
import { ProvenanceMark } from "@/components/world/Marks";
import { seal, download } from "@/lib/fingerprint";

/* The bracket's routing on this line: turning, drilling and tapping, face milling. */
const ROUTE = [
  { id: "lathe-05", op: "Turning" },
  { id: "cnc-02", op: "Drill and tap" },
  { id: "cnc-04", op: "Face mill" },
];
const COL = ["#7fd6c4", "#e8c46a", "#ff8a6b", "#7fb2ff"];
const WORKING_DAYS = 26;

/**
 * Carbon ledger: scope 2 (purchased electricity) emissions per good part. Machine kWh per good
 * part come from the shift simulation; utilities are shared in proportion to machine energy;
 * rooftop solar offsets the grid share. Material emissions are out of scope and stated so.
 */
export function CarbonWorkspace() {
  const reduce = useReducedMotion();
  const wear = useKarkhana((s) => s.sim.bearingWear);
  const scenario = wear > 0.3 ? "degraded" : "normal";
  const plant = useMemo(() => simulateShift(scenario, 0), [scenario]);
  const [ef, setEf] = useState(0.72);
  const [solar, setSolar] = useState(55);
  const [busy, setBusy] = useState(false);

  const machineKWh = plant.machines.reduce((s, m) => s + m.kWh, 0);
  const overhead = Math.max(0, plant.totalKWh - machineKWh); // compressor, pumps, lights, fans
  const gridShare = Math.max(0, 1 - solar / plant.totalKWh);

  const steps = ROUTE.map((r) => {
    const m = plant.machines.find((x) => x.id === r.id)!;
    const good = Math.max(1, m.parts - m.rejects);
    const own = m.kWh / good;
    const util = (overhead * (m.kWh / machineKWh)) / good;
    return { ...r, name: m.name, good, ownKWh: own, utilKWh: util, kg: (own + util) * ef * gridShare };
  });
  const perPartKWh = steps.reduce((s, x) => s + x.ownKWh + x.utilKWh, 0);
  const perPartKg = steps.reduce((s, x) => s + x.kg, 0);
  const brackets = Math.min(...steps.map((s) => s.good));
  const monthKg = plant.totalKWh * gridShare * ef * WORKING_DAYS;
  const avoidedKg = Math.min(solar, plant.totalKWh) * ef * WORKING_DAYS;

  const exportStatement = async () => {
    setBusy(true);
    const doc = await seal({
      document: "Supplier product carbon statement (draft, scope 2 electricity)",
      supplier: "Demo Plant 01",
      product: "Bracket BR-112 (demo part)",
      period: "one representative two-shift day, scaled to 26 working days",
      method: "Machine kWh per good part from spindle-drive current; utilities allocated by machine energy share; grid electricity x emission factor; on-site solar offsets the grid share.",
      boundary: "Scope 2 purchased electricity at the supplier's plant only. Excludes material (steel bar), transport, and other scopes.",
      assumptions: { gridEmissionFactor_kgCO2_per_kWh: ef, onsiteSolar_kWh_per_day: solar, workingDaysPerMonth: WORKING_DAYS, data: "simulated demo plant" },
      results: {
        kWh_per_part: +perPartKWh.toFixed(4),
        kgCO2e_per_part: +perPartKg.toFixed(4),
        byOperation: steps.map((s) => ({ operation: s.op, machine: s.name, kWh_per_part: +(s.ownKWh + s.utilKWh).toFixed(4), kgCO2e_per_part: +s.kg.toFixed(4) })),
        plant_tCO2e_per_month: +(monthKg / 1000).toFixed(3),
      },
      issued: new Date().toISOString(),
    });
    download("karkhana-carbon-statement-BR-112.json", JSON.stringify(doc, null, 2));
    const csv = ["operation,machine,kWh_per_part,kgCO2e_per_part", ...steps.map((s) => `${s.op},${s.name},${(s.ownKWh + s.utilKWh).toFixed(4)},${s.kg.toFixed(4)}`), `total,,${perPartKWh.toFixed(4)},${perPartKg.toFixed(4)}`, `fingerprint_sha256,${doc.fingerprint.value},,`].join("\n");
    download("karkhana-carbon-statement-BR-112.csv", csv, "text/csv");
    setBusy(false);
  };

  return (
    <div className="mx-auto w-full max-w-[1500px] px-4 py-6 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-fg-faint">Carbon ledger · Bracket BR-112 · scope 2 electricity</p>
          <h1 className="mt-1 font-headline text-[34px] font-semibold leading-[1.02] tracking-[-0.03em] text-fg md:text-[44px]">
            {(perPartKg * 1000).toFixed(0)} g CO₂e per bracket.
          </h1>
          <p className="mt-2 max-w-[74ch] text-[14.5px] leading-relaxed text-fg-dim">
            Export buyers increasingly ask suppliers for the emissions embedded in each part, and the EU&apos;s carbon border mechanism (CBAM) already covers iron and steel. This ledger traces electricity to every operation the bracket passes through.
          </p>
        </div>
        <button type="button" onClick={exportStatement} disabled={busy} className="inline-flex h-11 items-center gap-2 rounded-full bg-paper px-5 text-[14px] font-semibold text-ink disabled:opacity-60">
          <DownloadSimple size={16} /> {busy ? "Sealing" : "Export the statement"}
        </button>
      </header>

      <div className="mt-8 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section className="rounded-[16px] border border-white/[0.07] bg-[#101415] p-5" aria-labelledby="route-h">
          <div className="flex items-center justify-between">
            <h2 id="route-h" className="font-headline text-[18px] font-semibold tracking-[-0.01em] text-fg">
              Through the line, operation by operation
            </h2>
            <div className="flex gap-2">
              <ProvenanceMark kind="simulated" />
              <ProvenanceMark kind="calculated" />
            </div>
          </div>
          <ol className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s.id} className="relative rounded-[14px] border border-white/[0.07] bg-white/[0.02] p-4">
                <div className="font-mono text-[10.5px] uppercase text-fg-faint">
                  {i + 1} · {s.op}
                </div>
                <div className="mt-1 font-headline text-[20px] font-semibold text-fg">{s.name}</div>
                <div className="mt-3 font-headline text-[30px] font-semibold tabular-nums tracking-[-0.02em]" style={{ color: COL[i] }}>
                  {(s.kg * 1000).toFixed(0)} g
                </div>
                <div className="font-mono text-[11px] text-fg-faint">
                  {(s.ownKWh + s.utilKWh).toFixed(3)} kWh per part · {s.good} good today
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-6">
            <div className="flex h-4 overflow-hidden rounded-full bg-white/[0.05]">
              {steps.map((s, i) => (
                <motion.div key={s.id} style={{ background: COL[i] }} initial={{ width: 0 }} animate={{ width: `${(s.kg / perPartKg) * 100}%` }} transition={{ duration: reduce ? 0 : 0.9, delay: reduce ? 0 : i * 0.1 }} title={`${s.op}: ${(s.kg * 1000).toFixed(0)} g`} />
              ))}
            </div>
            <p className="mt-2 text-[12.5px] leading-snug text-fg-dim">
              {perPartKWh.toFixed(3)} kWh per bracket, of which {((steps.reduce((a, s) => a + s.utilKWh, 0) / perPartKWh) * 100).toFixed(0)}% is the compressor, coolant pumps, lights and fans shared across machines. A healthy CNC-04 cuts the milling share: slow, stop-start cutting costs carbon too.
            </p>
          </div>
        </section>

        <aside className="flex flex-col gap-6">
          <section className="rounded-[16px] border border-white/[0.07] bg-[#101415] p-5">
            <h2 className="font-headline text-[18px] font-semibold tracking-[-0.01em] text-fg">The plant this month</h2>
            <dl className="mt-3 grid grid-cols-2 gap-4">
              <div>
                <dt className="font-mono text-[10.5px] uppercase text-fg-faint">Emitted</dt>
                <dd className="font-headline text-[28px] font-semibold tabular-nums text-fg">{(monthKg / 1000).toFixed(1)} t</dd>
              </div>
              <div>
                <dt className="font-mono text-[10.5px] uppercase text-fg-faint">Avoided by solar</dt>
                <dd className="font-headline text-[28px] font-semibold tabular-nums text-[#6fd39a]">{(avoidedKg / 1000).toFixed(1)} t</dd>
              </div>
              <div className="col-span-2 font-mono text-[11px] text-fg-faint">
                {plant.totalKWh.toFixed(0)} kWh a day · {brackets} brackets through all three operations today
              </div>
            </dl>
          </section>
          <section className="flex flex-col gap-3 rounded-[16px] border border-white/[0.07] bg-[#101415] p-5">
            <h2 className="font-headline text-[18px] font-semibold tracking-[-0.01em] text-fg">Assumptions</h2>
            <Slide label="Grid emission factor" value={ef} min={0.4} max={1} step={0.01} unit="kg CO₂/kWh" onChange={setEf} format={(v) => v.toFixed(2)} hint="Enter the current figure from the CEA CO₂ Baseline Database; this is a demo value." />
            <Slide label="Rooftop solar used on site" value={solar} min={0} max={300} step={5} unit="kWh/day" onChange={setSolar} hint="The 13.2 kWp PV-ROOF twin gives roughly 55 kWh on a clear day." />
            <p className="flex gap-2 text-[12px] leading-snug text-fg-faint">
              <Info size={14} className="mt-0.5 shrink-0" />
              Scope 2 only. The steel bar itself usually carries far more embodied carbon than the machining; a full product footprint needs the mill&apos;s emission data.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
