import { plantStore } from "@/lib/server/db";
import type { Device, Machine } from "@/lib/server/domain";
import { guard, isResp, json, MANAGERS } from "@/lib/server/http";
import { metrics } from "@/lib/server/log";

/* GET /api/v1/metrics   ingest and pipeline counters, latency percentiles, fleet size (owner or supervisor) */

export async function GET(req: Request) {
  const s = await guard(req, MANAGERS);
  if (isResp(s)) return s;
  const store = plantStore();
  const [devices, machines, readings, head] = await Promise.all([store.list<Device>("device"), store.list<Machine>("machine"), store.countReadings(), store.head()]);
  const now = Date.now();
  return json({
    ...metrics(),
    store: { mode: store.mode, version: head, readings },
    fleet: { machines: machines.length, devices: devices.filter((d) => !d.revokedAt).length, online: devices.filter((d) => !d.revokedAt && d.lastSeenAt && now - d.lastSeenAt < 120_000).length },
  });
}
