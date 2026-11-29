import { z } from "zod";
import { randomBytes } from "node:crypto";
import { plantStore } from "@/lib/server/db";
import type { Device, Machine } from "@/lib/server/domain";
import { body, guard, isResp, json, fail, MANAGERS } from "@/lib/server/http";
import { audit, newDeviceKey } from "@/lib/server/security";

/*
  GET  /api/v1/devices   devices with health (owner or supervisor). Keys are never returned.
  POST /api/v1/devices   { machineId, name, intervalS? } → creates a device and returns its key ONCE.
*/

const NewZ = z.object({ machineId: z.string().min(1).max(40), name: z.string().min(1).max(40), intervalS: z.number().int().min(2).max(3600).optional() });

export async function GET(req: Request) {
  const s = await guard(req, MANAGERS);
  if (isResp(s)) return s;
  const devices = await plantStore().list<Device>("device");
  const now = Date.now();
  return json({
    devices: devices.map(({ keyHash: _h, ...d }) => ({ ...d, online: !d.revokedAt && !!d.lastSeenAt && now - d.lastSeenAt < Math.max(120_000, (d.intervalS ?? 10) * 3000) })),
  });
}

export async function POST(req: Request) {
  const s = await guard(req, MANAGERS);
  if (isResp(s)) return s;
  const b = await body(req, NewZ);
  if (isResp(b)) return b;
  const store = plantStore();
  if (!(await store.get<Machine>("machine", b.machineId))) return fail("No such machine", 404);
  const k = newDeviceKey();
  const d: Device = { id: `dev-${randomBytes(4).toString("hex")}`, plantId: s.plantId, machineId: b.machineId, name: b.name, keyPrefix: k.prefix, keyHash: k.hash, createdAt: Date.now(), intervalS: b.intervalS ?? 10, packets: 0 };
  await store.put([{ kind: "device", id: d.id, body: d }]);
  await audit({ actor: s.name, role: s.role, action: "device.create", entity: "device", entityId: d.id, data: { machineId: d.machineId, keyPrefix: d.keyPrefix } });
  const { keyHash: _h, ...pub } = d;
  return json({ device: pub, key: k.key, note: "Copy this key now. It is shown only once; only its hash is stored." }, 201);
}
