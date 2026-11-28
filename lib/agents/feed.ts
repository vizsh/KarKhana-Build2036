import { create } from "zustand";
import type { Analysis } from "@/lib/engine/analyze";
import type { DecisionResult } from "@/lib/engine/decision";
import { inr } from "@/lib/engine/decision";
import { twinById } from "@/lib/twins/registry";

/*
  Agent activity feed. Scripted agents (no language model) take turns reading live values:
  CNC-04 from the engine analysis of the current scenario, the other assets from their twin
  scenarios on a ten-minute plant clock. Every message quotes a number the engine or a twin
  computed and links to where that number lives.
*/

export type AgentLevel = "info" | "watch" | "act";
export type AgentMsg = { id: string; at: number; agent: string; machine: string; text: string; level: AgentLevel; href: string };

type FeedState = { open: boolean; msgs: AgentMsg[]; unseen: number; setOpen: (v: boolean) => void; push: (m: AgentMsg) => void };

export const useFeed = create<FeedState>((set) => ({
  open: false,
  msgs: [],
  unseen: 0,
  setOpen: (open) => set((s) => ({ open, unseen: open ? 0 : s.unseen })),
  push: (m) => set((s) => ({ msgs: [m, ...s.msgs].slice(0, 80), unseen: s.open ? 0 : Math.min(99, s.unseen + (m.level === "info" ? 0 : 1)) })),
}));

export const PLANT_CYCLE_S = 600;
export const plantU = (now: number) => ((now / 1000) % PLANT_CYCLE_S) / PLANT_CYCLE_S;

export function frameOf(twinId: string, now: number) {
  const t = twinById(twinId);
  const sc = t?.scenarios[0];
  return sc ? sc.frame(plantU(now)) : null;
}

let n = 0;
const id = () => `ag-${Date.now().toString(36)}-${(n++).toString(36)}`;
const fmt = (v: number, dp = 1) => (Number.isFinite(v) ? v.toFixed(dp) : "n/a");

/** The next agent report, in a fixed rotation. */
export function nextReport(turn: number, now: number, a: Analysis, d: DecisionResult): AgentMsg {
  const k = turn % 7;
  const top = a.hypotheses[0];
  if (k === 0) {
    const z = a.z.bpfoEnv;
    return { id: id(), at: now, agent: "Signal analyst", machine: "CNC-04", level: z > 3 ? "watch" : "info", href: "/signals", text: `Envelope at BPFO ${fmt(a.sf.bpfoEnv, 3)} g, ${z > 99 ? "over 99" : fmt(z)} sigma from this machine's baseline at ${a.state}. Kurtosis ${fmt(a.sf.kurtosis, 2)}.` };
  }
  if (k === 1) {
    const raised = top.strength >= 0.4;
    return { id: id(), at: now, agent: "Diagnostic agent", machine: "CNC-04", level: raised ? "act" : "info", href: "/diagnosis", text: raised ? `${top.fault}: evidence strength ${(top.strength * 100).toFixed(0)}, ${top.evidence.filter((e) => e.supports).length} supporting features. Next check: ${top.nextCheck.split(".")[0]}.` : "No fault hypothesis passes the evidence threshold." };
  }
  if (k === 2) {
    const f = frameOf("comp-06", now);
    const duty = f?.channels.duty ?? 0;
    return { id: id(), at: now, agent: "Energy agent", machine: "COMP-06", level: duty > 75 ? "act" : duty > 62 ? "watch" : "info", href: "/twins/comp-06", text: `Compressor load duty ${fmt(duty, 0)}% for ${fmt(f?.channels.kwhDay ?? 0, 0)} kWh/day; estimated leak flow ${fmt(f?.channels.leak ?? 0)} cfm at ${fmt(f?.channels.pressure ?? 0, 2)} bar.` };
  }
  if (k === 3) {
    const f = frameOf("lathe-05", now);
    const v = f?.channels.v1x ?? 0;
    return { id: id(), at: now, agent: "Machine specialist", machine: "LATHE-05", level: v > 0.3 ? "act" : v > 0.15 ? "watch" : "info", href: "/twins/lathe-05", text: `Vibration at running speed ${fmt(v, 3)} g, part runout ${fmt(f?.channels.runout ?? 0, 0)} µm. ${v > 0.15 ? "Pattern matches imbalance, not bearing impacts." : "Chuck running true."}` };
  }
  if (k === 4) {
    const f = frameOf("pv-roof", now);
    const g = f?.channels.g ?? 0;
    return { id: id(), at: now, agent: "Solar agent", machine: "PV-ROOF", level: f && f.state !== "ok" ? "watch" : "info", href: "/twins/pv-roof", text: g > 5 ? `${fmt(f?.channels.ac ?? 0, 2)} kW AC from ${fmt(g, 0)} W/m² on the array; performance ratio ${fmt(f?.channels.pr ?? NaN, 0)}%.` : "Array dark: the sun is below the horizon on the plant clock." };
  }
  if (k === 5) {
    return { id: id(), at: now, agent: "Risk agent", machine: "CNC-04", level: d.recommendation === "plan" && top.strength >= 0.4 ? "act" : "info", href: "/maintenance", text: `Breakdown would cost ${inr(d.breakdown.total)} against ${inr(d.planned.total)} planned. Waiting risks ${inr(d.difference)} and ${fmt(d.downtimeSavedH, 0)} production hours.` };
  }
  return { id: id(), at: now, agent: "Planner", machine: "Plant", level: "info", href: "/flow", text: "Bracket line paced by the face mill on CNC-04: 17.1 parts an hour. A 30-hour CNC-04 stop costs about 508 parts in a week." };
}
