import { z } from "zod";
import { plantStore } from "@/lib/server/db";
import type { Device } from "@/lib/server/domain";
import { body, guard, isResp, json, fail, MANAGERS } from "@/lib/server/http";
import { audit, newDeviceKey } from "@/lib/server/security";

/*
  PATCH  /api/v1/devices/:id   { name?, intervalS?, rotateKey? }  (rotateKey returns the new key once)
  DELETE /api/v1/devices/:id   revoke: the key stops working immediately
*/

type Ctx = { params: Promise<{ id: string }> };
const PatchZ = z.object({ name: z.string().min(1).max(40).optional(), intervalS: z.number().int().min(2).max(3600).optional(), rotateKey: z.boolean().optional() });

export async function PATCH(req: Request, { params }: Ctx) {
  const s = await guard(req, MANAGERS);
  if (isResp(s)) return s;
  const { id } = await params;
  const b = await body(req, PatchZ);
  if (isResp(b)) return b;
  const store = plantStore();
  const d = await store.get<Device>("device", id);
  if (!d || d.revokedAt) return fail("No such active device", 404);
  let key: string | undefined;
  const next: Device = { ...d, name: b.name ?? d.name, intervalS: b.intervalS ?? d.intervalS };
  if (b.rotateKey) {
    const k = newDeviceKey();
    next.keyPrefix = k.prefix;
    next.keyHash = k.hash;
    key = k.key;
  }
  await store.put([{ kind: "device", id, body: next }]);
  await audit({ actor: s.name, role: s.role, action: b.rotateKey ? "device.rotate" : "device.update", entity: "device", entityId: id, data: { name: b.name, intervalS: b.intervalS } });
  const { keyHash: _h, ...pub } = next;
  return json({ device: pub, ...(key ? { key, note: "New key shown once. The old key no longer works." } : {}) });
}

export async function DELETE(req: Request, { params }: Ctx) {
  const s = await guard(req, MANAGERS);
  if (isResp(s)) return s;
  const { id } = await params;
  const store = plantStore();
  const d = await store.get<Device>("device", id);
  if (!d) return fail("No such device", 404);
  await store.put([{ kind: "device", id, body: { ...d, revokedAt: Date.now() } }]);
  await audit({ actor: s.name, role: s.role, action: "device.revoke", entity: "device", entityId: id, data: { machineId: d.machineId } });
  return json({ ok: true });
}
