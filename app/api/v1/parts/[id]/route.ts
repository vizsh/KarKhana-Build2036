import { z } from "zod";
import { plantStore } from "@/lib/server/db";
import type { Part, PartMove } from "@/lib/server/domain";
import { ALL, body, guard, isResp, json, fail, MANAGERS } from "@/lib/server/http";
import { audit } from "@/lib/server/security";
import { moveStock } from "@/lib/server/inventory";

/*
  GET   /api/v1/parts/:id   the part and its stock movements
  PATCH /api/v1/parts/:id   edit fields (owner or supervisor)
  POST  /api/v1/parts/:id   { qty, reason, workOrderId? }  stock movement: + received, − used (any role)
*/

type Ctx = { params: Promise<{ id: string }> };
const PatchZ = z.object({ name: z.string().min(1).max(120).optional(), reorderLevel: z.number().int().min(0).optional(), unitCost: z.number().min(0).optional(), leadDays: z.number().int().min(0).optional(), supplier: z.string().max(80).optional() });
const MoveZ = z.object({ qty: z.number().int().min(-1000).max(1000).refine((v) => v !== 0, "qty cannot be 0"), reason: z.string().min(1).max(120), workOrderId: z.string().max(64).optional() });

export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  const store = plantStore();
  const p = await store.get<Part>("part", id);
  if (!p) return fail("No such part", 404);
  return json({ part: p, moves: (await store.get<PartMove[]>("kv", `moves:${id}`)) ?? [] });
}

export async function PATCH(req: Request, { params }: Ctx) {
  const s = await guard(req, MANAGERS);
  if (isResp(s)) return s;
  const { id } = await params;
  const b = await body(req, PatchZ);
  if (isResp(b)) return b;
  const store = plantStore();
  const p = await store.get<Part>("part", id);
  if (!p) return fail("No such part", 404);
  const next = { ...p, ...b };
  await store.put([{ kind: "part", id, body: next }]);
  await audit({ actor: s.name, role: s.role, action: "part.update", entity: "part", entityId: id, data: b });
  return json({ part: next });
}

export async function POST(req: Request, { params }: Ctx) {
  const s = await guard(req, ALL);
  if (isResp(s)) return s;
  const { id } = await params;
  const b = await body(req, MoveZ);
  if (isResp(b)) return b;
  const r = await moveStock(id, b.qty, b.reason, s.name, b.workOrderId);
  if ("error" in r) return fail(r.error, r.status);
  await audit({ actor: s.name, role: s.role, action: "part.move", entity: "part", entityId: id, data: b });
  return json(r);
}
