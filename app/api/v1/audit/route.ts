import { plantStore } from "@/lib/server/db";
import { guard, isResp, json, MANAGERS } from "@/lib/server/http";

/* GET /api/v1/audit?entity=workorder&id=WO-1&limit=200   hash-chained audit log (owner or supervisor) */

export async function GET(req: Request) {
  const s = await guard(req, MANAGERS);
  if (isResp(s)) return s;
  const q = new URL(req.url).searchParams;
  const entries = await plantStore().audit({ entity: q.get("entity") ?? undefined, entityId: q.get("id") ?? undefined, limit: Math.min(2000, Number(q.get("limit") ?? 200) || 200) });
  return json({ entries: entries.reverse() });
}
