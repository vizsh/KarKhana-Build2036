"use client";

import { useMemo } from "react";
import { useAnalysis, useDecision } from "@/lib/useAnalysis";
import { useKarkhana } from "@/lib/store";
import { plant } from "@/lib/plant";
import { inr } from "@/lib/engine/decision";
import { simulateShift } from "@/lib/engine/shift";
import { energyModel } from "@/lib/energy";
import { wearTrend } from "@/lib/engine/trend";
import { alarmLevel, timeToAlarm } from "@/lib/engine/prognosis";
import { plannedWindow, usePlan } from "@/lib/approval";
import { useSession } from "@/lib/session";

/** One verifiable statement from the engine, with the page that shows it. */
export type Fact = { id: string; text: string; href: string };

const n = (v: number, d = 2) => (Math.abs(v) >= 100 ? Math.round(v).toLocaleString("en-IN") : Math.abs(v) < 0.1 ? v.toFixed(4) : v.toFixed(d));

/**
 * The only knowledge the assistant gets. Every fact is computed by the same engine the screens use,
 * so an answer can be traced to a number the user can open and check.
 */
export function usePlantFacts(): Fact[] {
  const { analysis } = useAnalysis();
  const decision = useDecision();
  const sim = useKarkhana((s) => s.sim);
  const scenario = useKarkhana((s) => s.scenario);
  const workOrders = useKarkhana((s) => s.workOrders);
  const inputs = useKarkhana((s) => s.decision);

  return useMemo(() => {
    const f: Fact[] = [];
    const add = (text: string, href: string) => f.push({ id: `F${f.length + 1}`, text, href });
    const top = analysis.hypotheses[0];
    add(`CNC-04 (VMC 850-class machining centre) currently carries the tag ${analysis.tag.toUpperCase()}. Tag rule: strength below 0.40 is OK, 0.40 to 0.72 INSPECT, above 0.72 ATTENTION, above 0.85 with bearing temperature over 60 °C STOP.`, "/floor");
    add(`Top hypothesis for CNC-04: ${top.fault}, strength ${top.strength.toFixed(2)} (${top.confidence} confidence), component ${top.componentId}.`, "/diagnosis");
    for (const e of top.evidence.slice(0, 4)) add(`Evidence for that hypothesis: ${e.label} is ${n(e.value)} ${e.unit} against a usual ${n(e.baseline)} ${e.unit}, robust z-score ${e.z.toFixed(1)}${e.supports ? " (supports the fault)" : " (does not support it)"}.`, "/diagnosis");
    if (analysis.hypotheses[1]) add(`Second hypothesis: ${analysis.hypotheses[1].fault}, strength ${analysis.hypotheses[1].strength.toFixed(2)}.`, "/diagnosis");
    add(`Alternatives the technician should rule out: ${top.alternatives.join("; ")}. Known limits: ${top.limitations.join("; ")}.`, "/diagnosis");
    add(`Recommended next check: ${top.nextCheck}`, "/diagnosis");
    add(`Repair decision: planned repair costs ${inr(decision.planned.total)} (parts ${inr(decision.planned.parts)}, labour ${inr(decision.planned.labour)}). A breakdown would cost about ${inr(decision.breakdown.total)} (downtime ${inr(decision.breakdown.downtime)} for ${inputs.unplannedDowntimeH} h at ${inr(inputs.contributionPerH)}/h, express parts, emergency labour, damage ${inr(decision.breakdown.damage)}, penalty ${inr(decision.breakdown.penalty)}). Planning saves ${inr(decision.difference)}.`, "/maintenance");
    const sens = decision.sensitivity.map((s) => `${s.label}: ${inr(s.low)} to ${inr(s.high)}`).join("; ");
    add(`Sensitivity of the saving: ${sens}.`, "/maintenance");
    const prog = timeToAlarm(wearTrend(sim), alarmLevel(sim));
    add(prog.kind === "trend" ? (prog.alreadyAbove ? "The wear trend is already above the end-of-wear alarm level." : `Experimental time-to-alarm estimate: about ${Math.round(prog.lo)} to ${Math.round(prog.hi)} days (fit R² ${prog.r2.toFixed(2)}).`) : "No rising wear trend: no time-to-alarm estimate.", "/diagnosis");
    const slot = plannedWindow(5);
    add(`Next planned window for a repair: ${slot.label}, ${slot.daysAway} days away.`, "/maintenance");
    const wo = workOrders.find((w) => w.machineId === "cnc-04");
    add(wo ? `Latest CNC-04 work order ${wo.id} is ${wo.status}${wo.window ? `, window ${wo.window}` : ""}.` : "No work order has been raised for CNC-04 yet.", "/maintenance");
    const shift = simulateShift(scenario === "degraded" ? "degraded" : "normal", 0);
    const plantOee = shift.machines.reduce((s, m) => s + m.oee.oee, 0) / shift.machines.length;
    add(`Today's OEE from the current clamps: plant ${Math.round(plantOee * 100)}%; ${shift.machines.map((m) => `${m.name} ${Math.round(m.oee.oee * 100)}%`).join(", ")}.`, "/oee");
    const c4 = shift.machines.find((m) => m.id === "cnc-04");
    if (c4) add(`CNC-04 OEE breakdown: availability ${Math.round(c4.oee.availability * 100)}%, performance ${Math.round(c4.oee.performance * 100)}%, quality ${Math.round(c4.oee.quality * 100)}%. Biggest losses: ${c4.losses.slice(0, 3).map((l) => `${l.label} ${Math.round(l.min)} min`).join(", ")}.`, "/oee");
    const stag = simulateShift(scenario === "degraded" ? "degraded" : "normal", 6);
    add(`Billed peak demand: ${shift.peakKVA.toFixed(1)} kVA when all machines restart together after lunch, ${stag.peakKVA.toFixed(1)} kVA if restarts are staggered by 6 minutes.`, "/energy");
    const e = energyModel({ tariff: 8, solarKWhDay: 0, days: 300 });
    add(`Energy opportunities at ₹8/kWh: ${e.opportunities.filter((o) => o.rupeesYear > 0).map((o) => `${o.id} ${o.kWhDay.toFixed(1)} kWh/day, ${inr(o.rupeesYear)}/year`).join("; ")}.`, "/energy");
    add(`Machines on the floor: ${plant.machines.map((m) => `${m.name} (${m.id === "cnc-04" ? analysis.tag : m.state})`).join(", ")}.`, "/floor");
    add("Data note: this is Demo Plant 01, a simulated plant. Values come from the engine's simulation, not from a live factory.", "/");
    return f;
  }, [analysis, decision, sim, scenario, workOrders, inputs]);
}

