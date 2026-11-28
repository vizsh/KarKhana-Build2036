/*
  Scripted, deterministic agent investigation. No language model is called.
  Every result string is built from engine outputs passed in; agents never invent numbers.
*/

import type { Analysis } from "./analyze";
import type { DecisionResult } from "./decision";
import { inr } from "./decision";

export type AgentStatus = "queued" | "working" | "completed" | "needs-confirmation" | "awaiting-approval";

export type AgentStep = {
  id: string;
  agent: string;
  task: string;
  input: string;
  result: string;
  status: AgentStatus;
  evidenceRef?: string; // evidence id / chart ref
  componentId?: string;
};

const pct = (x: number) => `${Math.round(x * 100)}%`;
const fmt = (v: number, d = 3) => (Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(d));

export function investigation(a: Analysis, d: DecisionResult, ctx: { approved: boolean; partLabel: string; supplierLine: string }): AgentStep[] {
  const top = a.hypotheses[0];
  const bpfo = top.evidence.find((e) => e.id === "bpfo");
  const second = a.hypotheses[1];
  const steps: AgentStep[] = [
    {
      id: "sig",
      agent: "Signal analyst",
      task: "Validate the data window and calculate features",
      input: `Spindle housing vibration, ${a.quality.fs} Hz, ${a.quality.samples} samples`,
      result: `Quality ${a.quality.verdict}. RMS ${fmt(a.sf.rms)} g, kurtosis ${fmt(a.sf.kurtosis, 2)}, crest ${fmt(a.sf.crest, 2)}.`,
      status: "completed",
      evidenceRef: "quality",
    },
    {
      id: "spec",
      agent: "Machine specialist",
      task: "Compare against the machine's own baseline at matched speed, load and feed",
      input: `Baseline ${a.baseline.version}, ${a.baseline.samples} healthy windows`,
      result: `Operating state: ${a.state}. Comparison is valid for this regime.`,
      status: "completed",
      evidenceRef: "baseline",
    },
    {
      id: "diag",
      agent: "Diagnostic",
      task: "Generate fault hypotheses with evidence",
      input: "Feature deviations, defect frequency table, component map",
      result:
        top.strength < 0.4
          ? "No hypothesis passes the evidence threshold. Machine within monitored conditions."
          : `${top.fault} (${top.confidence} evidence, strength ${pct(top.strength)}). ${bpfo ? `Envelope peak at ${fmt(bpfo.markerHz ?? 0, 1)} Hz is ${fmt(bpfo.value / Math.max(bpfo.baseline, 1e-6), 0)}x baseline.` : ""}${second && second.strength > 0.4 ? ` Also: ${second.fault.toLowerCase()}.` : ""}`,
      status: "completed",
      evidenceRef: bpfo?.id,
      componentId: top.componentId,
    },
    {
      id: "risk",
      agent: "Risk",
      task: "Assess uncertainty and alternatives",
      input: `${top.alternatives.length} alternative explanations, ${top.limitations.length} data limitations`,
      result: top.strength < 0.4 ? "Low risk." : `Evidence is consistent but not conclusive. Physical inspection needed to confirm.`,
      status: top.strength < 0.4 ? "completed" : "needs-confirmation",
    },
  ];
  if (top.strength >= 0.4) {
    steps.push(
      {
        id: "plan",
        agent: "Planner",
        task: "Prepare an inspection and repair plan",
        input: "Shift calendar, order book, planned-vs-breakdown model",
        result: `Planned repair ${inr(d.planned.total)} against breakdown scenario ${inr(d.breakdown.total)}. Difference ${inr(d.difference)} (hypothetical inputs).`,
        status: "completed",
        evidenceRef: "decision",
      },
      {
        id: "proc",
        agent: "Procurement",
        task: "Draft a parts list and compare supplier options",
        input: ctx.partLabel,
        result: `${ctx.supplierLine} Simulated catalogue; availability must be confirmed with the supplier.`,
        status: "needs-confirmation",
      },
      {
        id: "owner",
        agent: "Owner",
        task: "Review evidence and approve or reject the plan",
        input: "Work order draft",
        result: ctx.approved ? "Approved. Work order released." : "Awaiting approval.",
        status: ctx.approved ? "completed" : "awaiting-approval",
      },
    );
  }
  return steps;
}
