import { plantStore } from "@/lib/server/db";
import type { Daily, Device, Machine, Tag } from "@/lib/server/domain";
import { body, guard, isResp, json, fail, MANAGERS, slug } from "@/lib/server/http";
import { ensureSeed } from "@/lib/server/seed";
import { audit } from "@/lib/server/security";
import { MachineInZ } from "@/lib/server/schemas";

/*
  GET  /api/v1/machines   every machine with its live tag, devices and today's time-in-state
  POST /api/v1/machines   register a machine (owner or supervisor)
*/

const ist = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);

export async function GET() {
  await ensureSeed();
  const store = plantStore();
  const [machines, tags, devices] = await Promise.all([store.list<Machine>("machine"), store.list<Tag>("tag"), store.list<Device>("device")]);
  const today = ist();
  const out = await Promise.all(
    machines.map(async (m) => {
      const d = await store.get<Daily>("daily", `${m.id}:${today}`);
      const devs = devices.filter((x) => x.machineId === m.id && !x.revokedAt).map(({ keyHash: _h, ...rest }) => ({ ...rest, online: !!rest.lastSeenAt && Date.now() - rest.lastSeenAt < Math.max(120_000, (rest.intervalS ?? 10) * 3000) }));
      return { ...m, tag: tags.find((t) => t.machineId === m.id) ?? null, devices: devs, live: devs.some((x) => x.online), today: d ?? null };
    }),
  );
  return json({ machines: out });
}

export async function POST(req: Request) {
  const s = await guard(req, MANAGERS);
  if (isResp(s)) return s;
  const b = await body(req, MachineInZ);
  if (isResp(b)) return b;
  const store = plantStore();
  const id = b.id ?? slug(b.name);
  if (!id) return fail("Give the machine a name with letters or numbers");
  if (await store.get("machine", id)) return fail(`A machine with id ${id} already exists`, 409);
  const m: Machine = { ...b, id, plantId: s.plantId, createdAt: Date.now() };
  await store.put([{ kind: "machine", id, body: m }]);
  await audit({ actor: s.name, role: s.role, action: "machine.create", entity: "machine", entityId: id, data: m });
  return json({ machine: m }, 201);
}
