import { z } from "zod";
import { plantStore } from "@/lib/server/db";
import type { Baseline, Tag } from "@/lib/server/domain";
import type { WorkOrderZ } from "@/lib/server/contracts";
import { body, guard, isResp, json, fail } from "@/lib/server/http";
import { audit } from "@/lib/server/security";
import { moveStock } from "@/lib/server/inventory";
import { STATUS_ROLES, type Role } from "@/lib/server/session";

/*
  PATCH /api/v1/workorders/:id   one action per call:
    { action: "assign", assignee, priority? }                       owner, supervisor
    { action: "approve" | "defer" | "reject" }                      owner
    { action: "start" }                                             any role
    { action: "check", index, done }                                any role
    { action: "complete", finding, result, timeSpentMin, partsUsed? } any role
  Completing a job takes the used parts out of stock and starts a fresh baseline for the machine,
  because a repaired machine sounds different from the one before it.
*/

type WO = z.infer<typeof WorkOrderZ>;
type Ctx = { params: Promise<{ id: string }> };

const DEFAULT_CHECKLIST = [
  "Isolate and lock out the machine",
  "Measure spindle play with a dial indicator",
  "Open the front bearing housing and inspect the races and grease",
  "Replace the bearing pair if spalled; record the part numbers",
  "Run in for 20 minutes; bearing temperature below 45 °C",
  "Note the finding and attach photos",
];

const ActionZ = z.discriminatedUnion("action", [
  z.object({ action: z.literal("assign"), assignee: z.string().min(1).max(60), priority: z.enum(["low", "normal", "high", "urgent"]).optional() }),
  z.object({ action: z.literal("approve") }),
  z.object({ action: z.literal("defer") }),
  z.object({ action: z.literal("reject") }),
  z.object({ action: z.literal("start") }),
  z.object({ action: z.literal("check"), index: z.number().int().min(0).max(29), done: z.boolean() }),
  z.object({ action: z.literal("complete"), finding: z.string().min(1).max(300), result: z.string().min(1).max(300), timeSpentMin: z.number().min(0).max(100000), partsUsed: z.array(z.object({ partId: z.string(), qty: z.number().int().min(1).max(1000) })).max(20).optional() }),
]);

const NEEDS: Record<string, Role[]> = { assign: ["owner", "supervisor"], approve: STATUS_ROLES.approved, defer: STATUS_ROLES.deferred, reject: STATUS_ROLES.rejected, start: STATUS_ROLES["in-progress"], check: ["owner", "supervisor", "mistri"], complete: STATUS_ROLES.completed };

export async function PATCH(req: Request, { params }: Ctx) {
  const b = await body(req, ActionZ);
  if (isResp(b)) return b;
  const s = await guard(req, NEEDS[b.action]);
  if (isResp(s)) return s;
  const { id } = await params;
  const store = plantStore();
  const wo = await store.get<WO>("workorder", id);
  if (!wo) return fail("No such work order", 404);
  const now = Date.now();
  let next: WO = { ...wo };
  let text = "";

  switch (b.action) {
    case "assign":
      next = { ...wo, assignee: b.assignee, priority: b.priority ?? wo.priority ?? "normal", checklist: wo.checklist?.length ? wo.checklist : DEFAULT_CHECKLIST.map((t) => ({ text: t, done: false })) };
      text = `${s.name} assigned ${id} to ${b.assignee}.`;
      break;
    case "approve":
    case "defer":
    case "reject": {
      if (wo.status === "completed") return fail("This job is already completed", 409);
      const status = b.action === "approve" ? "approved" : b.action === "defer" ? "deferred" : "rejected";
      next = { ...wo, status, ...(status === "approved" ? { approvedAt: now } : {}) };
      text = `${s.name} ${status} ${id}.`;
      break;
    }
    case "start":
      if (wo.status !== "approved") return fail("Only an approved job can be started", 409);
      next = { ...wo, status: "in-progress", startedAt: now, assignee: wo.assignee ?? s.name };
      text = `${s.name} started ${id}.`;
      break;
    case "check": {
      const list = [...(wo.checklist ?? DEFAULT_CHECKLIST.map((t) => ({ text: t, done: false })))];
      if (!list[b.index]) return fail("No such checklist item", 400);
      list[b.index] = { ...list[b.index], done: b.done, by: s.name, at: now };
      next = { ...wo, checklist: list };
      break;
    }
    case "complete": {
      if (wo.status !== "in-progress" && wo.status !== "approved") return fail("Start the job before completing it", 409);
      for (const u of b.partsUsed ?? []) {
        const r = await moveStock(u.partId, -u.qty, `Used on ${id}`, s.name, id);
        if ("error" in r) return fail(`${u.partId}: ${r.error}`, r.status);
      }
      next = { ...wo, status: "completed", completedAt: now, startedAt: wo.startedAt ?? now, timeSpentMin: b.timeSpentMin, partsUsed: b.partsUsed, outcome: { finding: b.finding, result: b.result, at: now } };
      text = `${s.name} completed ${id}: ${b.finding}`;
      // a repaired machine needs a new baseline
      const bls = (await store.list<Baseline>("baseline")).filter((x) => x.machineId === wo.machineId);
      for (const x of bls) await store.remove("baseline", x.id);
      const tag = await store.get<Tag>("tag", wo.machineId);
      if (tag) await store.put([{ kind: "tag", id: wo.machineId, body: { ...tag, state: "learning", since: now, recent: [], baseline: { status: "learning", windows: 0, needed: tag.baseline.needed } } }]);
      break;
    }
  }

  const docs: { kind: "workorder" | "event"; id: string; body: unknown }[] = [{ kind: "workorder", id, body: next }];
  if (text) docs.push({ kind: "event", id: `ev-wo-${id}-${now}`, body: { id: `ev-wo-${id}-${now}`, at: now, machineId: wo.machineId, kind: b.action === "complete" ? "repair" : b.action === "approve" ? "approval" : "decision", text, simulated: false } });
  await store.put(docs);
  await audit({ actor: s.name, role: s.role, action: `workorder.${b.action}`, entity: "workorder", entityId: id, data: b });
  return json({ workOrder: next });
}
