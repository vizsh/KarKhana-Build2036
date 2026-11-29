import { plantStore } from "@/lib/server/db";
import type { Daily, Machine } from "@/lib/server/domain";
import { json } from "@/lib/server/http";
import { ensureSeed } from "@/lib/server/seed";

/*
  GET /api/v1/reliability?days=90
  Per machine, from the plant's own records:
    failures  = repairs completed + tag escalations to ATTENTION or STOP
    run hours = metered running time (idle + cutting) from the current clamp, when present
    MTBF      = run hours ÷ failures          (mean time between failures)
    MTTR      = mean (completed − started)    (mean time to repair)
    availability = MTBF ÷ (MTBF + MTTR)
  Machines without metered data report counts only.
*/

type WO = { machineId: string; status: string; startedAt?: number; completedAt?: number; createdAt: number };

export async function GET(req: Request) {
  await ensureSeed();
  const days = Math.min(365, Number(new URL(req.url).searchParams.get("days") ?? 90) || 90);
  const since = Date.now() - days * 86_400_000;
  const store = plantStore();
  const [machines, wos, dailies, audit] = await Promise.all([store.list<Machine>("machine"), store.list<WO>("workorder"), store.list<Daily>("daily"), store.audit({ entity: "machine", limit: 5000 })]);
  const rows = machines.map((m) => {
    const done = wos.filter((w) => w.machineId === m.id && w.status === "completed" && (w.completedAt ?? 0) >= since);
    const escalations = audit.filter((a) => a.entityId === m.id && a.action === "tag.change" && a.ts >= since && ["attention", "stop"].includes((a.data as { to?: string })?.to ?? ""));
    const failures = Math.max(done.length, escalations.length);
    const runH = dailies.filter((d) => d.machineId === m.id).reduce((s, d) => s + (d.seconds.idle + d.seconds.cutting) / 3600, 0);
    const repairs = done.filter((w) => w.startedAt && w.completedAt).map((w) => (w.completedAt! - w.startedAt!) / 3600_000);
    const mttr = repairs.length ? repairs.reduce((a, b) => a + b, 0) / repairs.length : null;
    const mtbf = failures && runH ? runH / failures : null;
    return {
      machineId: m.id, name: m.name, failures, repairs: done.length, escalations: escalations.length, runHours: +runH.toFixed(1),
      mtbfH: mtbf ? +mtbf.toFixed(1) : null, mttrH: mttr ? +mttr.toFixed(2) : null,
      availability: mtbf && mttr ? +(mtbf / (mtbf + mttr)).toFixed(4) : null,
    };
  });
  return json({ days, machines: rows });
}
