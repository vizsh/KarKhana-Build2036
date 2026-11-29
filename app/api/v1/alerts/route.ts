import { plantStore } from "@/lib/server/db";
import type { Alert } from "@/lib/server/domain";
import { json } from "@/lib/server/http";
import { ensureSeed } from "@/lib/server/seed";

/* GET /api/v1/alerts?open=1&limit=100   newest first; `open` keeps only unacknowledged alerts */

export async function GET(req: Request) {
  await ensureSeed();
  const q = new URL(req.url).searchParams;
  const limit = Math.min(500, Number(q.get("limit") ?? 100) || 100);
  let alerts = (await plantStore().list<Alert>("alert")).sort((a, b) => b.createdAt - a.createdAt);
  if (q.get("open") === "1") alerts = alerts.filter((a) => !a.ackAt);
  return json({ alerts: alerts.slice(0, limit), open: alerts.filter((a) => !a.ackAt).length });
}
