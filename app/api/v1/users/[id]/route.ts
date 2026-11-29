import { z } from "zod";
import { plantStore } from "@/lib/server/db";
import type { User } from "@/lib/server/domain";
import { body, guard, isResp, json, fail, OWNER } from "@/lib/server/http";
import { audit, hashPin } from "@/lib/server/security";

/* PATCH /api/v1/users/:id   { role?, pin?, disabled? }  (owner) */

type Ctx = { params: Promise<{ id: string }> };
const PatchZ = z.object({ role: z.enum(["owner", "supervisor", "mistri"]).optional(), pin: z.string().regex(/^\d{4,8}$/).optional(), disabled: z.boolean().optional(), name: z.string().min(1).max(40).optional() });

export async function PATCH(req: Request, { params }: Ctx) {
  const s = await guard(req, OWNER);
  if (isResp(s)) return s;
  const { id } = await params;
  const b = await body(req, PatchZ);
  if (isResp(b)) return b;
  const store = plantStore();
  const u = await store.get<User>("user", id);
  if (!u) return fail("No such person", 404);
  const next: User = { ...u, role: b.role ?? u.role, name: b.name ?? u.name, disabled: b.disabled ?? u.disabled, pinHash: b.pin ? hashPin(b.pin) : u.pinHash };
  await store.put([{ kind: "user", id, body: next }]);
  await audit({ actor: s.name, role: s.role, action: "user.update", entity: "user", entityId: id, data: { role: b.role, disabled: b.disabled, pinChanged: !!b.pin } });
  const { pinHash: _p, ...pub } = next;
  return json({ user: pub });
}
