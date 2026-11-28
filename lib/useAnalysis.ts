"use client";

import { useDeferredValue, useMemo } from "react";
import { analyze, type Analysis } from "./engine/analyze";
import { decide } from "./engine/decision";
import { simulateAxis, simulateSpindle, type AxisTrace, type SimParams, type VibTrace } from "./engine/sim";
import { useKarkhana } from "./store";

type Run = { params: SimParams; vib: VibTrace; axis: AxisTrace; analysis: Analysis };

/* Module-level cache so every component sharing a scenario reuses one computation. */
const cache = new Map<string, Run>();
function run(p: SimParams): Run {
  const key = JSON.stringify(p);
  const hit = cache.get(key);
  if (hit) return hit;
  const vib = simulateSpindle(p);
  const axis = simulateAxis(p);
  const r = { params: p, vib, axis, analysis: analyze(p, vib, axis) };
  cache.set(key, r);
  if (cache.size > 6) cache.delete(cache.keys().next().value as string);
  return r;
}

/** Simulation + analysis for CNC-04 from the current scenario. Deferred so sliders stay responsive. */
export function useAnalysis() {
  const sim = useKarkhana((s) => s.sim);
  const deferred = useDeferredValue(sim);
  const r = useMemo(() => run(deferred), [deferred]);
  return { ...r, stale: deferred !== sim };
}

export function useDecision() {
  const inputs = useKarkhana((s) => s.decision);
  return useMemo(() => decide(inputs), [inputs]);
}

export type EffectiveTag = "ok" | "inspect" | "attention" | "stop" | "scheduled";

/** Effective tag for a machine, combining analysis with work-order state. */
export function useMachineTag(machineId: string, fallback: EffectiveTag): { tag: EffectiveTag; note: string } {
  const wos = useKarkhana((s) => s.workOrders);
  const wo = wos.find((w) => w.machineId === machineId && w.status !== "rejected" && w.status !== "draft");
  if (wo?.status === "completed") return { tag: "ok", note: "Repaired. Collecting a new baseline." };
  if (wo && (wo.status === "approved" || wo.status === "in-progress")) return { tag: "scheduled", note: `Repair scheduled: ${wo.window}` };
  return { tag: fallback, note: "" };
}
