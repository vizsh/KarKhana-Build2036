import { z } from "zod";
import { plantStore } from "@/lib/server/db";
import type { Plant } from "@/lib/server/domain";
import { body, guard, isResp, json, OWNER } from "@/lib/server/http";
import { getPlant } from "@/lib/server/seed";
import { audit } from "@/lib/server/security";
import { waConfig } from "@/lib/server/whatsapp";

/*
  GET   /api/v1/plant   settings, live demand and integration status
  PATCH /api/v1/plant   tariff, demand rate, contract kVA, grid factor, voltage, power factor, shift (owner)
*/

const PatchZ = z.object({
  name: z.string().min(1).max(60).optional(), city: z.string().max(60).optional(),
  tariff: z.number().min(0).max(50).optional(), demandRate: z.number().min(0).max(5000).optional(), contractKVA: z.number().positive().max(100000).optional(),
  gridEF: z.number().min(0).max(2).optional(), voltage: z.number().min(100).max(11000).optional(), powerFactor: z.number().min(0.3).max(1).optional(),
  shift: z.object({ startH: z.number().min(0).max(23), endH: z.number().min(1).max(24) }).optional(),
});

export async function GET() {
  const plant = await getPlant();
  const demand = await plantStore().get("kv", `demand:${plant.id}`);
  const wa = waConfig();
  return json({
    plant,
    demand,
    integrations: {
      store: plantStore().mode,
      whatsapp: wa.live ? "connected" : "not configured",
      assistant: process.env.ANTHROPIC_API_KEY ? "Claude Opus 5.5" : "offline answers",
      recordSigning: process.env.RECORD_SIGNING_KEY ? "configured key" : "generated key",
      openIngest: process.env.OPEN_INGEST === "0" ? "off" : "on (demo)",
    },
  });
}

export async function PATCH(req: Request) {
  const s = await guard(req, OWNER);
  if (isResp(s)) return s;
  const b = await body(req, PatchZ);
  if (isResp(b)) return b;
  const plant = await getPlant(s.plantId);
  const next: Plant = { ...plant, ...b };
  await plantStore().put([{ kind: "plant", id: plant.id, body: next }]);
  await audit({ actor: s.name, role: s.role, action: "plant.update", entity: "plant", entityId: plant.id, data: b });
  return json({ plant: next });
}
