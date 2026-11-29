"use client";

import { useKarkhana, type WorkOrder } from "./store";
import { useAnalysis, useDecision } from "./useAnalysis";
import { PARTS, QUOTES, inr } from "./engine/decision";
import { useSession } from "./session";

/** The demo's "today": day 30 of the simulated history (28 Nov 2026). */
export const DEMO_TODAY = Date.UTC(2026, 10, 28);
const DAY = 86_400_000;

/** Next Sunday shutdown after the part arrives. */
export function plannedWindow(leadDays: number) {
  const day = leadDays <= 5 ? 6 : leadDays <= 12 ? 13 : 20;
  const at = Date.UTC(2026, 11, day);
  return { label: `Sunday shutdown, ${day} Dec (part lead ${leadDays} days)`, short: `${day} Dec`, daysAway: Math.round((at - DEMO_TODAY) / DAY) };
}

/** wall clock, read only inside event handlers */
const clock = () => Date.now();

/**
 * The CNC-04 repair plan and the owner's three answers to it. Shared by the maintenance
 * workspace and the owner's phone view, so both commit exactly the same work order.
 */
export function usePlan(purchase = true) {
  const { analysis } = useAnalysis();
  const result = useDecision();
  const inputs = useKarkhana((s) => s.decision);
  const chosen = useKarkhana((s) => s.chosenSupplier);
  const workOrders = useKarkhana((s) => s.workOrders);
  const upsert = useKarkhana((s) => s.upsertWorkOrder);
  const log = useKarkhana((s) => s.log);

  const top = analysis.hypotheses[0];
  const active = workOrders.find((w) => w.machineId === "cnc-04" && w.status !== "rejected" && w.status !== "completed" && w.status !== "deferred");
  const last = workOrders.find((w) => w.machineId === "cnc-04");
  const actionable = top.strength >= 0.4;
  // only a signed-in owner may approve, defer or reject (also enforced by /api/sync)
  const canApprove = useSession((s) => s.session?.role === "owner");

  const parts = PARTS.filter((p) => p.fits.includes(top.componentId));
  const selectedParts = parts.map((p) => {
    const q = QUOTES[p.id]?.find((x) => x.supplierId === chosen[p.id]) ?? QUOTES[p.id]?.[0];
    return { partId: p.id, name: p.name, supplier: q ? `${q.supplier}, ${q.area}` : "No quote", price: q?.price ?? 0, leadDays: q?.leadDays ?? 0 };
  });
  const partsTotal = selectedParts.reduce((s, p) => s + p.price, 0);
  const lead = Math.max(0, ...selectedParts.map((p) => p.leadDays));
  const slot = plannedWindow(lead);
  const window = slot.label;

  const draft: WorkOrder = {
    id: active?.id ?? `WO-2026-${String(workOrders.length + 101)}`,
    machineId: "cnc-04",
    hypothesisId: top.id,
    fault: top.fault,
    componentId: top.componentId,
    action: top.nextCheck,
    parts: selectedParts,
    costPlanned: result.planned.total,
    downtimeH: inputs.plannedDowntimeH,
    window,
    status: active?.status ?? "draft",
    createdAt: active?.createdAt ?? 0,
    purchaseRequested: purchase,
  };

  const approve = (via: "desk" | "phone" = "desk") => {
    if (!actionable || !canApprove) return;
    const now = clock();
    const wo: WorkOrder = { ...draft, createdAt: draft.createdAt || now, status: "approved", approvedAt: now, purchaseRequested: purchase };
    upsert(wo); // state changes first
    log({
      machineId: "cnc-04",
      kind: "approval",
      text: `Owner approved ${wo.id}${via === "phone" ? " from the phone view" : ""}: ${wo.fault}. Planned cost ${inr(wo.costPlanned)}, window ${wo.window}.`,
      simulated: true,
    });
    if (purchase) log({ machineId: "cnc-04", kind: "procurement", text: `Purchase request drafted for ${wo.parts.map((p) => p.name).join(", ")}. Simulated: no order has been placed.`, simulated: true });
    useKarkhana.getState().setTagTorn(true);
  };
  const reject = () => {
    if (!canApprove) return;
    upsert({ ...draft, status: "rejected" });
    log({ machineId: "cnc-04", kind: "decision", text: `Owner rejected the plan for ${top.fault.toLowerCase()}. Monitoring continues.`, simulated: true });
  };
  const defer = () => {
    if (!canApprove) return;
    upsert({ ...draft, status: "deferred" });
    log({ machineId: "cnc-04", kind: "decision", text: "Owner deferred the decision by one week. Tag remains on the machine.", simulated: true });
  };

  const torn = !!active && (active.status === "approved" || active.status === "in-progress");

  return { analysis, result, top, active, last, actionable, canApprove, draft, partsTotal, approve, reject, defer, torn, slot };
}
