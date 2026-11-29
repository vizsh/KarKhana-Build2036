import { z } from "zod";
import { randomBytes } from "node:crypto";
import { plantStore } from "@/lib/server/db";
import type { User } from "@/lib/server/domain";
import { body, guard, isResp, json, fail, OWNER } from "@/lib/server/http";
import { audit, hashPin } from "@/lib/server/security";

/*
  GET  /api/v1/users   the plant's people (owner)
  POST /api/v1/users   { name, phone, role, pin }  add a person who signs in with phone + PIN (owner)
  PINs are stored as scrypt hashes and never returned.
*/

const NewZ = z.object({ name: z.string().min(1).max(40), phone: z.string().regex(/^\+?\d{10,13}$/), role: z.enum(["owner", "supervisor", "mistri"]), pin: z.string().regex(/^\d{4,8}$/) });
const digits = (p: string) => p.replace(/\D/g, "").slice(-10);
const pub = ({ pinHash: _p, ...u }: User) => u;

export async function GET(req: Request) {
  const s = await guard(req, OWNER);
  if (isResp(s)) return s;
  return json({ users: (await plantStore().list<User>("user")).map(pub) });
}

export async function POST(req: Request) {
  const s = await guard(req, OWNER);
  if (isResp(s)) return s;
  const b = await body(req, NewZ);
  if (isResp(b)) return b;
  const store = plantStore();
  if ((await store.list<User>("user")).some((u) => digits(u.phone) === digits(b.phone) && !u.disabled)) return fail("Someone already uses that phone number", 409);
  const u: User = { id: `usr-${randomBytes(4).toString("hex")}`, plantId: s.plantId, name: b.name, phone: b.phone, role: b.role, pinHash: hashPin(b.pin), createdAt: Date.now() };
  await store.put([{ kind: "user", id: u.id, body: u }]);
  await audit({ actor: s.name, role: s.role, action: "user.create", entity: "user", entityId: u.id, data: { name: u.name, role: u.role } });
  return json({ user: pub(u) }, 201);
}
