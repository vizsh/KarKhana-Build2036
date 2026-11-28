"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useKarkhana } from "@/lib/store";
import { simulateShift, STEPS, STEP_S, START_H, END_H, BREAKS, fmtHour } from "@/lib/engine/shift";
import { inr } from "@/lib/engine/decision";
import { Slide } from "@/components/ui/controls";
import { ProvenanceMark } from "@/components/world/Marks";

/**
 * Demand-charge guard. Indian industrial bills charge for the highest 15-minute average
 * kVA in the month, and many add a penalty above the contract demand. The plant's peaks come
 * from restarts after breaks: every machine warms up while the compressor refills the
 * receiver. Staggering restarts flattens that peak.
 */
export function DemandGuard() {
  const wear = useKarkhana((s) => s.sim.bearingWear);
  const scenario = wear > 0.3 ? "degraded" : "normal";
  const [stagger, setStagger] = useState(5);
  const [contract, setContract] = useState(85);
  const [rate, setRate] = useState(350);
  const [penalty, setPenalty] = useState(1.5);
  const base = useMemo(() => simulateShift(scenario, 0), [scenario]);
  const plan = useMemo(() => simulateShift(scenario, stagger), [scenario, stagger]);

  const bill = (peak: number) => peak * rate + Math.max(0, peak - contract) * rate * (penalty - 1);
  const saving = (bill(base.peakKVA) - bill(plan.peakKVA)) * 12;
  const over = plan.peakKVA > contract;

  return (
    <section className="rounded-[16px] border border-white/[0.07] bg-[#101415] p-5" aria-labelledby="dg-h">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="dg-h" className="font-headline text-[22px] font-semibold tracking-[-0.02em] text-fg">
            Demand guard
          </h2>
          <p className="mt-1 max-w-[70ch] text-[13.5px] leading-relaxed text-fg-dim">
            The bill charges for the highest 15-minute average demand of the month. This plant peaks when everything restarts together after a break. Staggering restarts by a few minutes flattens it.
          </p>
        </div>
        <div className="flex gap-2">
          <ProvenanceMark kind="simulated" />
          <ProvenanceMark kind="calculated" />
        </div>
      </div>

      <DemandChart base={base.demandKVA} plan={plan.demandKVA} inst={plan.instKVA} contract={contract} peakBase={base.peakKVA} peakPlan={plan.peakKVA} />

      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1fr]">
        <div className="flex flex-col gap-3">
          <Slide label="Stagger between machine restarts" value={stagger} min={0} max={10} step={1} unit="min" onChange={setStagger} />
          <Slide label="Contract demand" value={contract} min={50} max={120} step={1} unit="kVA" onChange={setContract} />
          <Slide label="Demand charge" value={rate} min={100} max={600} step={10} unit="₹/kVA/month" onChange={setRate} hint="From your tariff order; this is a demo value." />
          <Slide label="Charge multiplier above contract" value={penalty} min={1} max={2} step={0.1} unit="x" onChange={setPenalty} format={(v) => v.toFixed(1)} />
        </div>
        <dl className="grid grid-cols-2 content-start gap-4">
          <div>
            <dt className="font-mono text-[10.5px] uppercase text-fg-faint">Peak, all at once</dt>
            <dd className="font-headline text-[30px] font-semibold tabular-nums text-fg">{base.peakKVA.toFixed(1)} kVA</dd>
            <dd className="font-mono text-[11px] text-fg-faint">at {fmtHour(base.peakAt)}</dd>
          </div>
          <div>
            <dt className="font-mono text-[10.5px] uppercase text-fg-faint">Peak, staggered {stagger} min</dt>
            <dd className={`font-headline text-[30px] font-semibold tabular-nums ${over ? "text-[#ff8a6b]" : "text-[#6fd39a]"}`}>{plan.peakKVA.toFixed(1)} kVA</dd>
            <dd className="font-mono text-[11px] text-fg-faint">at {fmtHour(plan.peakAt)}</dd>
          </div>
          <div className="col-span-2 rounded-[12px] border border-white/[0.07] bg-white/[0.03] p-3">
            <dt className="font-mono text-[10.5px] uppercase text-fg-faint">A year of demand charges saved</dt>
            <dd className="mt-1 font-headline text-[34px] font-semibold tabular-nums tracking-[-0.02em] text-fg">{inr(Math.max(0, saving))}</dd>
            <dd className="mt-1 text-[12.5px] leading-snug text-fg-dim">
              {over ? `Still ${(plan.peakKVA - contract).toFixed(1)} kVA over the contract demand: add a few minutes of stagger or hold the compressor refill.` : "The peak now stays under the contract demand."} No energy is saved; the same kWh are drawn later.
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}

