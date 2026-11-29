import { plantStore } from "@/lib/server/db";
import type { Baseline, Tag } from "@/lib/server/domain";
import { guard, isResp, json, MANAGERS } from "@/lib/server/http";
import { audit } from "@/lib/server/security";

/*
  POST /api/v1/machines/:id/baseline   start a new learning period (after a repair, a new tool,
                                       a sensor move). Owner or supervisor.
*/

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Ctx) {
  const s = await guard(req, MANAGERS);
  if (isResp(s)) return s;
  const { id } = await params;
  const store = plantStore();
  const old = (await store.list<Baseline>("baseline")).filter((b) => b.machineId === id);
  for (const b of old) await store.remove("baseline", b.id);
  const tag = await store.get<Tag>("tag", id);
  if (tag) await store.put([{ kind: "tag", id, body: { ...tag, state: "learning", since: Date.now(), recent: [], baseline: { status: "learning", windows: 0, needed: tag.baseline.needed } } }]);
  await audit({ actor: s.name, role: s.role, action: "baseline.reset", entity: "machine", entityId: id, data: { removed: old.length } });
  return json({ ok: true, removed: old.length });
}
