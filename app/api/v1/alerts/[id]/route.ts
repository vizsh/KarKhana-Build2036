import { plantStore } from "@/lib/server/db";
import type { Alert } from "@/lib/server/domain";
import { ALL, guard, isResp, json, fail } from "@/lib/server/http";
import { audit } from "@/lib/server/security";

/* POST /api/v1/alerts/:id   acknowledge an alert (any signed-in role) */

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Ctx) {
  const s = await guard(req, ALL);
  if (isResp(s)) return s;
  const { id } = await params;
  const store = plantStore();
  const a = await store.get<Alert>("alert", id);
  if (!a) return fail("No such alert", 404);
  if (a.ackAt) return json({ alert: a });
  const next = { ...a, ackAt: Date.now(), ackBy: `${s.name} (${s.role})` };
  await store.put([{ kind: "alert", id, body: next }]);
  await audit({ actor: s.name, role: s.role, action: "alert.ack", entity: "alert", entityId: id, data: { machineId: a.machineId } });
  return json({ alert: next });
}
