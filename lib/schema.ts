import { z } from "zod";

/* Where a value came from. Every number shown in the UI carries one. */
export const Provenance = z.enum(["observed", "calculated", "inferred", "simulated"]);
export type Provenance = z.infer<typeof Provenance>;

export const TagState = z.enum(["ok", "inspect", "attention", "stop", "scheduled"]);
export type TagState = z.infer<typeof TagState>;

export const MachineType = z.enum(["vmc", "lathe", "compressor"]);

export const ComponentKind = z.enum([
  "spindle",
  "bearing",
  "ballscrew",
  "nut",
  "motor",
  "coupling",
  "coolant",
  "enclosure",
  "airend",
]);

export const Component = z.object({
  id: z.string(),
  machineId: z.string(),
  kind: ComponentKind,
  label: z.string(),
  meshRef: z.string().optional(),
  faultModes: z.array(z.string()),
});
export type Component = z.infer<typeof Component>;

export const SensorKind = z.enum(["current", "vibration", "temperature", "position", "controller"]);

export const Sensor = z.object({
  id: z.string(),
  kind: SensorKind,
  componentId: z.string(),
  placement: z.string(),
  sampleRateHz: z.number().positive(),
  provenance: Provenance,
});
export type Sensor = z.infer<typeof Sensor>;

export const Machine = z.object({
  id: z.string(),
  name: z.string(),
  type: MachineType,
  model: z.string(),
  year: z.number().int(),
  ratedKW: z.number().positive(),
  rpm: z.number().positive().optional(),
  /** floor position in metres, origin at the shed's south-west corner */
  floor: z.object({ x: z.number(), z: z.number(), rotY: z.number().default(0) }),
  temperament: z.string(),
  state: TagState,
  stateNote: z.string(),
  components: z.array(Component),
  sensors: z.array(Sensor),
});
export type Machine = z.infer<typeof Machine>;

export const Plant = z.object({
  id: z.string(),
  name: z.string(),
  location: z.string(),
  synthetic: z.literal(true),
  shift: z.string(),
  machines: z.array(Machine),
});
export type Plant = z.infer<typeof Plant>;

/* ---- Engine contracts (implemented in Phase 1) ---- */

export const OperatingState = z.enum(["off", "idle", "start", "run", "toolchange", "transition", "fault"]);

export const FeatureSet = z.object({
  windowRef: z.string(),
  state: OperatingState,
  rms: z.number(),
  peak: z.number(),
  p2p: z.number(),
  crest: z.number(),
  kurtosis: z.number(),
  bands: z.record(z.string(), z.number()),
  defectFreqEnergy: z.record(z.string(), z.number()),
  currentRms: z.number().optional(),
  tempSlope: z.number().optional(),
  posError: z.number().optional(),
});

export const Evidence = z.object({
  id: z.string(),
  kind: z.string(),
  label: z.string(),
  value: z.number(),
  baseline: z.number().optional(),
  unit: z.string(),
  provenance: Provenance,
  chartRef: z.string().optional(),
  componentId: z.string().optional(),
});
export type Evidence = z.infer<typeof Evidence>;

export const Hypothesis = z.object({
  fault: z.string(),
  componentId: z.string(),
  confidence: z.enum(["low", "medium", "high"]),
  evidence: z.array(Evidence),
  alternatives: z.array(z.string()),
  nextCheck: z.string(),
});
export type Hypothesis = z.infer<typeof Hypothesis>;

export const Decision = z.object({
  plannedCost: z.number(),
  breakdownCost: z.number(),
  assumptions: z.record(z.string(), z.number()),
  recommendation: z.string(),
  window: z.string(),
});

export const AgentEvent = z.object({
  t: z.number(),
  agent: z.string(),
  action: z.string(),
  status: z.enum(["done", "needs-verification", "awaiting-approval"]),
  outputRef: z.string().optional(),
});