function DemandChart({ base, plan, inst, contract, peakBase, peakPlan }: { base: Float32Array; plan: Float32Array; inst: Float32Array; contract: number; peakBase: number; peakPlan: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = cv.clientWidth;
    const h = cv.clientHeight;
    cv.width = w * dpr;
    cv.height = h * dpr;
    const g = cv.getContext("2d")!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const top = Math.max(peakBase, contract) * 1.18;
    const X = (k: number) => 40 + (k / STEPS) * (w - 50);
    const Y = (v: number) => h - 18 - (v / top) * (h - 30);
    for (const [b, mm] of BREAKS) {
      const k0 = ((b - START_H) * 3600) / STEP_S;
      g.fillStyle = "rgba(255,255,255,0.035)";
      g.fillRect(X(k0), 6, X(k0 + (mm * 60) / STEP_S) - X(k0), h - 24);
    }
    // instantaneous load, faint
    g.strokeStyle = "rgba(127,214,196,0.22)";
    g.lineWidth = 1;
    g.beginPath();
    for (let k = 0; k < STEPS; k += 3) (k ? g.lineTo : g.moveTo).call(g, X(k), Y(inst[k]));
    g.stroke();
    // 15-minute demand: all-at-once (ghost) and staggered
    const line = (arr: Float32Array, col: string, width: number, dash: number[]) => {
      g.strokeStyle = col;
      g.lineWidth = width;
      g.setLineDash(dash);
      g.beginPath();
      for (let k = 180; k < STEPS; k += 2) (k > 180 ? g.lineTo : g.moveTo).call(g, X(k), Y(arr[k]));
      g.stroke();
      g.setLineDash([]);
    };
    line(base, "rgba(255,138,107,0.7)", 1.4, [4, 4]);
    line(plan, "#e8f6f1", 2, []);
    // contract demand
    g.strokeStyle = "#ff5a47";
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(40, Y(contract));
    g.lineTo(w - 10, Y(contract));
    g.stroke();
    g.fillStyle = "#ff8a6b";
    g.font = "10.5px var(--font-geist-mono), monospace";
    g.fillText(`contract ${contract} kVA`, w - 120, Y(contract) - 5);
    g.fillStyle = "#7c7c75";
    for (let hh = START_H; hh <= END_H; hh += 2) g.fillText(`${String(hh).padStart(2, "0")}:00`, Math.min(X(((hh - START_H) * 3600) / STEP_S), w - 34), h - 3);
    for (const v of [0, Math.round(top / 2), Math.round(top)]) g.fillText(String(v), 4, Y(v) + 3);
    g.fillStyle = "#e5e1d4";
    g.fillText(`peak ${peakPlan.toFixed(1)} kVA`, 46, 16);
  }, [base, plan, inst, contract, peakBase, peakPlan]);
  return (
    <div className="mt-4">
      <canvas ref={ref} className="block h-[240px] w-full" role="img" aria-label="15-minute average demand across the day against the contract demand" />
      <div className="mt-1 flex flex-wrap gap-4 font-mono text-[10.5px] text-fg-faint">
        <span><span className="mr-1.5 inline-block h-[2px] w-4 bg-[#e8f6f1] align-middle" />15-min demand, staggered</span>
        <span><span className="mr-1.5 inline-block h-[2px] w-4 border-t border-dashed border-[#ff8a6b] align-middle" />all at once</span>
        <span><span className="mr-1.5 inline-block h-[2px] w-4 bg-[rgba(127,214,196,0.5)] align-middle" />instantaneous kVA</span>
      </div>
    </div>
  );
}
