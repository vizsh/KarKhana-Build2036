import "server-only";
import { plantStore } from "./db";
import { DEFAULT_PLANT, type Machine, type Part, type Plant } from "./domain";
import { plant as demoPlant } from "@/lib/plant";
import { PARTS, QUOTES } from "@/lib/engine/decision";

/*
  First-run data: the demo plant, its six machines and a starter spares shelf. Runs once per store
  (guarded by a kv marker) so real edits are never overwritten.
*/
let seeding: Promise<void> | null = null;

export function ensureSeed() {
  return (seeding ??= (async () => {
    const store = plantStore();
    if (await store.get("kv", "seeded-v1")) return;
    const now = Date.now();
    const plant: Plant = {
      id: DEFAULT_PLANT, name: "Demo Plant 01", city: "Indore", tariff: 8, demandRate: 350, contractKVA: 100, gridEF: 0.727,
      voltage: 415, powerFactor: 0.85, shift: { startH: 6, endH: 22 }, createdAt: now,
    };
    const machines: Machine[] = demoPlant.machines.map((m) => ({
      id: m.id, plantId: DEFAULT_PLANT, name: m.name, type: m.type, model: m.model, ratedKW: m.ratedKW,
      ratedAmps: Math.round((m.ratedKW * 1000) / (Math.sqrt(3) * 415 * 0.85)), rpm: m.rpm ?? 1500,
      bearing: m.id === "cnc-04" ? { n: 18, d: 11.1, D: 92, contactDeg: 15, model: "7014-class angular contact" } : undefined,
      thresholds: { idle: 0.08, cutting: 0.25 }, idealCycleS: m.type === "lathe" ? 75 : 95, createdAt: now, demo: true,
    }));
    const parts: Part[] = PARTS.map((p) => {
      const q = QUOTES[p.id]?.[0];
      return { id: p.id, plantId: DEFAULT_PLANT, name: p.name, sku: p.partNo, fits: p.fits, stock: p.id === "p-grease" ? 3 : 0, reorderLevel: p.id === "p-grease" ? 2 : 1, unitCost: q?.price ?? 0, leadDays: q?.leadDays ?? 7, supplier: q?.supplier };
    });
    await store.put([
      { kind: "plant", id: plant.id, body: plant },
      ...machines.map((m) => ({ kind: "machine" as const, id: m.id, body: m })),
      ...parts.map((p) => ({ kind: "part" as const, id: p.id, body: p })),
      { kind: "kv", id: "seeded-v1", body: { at: now } },
    ]);
  })().catch((e) => {
    seeding = null;
    throw e;
  }));
}

export async function getPlant(id = DEFAULT_PLANT) {
  await ensureSeed();
  return (await plantStore().get<Plant>("plant", id))!;
}
