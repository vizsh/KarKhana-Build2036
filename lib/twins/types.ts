/*
  Twin scenario framework. A scenario is a pure function from normalised time u (0..1 over
  the scenario's duration) to a TwinFrame: channel values, component temperatures, component
  health, active faults, machine state, and the story of what is happening. Pure and
  deterministic, so the timeline can be scrubbed backwards and forwards freely.
*/

export type Stage = "normal" | "degrading" | "fault" | "recovery";
export type MachineState = "ok" | "inspect" | "attention" | "stop" | "scheduled" | "idle";
export type TwinKind = "vmc" | "lathe" | "compressor" | "pv";

export type ChannelDef = {
  id: string;
  label: string;
  unit: string;
  /** decimals to show */
  dp: number;
  warn?: number;
  alarm?: number;
  /** true when low values are bad (for example flow, pressure, output) */
  lowIsBad?: boolean;
  /** "engine" when the value is computed by the DSP and diagnosis engine */
  source: "engine" | "model";
};

export type TwinFrame = {
  u: number;
  hours: number;
  stage: Stage;
  channels: Record<string, number>;
  temps: Record<string, number>;
  health: Record<string, number>;
  faults: { componentId: string; severity: number }[];
  state: MachineState;
  running: boolean;
  /** rotational speed for visuals, rpm (or a 0..1 level for non-rotating assets) */
  speed: number;
  alarm: string | null;
  /** extra visual parameters a model can read (soiling, irradiance, sun hour, leak rate) */
  vis: Record<string, number>;
};

export type StageMark = { stage: Stage; at: number; label: string };

export type Story = { what: string; why: string; todo: string };

export type ScenarioDef = {
  id: string;
  name: string;
  failureMode: string;
  componentId: string;
  /** simulated span in hours */
  durationH: number;
  stages: StageMark[];
  frame: (u: number) => TwinFrame;
  story: Record<Stage, Story>;
};

export type ComponentDef = { id: string; label: string; channels: string[] };

export type TwinDef = {
  id: string;
  name: string;
  kind: TwinKind;
  model: string;
  summary: string;
  components: ComponentDef[];
  channels: ChannelDef[];
  scenarios: ScenarioDef[];
};

/* ---------------- helpers shared by scenario modules ---------------- */

/** Stage at u for a stage list (sorted by at). */
export function stageAt(stages: StageMark[], u: number): Stage {
  let s: Stage = stages[0].stage;
  for (const m of stages) if (u >= m.at) s = m.stage;
  return s;
}

/** Smooth 0..1 between a and b. */
export const ramp = (u: number, a: number, b: number) => {
  const x = Math.max(0, Math.min(1, (u - a) / (b - a)));
  return x * x * (3 - 2 * x);
};

/** Deterministic noise in [-1, 1] for a channel at a time. */
export function noise(seed: number, u: number) {
  const k = Math.floor(u * 4000);
  const h = (n: number) => {
    let x = (n * 374761393 + seed * 668265263) | 0;
    x = (x ^ (x >>> 13)) * 1274126177;
    return (((x ^ (x >>> 16)) >>> 0) / 4294967295) * 2 - 1;
  };
  const f = u * 4000 - k;
  return h(k) * (1 - f) + h(k + 1) * f;
}

/**
 * Health curve for a typical failure: 1 in normal, falling through degrading to a floor at
 * the fault, restored after repair. Returns degradation d = 1 - health.
 */
export function degradation(u: number, degradeAt: number, faultAt: number, repairAt: number, floor = 0.85) {
  if (u < degradeAt) return 0;
  if (u < faultAt) return floor * 0.7 * Math.pow((u - degradeAt) / (faultAt - degradeAt), 1.7);
  if (u < repairAt) return floor * (0.7 + 0.3 * ramp(u, faultAt, faultAt + (repairAt - faultAt) * 0.4));
  return 0.04 * (1 - ramp(u, repairAt, 1));
}

export function stateFor(stage: Stage, d: number, repairAt: number, u: number): MachineState {
  if (stage === "recovery") return u < repairAt + 0.03 ? "scheduled" : "ok";
  if (stage === "fault") return d > 0.75 ? "stop" : "attention";
  if (stage === "degrading") return d > 0.25 ? "inspect" : "ok";
  return "ok";
}