/* ---------------- the full plant context the assistant's brain reads ---------------- */

export type PlantContext = ReturnType<typeof usePlantContext>;

export function usePlantContext() {
  const facts = usePlantFacts();
  const { analysis } = useAnalysis();
  const result = useDecision();
  const inputs = useKarkhana((s) => s.decision);
  const sim = useKarkhana((s) => s.sim);
  const scenario = useKarkhana((s) => s.scenario);
  const role = useSession((s) => s.session?.role ?? null);
  const { draft } = usePlan(true);
  return useMemo(() => {
    const top = analysis.hypotheses[0];
    const sc = scenario === "degraded" ? "degraded" : "normal";
    const day = simulateShift(sc, 0);
    const stag = simulateShift(sc, 6);
    const machines = plant.machines.map((m) => {
      const run = day.machines.find((x) => x.id === m.id);
      return { id: m.id, name: m.name, tag: (m.id === "cnc-04" ? analysis.tag : m.id === "lathe-05" ? "idle" : m.state) as string, oee: run?.oee.oee, good: run ? run.parts - run.rejects : undefined };
    });
    const e = energyModel({ tariff: 8, solarKWhDay: 0, days: 300 });
    return {
      facts,
      factIds: (keys: string[]) => facts.filter((f) => keys.some((k) => f.text.includes(k))).map((f) => f.id),
      a: analysis,
      top,
      inputs,
      result,
      machines,
      shift: day.machines,
      plantOee: day.machines.reduce((s, m) => s + m.oee.oee, 0) / day.machines.length,
      peaks: { all: day.peakKVA, stag: stag.peakKVA },
      energy: e.opportunities.filter((o) => o.rupeesYear > 0),
      prog: timeToAlarm(wearTrend(sim), alarmLevel(sim)),
      window: plannedWindow(Math.max(0, ...draft.parts.map((p) => p.leadDays))),
      plan: { window: draft.window, parts: draft.parts },
      role,
    };
  }, [facts, analysis, result, inputs, sim, scenario, role, draft]);
}
