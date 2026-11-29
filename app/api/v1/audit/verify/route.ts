import { auditHash, plantStore } from "@/lib/server/db";
import { guard, isResp, json, MANAGERS } from "@/lib/server/http";

/*
  GET /api/v1/audit/verify   recomputes every hash in the audit chain. Any edited, inserted or
  deleted entry breaks the chain at that point, and the first break is reported.
*/

export async function GET(req: Request) {
  const s = await guard(req, MANAGERS);
  if (isResp(s)) return s;
  const entries = await plantStore().audit({ limit: 100_000 });
  let prev = "genesis";
  for (const e of entries) {
    const want = auditHash(prev, { ts: e.ts, actor: e.actor, role: e.role, action: e.action, entity: e.entity, entityId: e.entityId, data: e.data });
    if (e.prevHash !== prev || e.hash !== want) return json({ ok: false, checked: entries.length, brokenAt: e.seq, entry: e });
    prev = e.hash;
  }
  return json({ ok: true, checked: entries.length, head: prev });
}
