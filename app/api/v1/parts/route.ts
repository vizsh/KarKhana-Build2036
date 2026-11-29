import { z } from "zod";
import { plantStore } from "@/lib/server/db";
import type { Part } from "@/lib/server/domain";
import { body, guard, isResp, json, fail, MANAGERS, slug } from "@/lib/server/http";
import { ensureSeed } from "@/lib/server/seed";
import { audit } from "@/lib/server/security";

/*
  GET  /api/v1/parts   spares with stock and a reorder flag
  POST /api/v1/parts   add a spare (owner or supervisor)
*/

const NewZ = z.object({ name: z.string().min(1).max(120), sku: z.string().min(1).max(60), fits: z.array(z.string().max(60)).max(20).default([]), stock: z.number().int().min(0).max(100000), reorderLevel: z.number().int().min(0).max(100000), unitCost: z.number().min(0).max(1e8), leadDays: z.number().int().min(0).max(365), supplier: z.string().max(80).optional() });

export async function GET() {
  await ensureSeed();
  const parts = await plantStore().list<Part>("part");
  return json({ parts: parts.map((p) => ({ ...p, reorder: p.stock <= p.reorderLevel })) });
}

export async function POST(req: Request) {
  const s = await guard(req, MANAGERS);
  if (isResp(s)) return s;
  const b = await body(req, NewZ);
  if (isResp(b)) return b;
  const id = `p-${slug(b.sku)}`;
  const store = plantStore();
  if (await store.get("part", id)) return fail("That SKU already exists", 409);
  const p: Part = { ...b, id, plantId: s.plantId };
  await store.put([{ kind: "part", id, body: p }]);
  await audit({ actor: s.name, role: s.role, action: "part.create", entity: "part", entityId: id, data: p });
  return json({ part: p }, 201);
}
