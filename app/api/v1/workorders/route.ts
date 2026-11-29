import { plantStore } from "@/lib/server/db";
import { json } from "@/lib/server/http";
import { ensureSeed } from "@/lib/server/seed";

/* GET /api/v1/workorders?status=approved&assignee=Name   newest first */

type WO = { id: string; status: string; createdAt: number; assignee?: string };

export async function GET(req: Request) {
  await ensureSeed();
  const q = new URL(req.url).searchParams;
  let list = (await plantStore().list<WO>("workorder")).sort((a, b) => b.createdAt - a.createdAt);
  const status = q.get("status"), assignee = q.get("assignee");
  if (status) list = list.filter((w) => status.split(",").includes(w.status));
  if (assignee) list = list.filter((w) => w.assignee === assignee);
  return json({ workOrders: list });
}
