"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { DEFAULT_DECISION, type DecisionInputs } from "./engine/decision";
import { DEGRADED, NORMAL, type SimParams } from "./engine/sim";

export type InspectMode = "exterior" | "cutaway" | "exploded" | "motion" | "sensors" | "thermal";

export type WorkOrder = {
  id: string;
  machineId: string;
  hypothesisId: string;
  fault: string;
  componentId: string;
  action: string;
  parts: { partId: string; name: string; supplier: string; price: number; leadDays: number }[];
  costPlanned: number;
  downtimeH: number;
  window: string;
  status: "draft" | "approved" | "rejected" | "deferred" | "in-progress" | "completed";
  createdAt: number;
  approvedAt?: number;
  outcome?: { finding: string; result: string; at: number };
  purchaseRequested?: boolean;
  assignee?: string;
  priority?: "low" | "normal" | "high" | "urgent";
  checklist?: { text: string; done: boolean; by?: string; at?: number }[];
  startedAt?: number;
  completedAt?: number;
  timeSpentMin?: number;
  partsUsed?: { partId: string; qty: number }[];
  /** seeded demo history */
  demo?: boolean;
};

export type TimelineEvent = {
  id: string;
  at: number;
  machineId: string;
  kind: "detection" | "inspection" | "simulation" | "decision" | "approval" | "procurement" | "repair" | "note" | "onboarding";
  text: string;
  simulated: boolean;
};

export type SavedScenario = { id: string; name: string; inputs: DecisionInputs; at: number };

export type OnboardedMachine = {
  id: string;
  name: string;
  type: string;
  maker: string;
  model: string;
  serial: string;
  year: string;
  location: string;
  ratedKW: string;
  rpm: string;
  schedule: string;
  tier: string[];
  sensors: string[];
  dataSource: string;
  createdAt: number;
};

/** A write the server should know about. Set by the sync client; null when offline-only. */
export type OutboxOp = { kind: "workorder"; body: WorkOrder } | { kind: "event"; body: TimelineEvent } | { kind: "reset" };
let outbox: ((ops: OutboxOp[]) => void) | null = null;
export function setOutbox(fn: ((ops: OutboxOp[]) => void) | null) {
  outbox = fn;
}
const send = (...ops: OutboxOp[]) => outbox?.(ops);

type State = {
  sim: SimParams;
  scenario: "normal" | "degraded" | "custom";
  mode: InspectMode;
  selectedComponent: string | null;
  selectedSensor: string | null;
  selectedEvidence: string | null;
  markerHz: number | null;
  decision: DecisionInputs;
  chosenSupplier: Record<string, string>; // partId -> supplierId
  workOrders: WorkOrder[];
  timeline: TimelineEvent[];
  saved: SavedScenario[];
  onboarded: OnboardedMachine[];
  tagTorn: boolean;
  setSim: (p: Partial<SimParams>) => void;
  setScenario: (s: "normal" | "degraded") => void;
  setMode: (m: InspectMode) => void;
  select: (s: { component?: string | null; sensor?: string | null; evidence?: string | null; markerHz?: number | null }) => void;
  setDecision: (p: Partial<DecisionInputs>) => void;
  chooseSupplier: (partId: string, supplierId: string) => void;
  upsertWorkOrder: (w: WorkOrder) => void;
  setWorkOrder: (id: string, p: Partial<WorkOrder>) => void;
  log: (e: Omit<TimelineEvent, "id" | "at">) => void;
  saveScenario: (name: string) => void;
  addMachine: (m: OnboardedMachine) => void;
  setTagTorn: (v: boolean) => void;
  completeRepair: (woId: string, finding: string) => void;
  reset: () => void;
  /** apply changes that came from the server; never echoes them back */
  mergeRemote: (r: { workOrders: WorkOrder[]; events: TimelineEvent[]; reset: boolean }) => void;
};

const seedTimeline = (): TimelineEvent[] => [
  { id: "t0", at: Date.UTC(2026, 10, 3, 4, 30), machineId: "cnc-04", kind: "note", text: "Monitoring started with a panel current clamp and a spindle-housing accelerometer.", simulated: true },
  { id: "t1", at: Date.UTC(2026, 10, 21, 9, 10), machineId: "cnc-04", kind: "detection", text: "Spindle temperature on second shift trending above its baseline.", simulated: true },
  { id: "t2", at: Date.UTC(2026, 10, 27, 6, 45), machineId: "cnc-04", kind: "detection", text: "Envelope energy at the outer-race frequency rose above baseline. Inspection tag hung.", simulated: true },
];

const initial = () => ({
  sim: { ...DEGRADED },
  scenario: "degraded" as const,
  mode: "exterior" as InspectMode,
  selectedComponent: null,
  selectedSensor: null,
  selectedEvidence: null,
  markerHz: null,
  decision: { ...DEFAULT_DECISION },
  chosenSupplier: { "p-brg-pair": "s1", "p-grease": "s1" } as Record<string, string>,
  workOrders: [] as WorkOrder[],
  timeline: seedTimeline(),
  saved: [] as SavedScenario[],
  onboarded: [] as OnboardedMachine[],
  tagTorn: false,
});

