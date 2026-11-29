import { z } from "zod";

/* Wire contracts for the plant API. Shared by route handlers and the browser sync client. */

export const WorkOrderZ = z.object({
  id: z.string().min(1).max(64),
  machineId: z.string().min(1).max(64),
  hypothesisId: z.string().max(64),
  fault: z.string().max(240),
  componentId: z.string().max(64),
  action: z.string().max(600),
  parts: z.array(z.object({ partId: z.string(), name: z.string(), supplier: z.string(), price: z.number(), leadDays: z.number() })).max(20),
  costPlanned: z.number(),
  downtimeH: z.number(),
  window: z.string().max(120),
  status: z.enum(["draft", "approved", "rejected", "deferred", "in-progress", "completed"]),
  createdAt: z.number(),
  approvedAt: z.number().optional(),
  outcome: z.object({ finding: z.string().max(300), result: z.string().max(300), at: z.number() }).optional(),
  purchaseRequested: z.boolean().optional(),
  assignee: z.string().max(60).optional(),
  priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
  checklist: z.array(z.object({ text: z.string().max(200), done: z.boolean(), by: z.string().max(60).optional(), at: z.number().optional() })).max(30).optional(),
  startedAt: z.number().optional(),
  completedAt: z.number().optional(),
  timeSpentMin: z.number().min(0).max(100000).optional(),
  partsUsed: z.array(z.object({ partId: z.string().max(60), qty: z.number().int().min(1).max(1000) })).max(20).optional(),
});

export const EventZ = z.object({
  id: z.string().min(1).max(80),
  at: z.number(),
  machineId: z.string().max(64),
  kind: z.enum(["detection", "inspection", "simulation", "decision", "approval", "procurement", "repair", "note", "onboarding"]),
  text: z.string().max(600),
  simulated: z.boolean(),
});

export const OpZ = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("workorder"), body: WorkOrderZ }),
  z.object({ kind: z.literal("event"), body: EventZ }),
  z.object({ kind: z.literal("reset") }),
]);
export const OpsZ = z.object({ ops: z.array(OpZ).min(1).max(100) });
export type Op = z.infer<typeof OpZ>;

export const TelemetryZ = z.object({
  machineId: z.string().regex(/^[a-z0-9-]{1,40}$/),
  channel: z.string().regex(/^[a-z0-9_-]{1,32}$/),
  unit: z.string().max(12).default("g"),
  fs: z.number().positive().max(200_000),
  samples: z.array(z.number().finite()).min(64).max(65_536),
  /** optional shaft speed, for defect frequencies */
  rpm: z.number().positive().max(60_000).optional(),
  /** optional rolling-bearing geometry */
  bearing: z.object({ n: z.number().int().min(3).max(60), d: z.number().positive(), D: z.number().positive(), contactDeg: z.number().min(0).max(45) }).optional(),
  source: z.string().max(80).optional(),
});
export type TelemetryIn = z.infer<typeof TelemetryZ>;

export type TelemetrySummary = {
  machineId: string;
  channel: string;
  unit: string;
  fs: number;
  samples: number;
  durationS: number;
  receivedAt: number;
  source: string;
  quality: { verdict: string; notes: string[]; clipped: number; flatline: boolean };
  features: { rms: number; peak: number; crest: number; kurtosis: number };
  peaks: { hz: number; amp: number }[];
  defect?: { bpfoHz: number; bpfoEnv: number; bpfiHz: number; bpfiEnv: number; floor: number };
  preview: number[];
};
