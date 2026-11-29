"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { Tex } from "./Tex";
import { decide, DEFAULT_DECISION, inr } from "@/lib/engine/decision";
import { median, mad, robustZ } from "@/lib/engine/dsp";
import { simulateShift } from "@/lib/engine/shift";

function N({ label, value, set, min, max, step = 1, unit = "" }: { label: string; value: number; set: (v: number) => void; min: number; max: number; step?: number; unit?: string }) {
  return (
    <label className="block">
      <div className="flex items-baseline justify-between text-[12.5px] text-fg-dim">
        <span>{label}</span>
        <span className="font-mono text-fg">
          {value.toLocaleString("en-IN")}
          {unit}
        </span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => set(Number(e.target.value))} className="mt-1 w-full accent-[#c9a55a]" aria-label={label} />
    </label>
  );
}

function Lab({ id, title, lead, tex, children }: { id: string; title: string; lead: string; tex: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 rounded-[18px] border border-white/[0.08] bg-white/[0.02] p-5">
      <h3 className="font-headline text-[19px] font-semibold text-fg">{title}</h3>
      <p className="mt-1 text-[13.5px] leading-relaxed text-fg-dim">{lead}</p>
      <div className="mt-3 rounded-[10px] bg-black/30 px-3 py-2 text-fg">
        <Tex tex={tex} block />
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

const Big = ({ v, l, tone = "text-brass" }: { v: string; l: string; tone?: string }) => (
  <div className="rounded-[10px] bg-black/30 px-3 py-2">
    <div className={clsx("font-mono text-[20px] font-semibold", tone)}>{v}</div>
    <div className="text-[11.5px] text-fg-faint">{l}</div>
  </div>
);

function BpfoLab() {
  const [p, setP] = useState({ n: 18, d: 11.1, D: 92, a: 15, rpm: 6000 });
  const fr = p.rpm / 60;
  const k = (p.d / p.D) * Math.cos((p.a * Math.PI) / 180);
  const bpfo = (p.n / 2) * fr * (1 - k);
  const bpfi = (p.n / 2) * fr * (1 + k);
  const set = (key: keyof typeof p) => (v: number) => setP((s) => ({ ...s, [key]: v }));
  return (
    <Lab id="lab-bpfo" title="Which frequency names a bearing fault?" lead="The defect frequency depends only on the bearing's geometry and the shaft speed. Try the presets, then move the sliders." tex={String.raw`\text{BPFO}=\frac{n}{2}\,f_r\Big(1-\frac{d}{D}\cos\alpha\Big)=\frac{${p.n}}{2}\cdot${fr.toFixed(1)}\cdot\Big(1-\frac{${p.d}}{${p.D}}\cos ${p.a}^\circ\Big)=${bpfo.toFixed(1)}\ \text{Hz}`}>
      <div className="mb-3 flex gap-2">
        <button type="button" onClick={() => setP({ n: 18, d: 11.1, D: 92, a: 15, rpm: 6000 })} className="rounded-full border border-white/10 px-3 py-1 text-[12.5px] text-fg-dim hover:text-fg">CNC-04 spindle</button>
        <button type="button" onClick={() => setP({ n: 9, d: 7.94, D: 39.04, a: 0, rpm: 1797 })} className="rounded-full border border-white/10 px-3 py-1 text-[12.5px] text-fg-dim hover:text-fg">CWRU 6205</button>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <N label="Balls (n)" value={p.n} set={set("n")} min={6} max={30} />
        <N label="Shaft speed" value={p.rpm} set={set("rpm")} min={300} max={12000} step={10} unit=" rpm" />
        <N label="Ball diameter (d)" value={p.d} set={set("d")} min={3} max={20} step={0.01} unit=" mm" />
        <N label="Pitch diameter (D)" value={p.D} set={set("D")} min={20} max={150} step={0.01} unit=" mm" />
        <N label="Contact angle (α)" value={p.a} set={set("a")} min={0} max={40} unit="°" />
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <Big v={`${fr.toFixed(1)} Hz`} l="shaft (1×)" tone="text-fg" />
        <Big v={`${bpfo.toFixed(1)} Hz`} l="BPFO, outer race" />
        <Big v={`${bpfi.toFixed(1)} Hz`} l="BPFI, inner race" tone="text-[#5aa6b5]" />
      </div>
    </Lab>
  );
}

function ZLab() {
  const [base, setBase] = useState("0.0011, 0.0009, 0.0010, 0.0012, 0.0008, 0.0010, 0.0011, 0.0009");
  const [x, setX] = useState(0.0035);
  const ref = base.split(/[,\s]+/).map(Number).filter((v) => Number.isFinite(v));
  const m = ref.length ? median(ref) : 0;
  const md = ref.length ? mad(ref) : 0;
  const z = ref.length ? robustZ(x, ref) : 0;
  return (
    <Lab id="lab-z" title="How unusual is a reading?" lead="Eight healthy windows form the baseline. The median and MAD are used instead of mean and standard deviation, so one strange window cannot hide a fault." tex={String.raw`z=\frac{x-\operatorname{median}}{1.4826\cdot\operatorname{MAD}}=\frac{${x}-${m.toFixed(4)}}{1.4826\cdot ${md.toFixed(5)}}=${z.toFixed(1)}`}>
      <label className="block text-[12.5px] text-fg-dim">
        Baseline: envelope at BPFO in 8 healthy windows (g)
        <input value={base} onChange={(e) => setBase(e.target.value)} className="mt-1 h-9 w-full rounded-[8px] border border-white/10 bg-black/30 px-2 font-mono text-[12.5px] text-fg" />
      </label>
      <div className="mt-3">
        <N label="New reading" value={x} set={setX} min={0} max={0.01} step={0.0001} unit=" g" />
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Big v={m.toFixed(4)} l="median" tone="text-fg" />
        <Big v={md.toFixed(5)} l="MAD" tone="text-fg" />
        <Big v={z.toFixed(1)} l={z > 3 ? "supports a fault (z > 3)" : "within normal (z ≤ 3)"} tone={z > 3 ? "text-[#e0573b]" : "text-[#5fbf86]"} />
      </div>
    </Lab>
  );
}

function TagLab() {
  const [z, setZ] = useState({ env: 17.4, kurt: 3.6, rms: 1.6, temp: 0.9, T: 37 });
  const sq = (v: number) => 1 - Math.exp(-Math.max(0, v) / 6);
  const s = 0.5 * sq(z.env) + 0.25 * sq(z.kurt) + 0.15 * sq(z.rms) + 0.1 * sq(z.temp);
  const tag = s > 0.85 && z.T > 60 ? "STOP" : s > 0.72 ? "ATTENTION" : s > 0.4 ? "INSPECT" : "OK";
  const color = { OK: "#2f8a57", INSPECT: "#d99a2b", ATTENTION: "#e07a2e", STOP: "#e0573b" }[tag];
  const set = (k: keyof typeof z) => (v: number) => setZ((p) => ({ ...p, [k]: v }));
  return (
    <Lab id="lab-tag" title="From evidence to a tag" lead="Each z-score is squashed into 0..1 so no single feature can dominate, then weighted: the envelope at BPFO counts most because it is the most specific evidence for a bearing." tex={String.raw`s=0.5\,\sigma(${z.env})+0.25\,\sigma(${z.kurt})+0.15\,\sigma(${z.rms})+0.1\,\sigma(${z.temp})=${s.toFixed(2)},\quad \sigma(z)=1-e^{-z/6}`}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <N label="z envelope at BPFO" value={z.env} set={set("env")} min={0} max={60} step={0.1} />
        <N label="z kurtosis" value={z.kurt} set={set("kurt")} min={0} max={40} step={0.1} />
        <N label="z RMS" value={z.rms} set={set("rms")} min={0} max={30} step={0.1} />
        <N label="z temperature" value={z.temp} set={set("temp")} min={0} max={20} step={0.1} />
        <N label="Bearing temperature" value={z.T} set={set("T")} min={20} max={110} unit=" °C" />
      </div>
      <div className="mt-4 flex items-center gap-4">
        <div className="relative h-3 flex-1 overflow-hidden rounded-full bg-gradient-to-r from-[#2f8a57] via-[#d99a2b] to-[#e0573b]">
          <div className="absolute top-[-3px] h-[18px] w-[3px] bg-white" style={{ left: `${Math.min(100, s * 100)}%` }} />
          {[0.4, 0.72, 0.85].map((v) => (
            <div key={v} className="absolute top-0 h-full w-px bg-black/60" style={{ left: `${v * 100}%` }} />
          ))}
        </div>
        <span className="rounded-[6px] px-3 py-1.5 font-mono text-[13px] font-bold text-white" style={{ background: color }}>
          {tag} · {s.toFixed(2)}
        </span>
      </div>
    </Lab>
  );
}

function DecisionLab() {
  const [i, setI] = useState({ ...DEFAULT_DECISION });
  const r = useMemo(() => decide(i), [i]);
  const set = (k: keyof typeof i) => (v: number) => setI((p) => ({ ...p, [k]: v }));
  const max = Math.max(r.breakdown.total, r.planned.total);
  return (
    <Lab id="lab-money" title="Repair now, or wait for it to break?" lead="This is the same decide() function the Repair page and the WhatsApp alert use. Breakdowns cost more because parts are bought express, labour is called out urgently, the machine is down longer, and damage and penalties pile up." tex={String.raw`\begin{aligned}C_{plan}&=${i.partCost}+${i.labourPlanned}+${i.plannedDowntimeH}\cdot${i.plannedOverlap}\cdot${i.contributionPerH}=${r.planned.total}\\C_{break}&=${i.expressPartPremium}\cdot${i.partCost}+${i.emergencyLabourFactor}\cdot${i.labourPlanned}+${i.unplannedDowntimeH}\cdot${i.contributionPerH}+${i.secondaryDamage}+${i.deliveryPenalty}=${Math.round(r.breakdown.total)}\end{aligned}`}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <N label="Hours down if it breaks" value={i.unplannedDowntimeH} set={set("unplannedDowntimeH")} min={4} max={120} unit=" h" />
        <N label="Contribution per machine-hour" value={i.contributionPerH} set={set("contributionPerH")} min={500} max={8000} step={100} unit=" ₹" />
        <N label="Part cost" value={i.partCost} set={set("partCost")} min={2000} max={80000} step={500} unit=" ₹" />
        <N label="Secondary damage" value={i.secondaryDamage} set={set("secondaryDamage")} min={0} max={100000} step={1000} unit=" ₹" />
      </div>
      <div className="mt-4 space-y-2">
        {[
          ["Planned (Sunday)", r.planned.total, "#2f8a57"],
          ["Breakdown (Tuesday)", r.breakdown.total, "#e0573b"],
        ].map(([l, v, c]) => (
          <div key={l as string} className="flex items-center gap-3">
            <span className="w-40 text-[13px] text-fg-dim">{l}</span>
            <div className="h-6 flex-1 rounded-[4px] bg-white/[0.04]">
              <div className="h-full rounded-[4px]" style={{ width: `${((v as number) / max) * 100}%`, background: c as string }} />
            </div>
            <span className="w-28 text-right font-mono text-[14px] text-fg">{inr(v as number)}</span>
          </div>
        ))}
        <p className="pt-1 text-[13.5px] text-fg">
          Planning ahead saves <b className="text-brass">{inr(r.difference)}</b> ({(r.breakdown.total / r.planned.total).toFixed(1)}× cheaper).
        </p>
      </div>
    </Lab>
  );
}

function OeeLab() {
  const [o, setO] = useState({ planned: 960, run: 826, cycle: 4, parts: 130, good: 122 });
  const A = o.run / o.planned, P = Math.min(1, (o.cycle * o.parts) / o.run), Q = o.parts ? o.good / o.parts : 0;
  const set = (k: keyof typeof o) => (v: number) => setO((p) => ({ ...p, [k]: v }));
  return (
    <Lab id="lab-oee" title="OEE from a current clamp" lead="The clamp tells the engine when the spindle was cutting (run time) and counts cycles (parts). Availability × performance × quality gives one number for the shift." tex={String.raw`\text{OEE}=\underbrace{\frac{${o.run}}{${o.planned}}}_{A=${(A * 100).toFixed(0)}\%}\times\underbrace{\frac{${o.cycle}\times${o.parts}}{${o.run}}}_{P=${(P * 100).toFixed(0)}\%}\times\underbrace{\frac{${o.good}}{${o.parts}}}_{Q=${(Q * 100).toFixed(0)}\%}=${(A * P * Q * 100).toFixed(1)}\%`}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <N label="Planned time" value={o.planned} set={set("planned")} min={60} max={1440} step={10} unit=" min" />
        <N label="Run time (cutting)" value={Math.min(o.run, o.planned)} set={set("run")} min={10} max={o.planned} step={5} unit=" min" />
        <N label="Ideal cycle time" value={o.cycle} set={set("cycle")} min={0.5} max={20} step={0.5} unit=" min" />
        <N label="Parts made" value={o.parts} set={set("parts")} min={1} max={400} />
        <N label="Good parts" value={Math.min(o.good, o.parts)} set={set("good")} min={0} max={o.parts} />
      </div>
      <div className="mt-4 grid grid-cols-4 gap-2">
        <Big v={`${(A * 100).toFixed(0)}%`} l="availability" tone="text-fg" />
        <Big v={`${(P * 100).toFixed(0)}%`} l="performance" tone="text-fg" />
        <Big v={`${(Q * 100).toFixed(0)}%`} l="quality" tone="text-fg" />
        <Big v={`${(A * P * Q * 100).toFixed(1)}%`} l="OEE" />
      </div>
    </Lab>
  );
}

function DemandLab() {
  const [stag, setStag] = useState(0);
  const [rate, setRate] = useState(350);
  const [kwh, setKwh] = useState(1641);
  const base = useMemo(() => simulateShift("degraded", 0).peakKVA, []);
  const peak = useMemo(() => simulateShift("degraded", stag).peakKVA, [stag]);
  const saved = (base - peak) * rate;
  return (
    <Lab id="lab-energy" title="The demand charge and carbon" lead="Moving the stagger reruns the plant's day in the shift simulator and reads the highest 15-minute average demand, the number the DISCOM bills." tex={String.raw`\Delta C=(\text{kVA}_{0}-\text{kVA}_{s})\times r=(${base.toFixed(1)}-${peak.toFixed(1)})\times ${rate}=${Math.round(saved).toLocaleString("en-IN")}\ \tfrac{₹}{\text{month}}\qquad \text{CO}_2=${kwh}\times0.727=${Math.round(kwh * 0.727)}\ \text{kg}`}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <N label="Stagger between restarts" value={stag} set={setStag} min={0} max={10} unit=" min" />
        <N label="Demand rate" value={rate} set={setRate} min={100} max={800} step={10} unit=" ₹/kVA" />
        <N label="Energy saved a month" value={kwh} set={setKwh} min={0} max={10000} step={1} unit=" kWh" />
      </div>
      <div className="mt-4 grid grid-cols-4 gap-2">
        <Big v={`${base.toFixed(1)}`} l="kVA, all at once" tone="text-[#e0573b]" />
        <Big v={`${peak.toFixed(1)}`} l={`kVA, stagger ${stag} min`} tone="text-[#5fbf86]" />
        <Big v={inr(Math.max(0, saved))} l="saved per month" />
        <Big v={`${(kwh * 0.727 / 1000).toFixed(2)} t`} l="CO₂ avoided" tone="text-fg" />
      </div>
    </Lab>
  );
}

export function MathLabs() {
  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
      <BpfoLab />
      <ZLab />
      <TagLab />
      <DecisionLab />
      <OeeLab />
      <DemandLab />
    </div>
  );
}