let n = 0;
const uid = (p: string) => `${p}-${Date.now().toString(36)}-${(n++).toString(36)}`;

export const useKarkhana = create<State>()(
  persist(
    (set, get) => ({
      ...initial(),
      setSim: (p) => set((s) => ({ sim: { ...s.sim, ...p }, scenario: "custom" })),
      setScenario: (sc) => {
        set({ sim: sc === "normal" ? { ...NORMAL } : { ...DEGRADED }, scenario: sc });
        get().log({
          machineId: "cnc-04",
          kind: "simulation",
          text: sc === "normal" ? "Simulation set to normal condition." : "Simulation set to degraded condition: bearing wear and X-axis backlash raised.",
          simulated: true,
        });
      },
      setMode: (mode) => set({ mode }),
      select: (s) =>
        set((st) => ({
          selectedComponent: s.component !== undefined ? s.component : st.selectedComponent,
          selectedSensor: s.sensor !== undefined ? s.sensor : st.selectedSensor,
          selectedEvidence: s.evidence !== undefined ? s.evidence : st.selectedEvidence,
          markerHz: s.markerHz !== undefined ? s.markerHz : st.markerHz,
        })),
      setDecision: (p) => set((s) => ({ decision: { ...s.decision, ...p } })),
      chooseSupplier: (partId, supplierId) => set((s) => ({ chosenSupplier: { ...s.chosenSupplier, [partId]: supplierId } })),
      upsertWorkOrder: (w) => {
        set((s) => ({ workOrders: s.workOrders.some((x) => x.id === w.id) ? s.workOrders.map((x) => (x.id === w.id ? w : x)) : [w, ...s.workOrders] }));
        send({ kind: "workorder", body: w });
      },
      setWorkOrder: (id, p) => {
        set((s) => ({ workOrders: s.workOrders.map((x) => (x.id === id ? { ...x, ...p } : x)) }));
        const w = get().workOrders.find((x) => x.id === id);
        if (w) send({ kind: "workorder", body: w });
      },
      log: (e) => {
        const ev = { ...e, id: uid("ev"), at: Date.now() };
        set((s) => ({ timeline: [...s.timeline, ev] }));
        send({ kind: "event", body: ev });
      },
      saveScenario: (name) => set((s) => ({ saved: [{ id: uid("sc"), name, inputs: { ...s.decision }, at: Date.now() }, ...s.saved].slice(0, 6) })),
      addMachine: (m) => {
        set((s) => ({ onboarded: [m, ...s.onboarded] }));
        get().log({ machineId: m.id, kind: "onboarding", text: `${m.name} registered (${m.tier.join(", ")}). Data source: ${m.dataSource}.`, simulated: false });
      },
      setTagTorn: (tagTorn) => set({ tagTorn }),
      completeRepair: (woId, finding) => {
        const wo = get().workOrders.find((w) => w.id === woId);
        if (!wo) return;
        const fixesBearing = wo.componentId.includes("brg");
        set((s) => ({
          workOrders: s.workOrders.map((w) =>
            w.id === woId ? { ...w, status: "completed", outcome: { finding, result: "Machine returned to service. New baseline window to be collected.", at: Date.now() } } : w,
          ),
          sim: fixesBearing ? { ...s.sim, bearingWear: 0 } : { ...s.sim, backlashUm: NORMAL.backlashUm },
          scenario: "custom",
        }));
        const done = get().workOrders.find((w) => w.id === woId);
        if (done) send({ kind: "workorder", body: done });
        get().log({ machineId: wo.machineId, kind: "repair", text: `Repair completed: ${finding}. Simulated condition updated; baseline feedback recorded for review, model unchanged.`, simulated: true });
      },
      reset: () => {
        set({ ...initial() });
        send({ kind: "reset" });
      },
      mergeRemote: ({ workOrders, events, reset }) =>
        set((s) => {
          const base = reset ? { ...initial(), sim: s.sim, scenario: s.scenario } : s;
          const wo = new Map(base.workOrders.map((w) => [w.id, w]));
          for (const w of workOrders) wo.set(w.id, w);
          const ev = new Map(base.timeline.map((e) => [e.id, e]));
          for (const e of events) ev.set(e.id, e);
          return {
            ...base,
            workOrders: [...wo.values()].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
            timeline: [...ev.values()].sort((a, b) => a.at - b.at),
            tagTorn: reset ? false : s.tagTorn,
          };
        }),
    }),
    {
      name: "karkhana-demo-v1",
      storage: createJSONStorage(() => localStorage),
      version: 1,
      skipHydration: true,
    },
  ),
);

export { uid };
