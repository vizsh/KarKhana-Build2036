import { plantStore } from "@/lib/server/db";
import type { Alert, Baseline, Daily, Device, Machine, Tag } from "@/lib/server/domain";
import { body, guard, isResp, json, fail, MANAGERS, OWNER } from "@/lib/server/http";
import { ensureSeed } from "@/lib/server/seed";
import { audit } from "@/lib/server/security";
import { MachineInZ } from "@/lib/server/schemas";

/*
  GET    /api/v1/machines/:id   machine, tag, baselines, devices, last 7 days, recent alerts
  PATCH  /api/v1/machines/:id   edit (owner or supervisor)
  DELETE /api/v1/machines/:id   remove the machine and revoke its devices (owner)
*/

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  await ensureSeed();
  const { id } = await params;
  const store = plantStore();
  const m = await store.get<Machine>("machine", id);
  if (!m) return fail("No such machine", 404);
  const [tag, baselines, devices, alerts] = await Promise.all([store.get<Tag>("tag", id), store.list<Baseline>("baseline"), store.list<Device>("device"), store.list<Alert>("alert")]);
  const days: Daily[] = [];
  for (let i = 6; i >= 0; i--) {
    const date = new Date(Date.now() + 5.5 * 3600_000 - i * 86_400_000).toISOString().slice(0, 10);
    const d = await store.get<Daily>("daily", `${id}:${date}`);
    if (d) days.push(d);
  }
  return json({
    machine: m,
    tag,
    baselines: baselines.filter((b) => b.machineId === id).map(({ samples: _s, ...b }) => b),
    devices: devices.filter((d) => d.machineId === id).map(({ keyHash: _h, ...d }) => d),
    days,
    alerts: alerts.filter((a) => a.machineId === id).sort((a, b) => b.createdAt - a.createdAt).slice(0, 20),
  });
}

export async function PATCH(req: Request, { params }: Ctx) {
  const s = await guard(req, MANAGERS);
  if (isResp(s)) return s;
  const { id } = await params;
  const b = await body(req, MachineInZ.partial().omit({ id: true }));
  if (isResp(b)) return b;
  const store = plantStore();
  const m = await store.get<Machine>("machine", id);
  if (!m) return fail("No such machine", 404);
  const next = { ...m, ...b };
  await store.put([{ kind: "machine", id, body: next }]);
  await audit({ actor: s.name, role: s.role, action: "machine.update", entity: "machine", entityId: id, data: b });
  return json({ machine: next });
}

export async function DELETE(req: Request, { params }: Ctx) {
  const s = await guard(req, OWNER);
  if (isResp(s)) return s;
  const { id } = await params;
  const store = plantStore();
  if (!(await store.get("machine", id))) return fail("No such machine", 404);
  const devices = (await store.list<Device>("device")).filter((d) => d.machineId === id && !d.revokedAt);
  await store.put(devices.map((d) => ({ kind: "device" as const, id: d.id, body: { ...d, revokedAt: Date.now() } })));
  await store.remove("machine", id);
  await store.remove("tag", id);
  await audit({ actor: s.name, role: s.role, action: "machine.delete", entity: "machine", entityId: id, data: { revokedDevices: devices.map((d) => d.id) } });
  return json({ ok: true });
}
