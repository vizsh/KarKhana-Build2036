import { VMC_TWIN } from "./vmc";
import { LATHE_TWIN, COMP_TWIN, PV_TWIN } from "./others";
import type { TwinDef, TwinFrame } from "./types";

export const TWINS: TwinDef[] = [VMC_TWIN, LATHE_TWIN, COMP_TWIN, PV_TWIN];

export const twinById = (id: string) => TWINS.find((t) => t.id === id);

/** Sample a scenario over its whole span for charts (cached per scenario). */
const cache = new Map<string, TwinFrame[]>();
export function sampleScenario(twinId: string, scenarioId: string, n = 360): TwinFrame[] {
  const key = `${twinId}:${scenarioId}:${n}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const sc = twinById(twinId)?.scenarios.find((s) => s.id === scenarioId);
  if (!sc) return [];
  const out = Array.from({ length: n }, (_, i) => sc.frame(i / (n - 1)));
  cache.set(key, out);
  return out;
}
