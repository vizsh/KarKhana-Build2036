import "server-only";
import { plantStore } from "./db";
import { DEFAULT_PLANT, type Daily, type Machine, type Part, type Plant } from "./domain";
import { plant as demoPlant } from "@/lib/plant";
import { PARTS, QUOTES } from "@/lib/engine/decision";

/*
  First-run data: the demo plant, its six machines and a starter spares shelf. Runs once per store
  (guarded by a kv marker) so real edits are never overwritten.
*/
let seeding: Promise<void> | null = null;

/** starter shelf: [stock, reorder level]; the ball-screw nut is deliberately out of stock */
const STOCK: Record<string, [number, number]> = { "p-brg-pair": [2, 1], "p-grease": [3, 2], "p-nut": [0, 1], "p-support": [2, 1], "p-coupling": [3, 1] };

export function ensureSeed() {
  return (seeding ??= (async () => {
    const store = plantStore();
    if (await store.get("kv", "seeded-v1")) return seedHistory(Date.now());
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
      return { id: p.id, plantId: DEFAULT_PLANT, name: p.name, sku: p.partNo, fits: p.fits, stock: STOCK[p.id]?.[0] ?? 1, reorderLevel: STOCK[p.id]?.[1] ?? 1, unitCost: q?.price ?? 0, leadDays: q?.leadDays ?? 7, supplier: q?.supplier };
    });
    await store.put([
      { kind: "plant", id: plant.id, body: plant },
      ...machines.map((m) => ({ kind: "machine" as const, id: m.id, body: m })),
      ...parts.map((p) => ({ kind: "part" as const, id: p.id, body: p })),
      { kind: "kv", id: "seeded-v1", body: { at: now } },
    ]);
    await seedHistory(now);
  })().catch((e) => {
    seeding = null;
    throw e;
  }));
}

/*
  Demo history so a fresh plant has something to show: 90 days of running hours per machine,
  closed repairs with their times (MTBF and MTTR then compute) and three open jobs at different
  stages. Every record carries demo: true and the WO-DEMO prefix, and the UI labels it.
*/
async function seedHistory(now: number) {
  const store = plantStore();
  if (await store.get("kv", "seeded-history-v1")) return;
  if ((await store.list("workorder")).length) return;
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const DAY = 86_400_000;
  const shift: Record<string, [number, number, number]> = { "cnc-01": [11.5, 2.5, 11], "cnc-02": [11, 3, 11], "cnc-03": [12.5, 1.8, 15], "cnc-04": [10.5, 3.5, 11], "lathe-05": [8, 5, 7.5], "comp-06": [14, 0, 22] };
  const dailies: { kind: "daily"; id: string; body: Daily }[] = [];
  for (let d = 90; d >= 1; d--) {
    const date = new Date(now - d * DAY + 5.5 * 3600_000).toISOString().slice(0, 10);
    const sunday = new Date(now - d * DAY).getUTCDay() === 0;
    for (const [id, [cutH, idleH, kw]] of Object.entries(shift)) {
      const f = sunday ? 0.15 : 0.85 + rnd() * 0.25;
      const cutting = Math.round(cutH * f * 3600), idle = Math.round(idleH * (sunday ? 0.3 : 0.8 + rnd() * 0.4) * 3600);
      const kWh = +((cutting / 3600) * kw * 0.46 + (idle / 3600) * kw * 0.18).toFixed(1);
      dailies.push({ kind: "daily", id: `${id}:${date}`, body: { id: `${id}:${date}`, machineId: id, date, seconds: { off: 86_400 - cutting - idle, idle, cutting }, kWh, peakKVA: +(kw * 0.9 + rnd() * 2).toFixed(1), windows: 0, demo: true } });
    }
  }
  const part = (id: string) => { const p = PARTS.find((x) => x.id === id)!; const q = QUOTES[id]?.[0]; return { partId: id, name: p.name, supplier: q?.supplier ?? "", price: q?.price ?? 0, leadDays: q?.leadDays ?? 7 }; };
  const list = (items: string[], done = 0, by = "Ramesh (mistri)") => items.map((text, i) => ({ text, done: i < done, by: i < done ? by : undefined, at: i < done ? now - 3600_000 : undefined }));
  const base = { componentId: "", hypothesisId: "", downtimeH: 4, window: "Next Sunday shutdown", demo: true };
  const closed = (id: string, machineId: string, daysAgo: number, hours: number, fault: string, action: string, finding: string, result: string, parts: string[], cost: number) => {
    const startedAt = now - daysAgo * DAY, completedAt = startedAt + hours * 3600_000;
    return { ...base, id, machineId, fault, action, parts: parts.map(part), costPlanned: cost, status: "completed" as const, createdAt: startedAt - 3 * DAY, approvedAt: startedAt - 2 * DAY, startedAt, completedAt, timeSpentMin: Math.round(hours * 60), assignee: "Ramesh (mistri)", priority: "normal" as const, outcome: { finding, result, at: completedAt }, partsUsed: parts.map((partId) => ({ partId, qty: 1 })) };
  };
  const wos = [
    closed("WO-DEMO-0712", "cnc-02", 71, 3.5, "Spindle bearing noise, envelope at BPFO rising", "Replace front bearing pair in a planned window", "Outer race spalled over about 4 mm", "Bearing pair replaced, run in 20 min, 39 °C", ["p-brg-pair", "p-grease"], 24000),
    closed("WO-DEMO-0805", "lathe-05", 48, 2.25, "X-axis lost motion 14 µm at reversal", "Adjust ball-screw nut preload, check support bearing", "Nut preload loose; support bearing fine", "Preload restored, lost motion 4 µm", [], 6000),
    closed("WO-DEMO-0903", "cnc-04", 31, 1.5, "Servo coupling knock on direction change", "Replace jaw coupling spider", "Spider cracked in two places", "Coupling replaced; knock gone", ["p-coupling"], 3200),
    closed("WO-DEMO-0921", "comp-06", 17, 5, "Off-shift load 7.5 kW: compressed-air leaks", "Leak survey with ultrasonic gun, fix fittings", "11 leaks at quick couplers and a drain valve", "Off-shift load down to 2.1 kW", [], 4500),
    { ...base, id: "WO-DEMO-1018", machineId: "lathe-05", fault: "Possible X-axis backlash (ball-screw nut preload loss)", action: "Reversal test with a dial indicator, then adjust preload or replace the nut", parts: [part("p-nut")], costPlanned: 20200, status: "in-progress" as const, createdAt: now - 2 * DAY, approvedAt: now - 1.5 * DAY, startedAt: now - 2 * 3600_000, assignee: "Ramesh (mistri)", priority: "high" as const, checklist: list(["Lock out and tag out the machine", "Reversal test with a dial indicator", "Inspect nut and support bearing", "Adjust preload or replace the nut", "Re-run reversal test", "Run in and record the result"], 3) },
    { ...base, id: "WO-DEMO-1022", machineId: "comp-06", fault: "Off-shift load creeping up again (3.9 kW)", action: "Repeat leak survey on the new line to CNC-03", parts: [], costPlanned: 2500, status: "approved" as const, createdAt: now - DAY, approvedAt: now - 20 * 3600_000, assignee: "Suresh (maintenance)", priority: "normal" as const, checklist: list(["Survey new line with the ultrasonic gun", "Tag each leak", "Fix fittings", "Measure off-shift load"]) },
    { ...base, id: "WO-DEMO-1025", machineId: "cnc-01", fault: "Coolant pump current 18 % above its baseline", action: "Clean pump inlet strainer, check impeller", parts: [], costPlanned: 1800, status: "draft" as const, createdAt: now - 5 * 3600_000, priority: "low" as const, window: "End of shift" },
  ];
  await store.put([...dailies, ...wos.map((w) => ({ kind: "workorder" as const, id: w.id, body: w })), { kind: "kv", id: "seeded-history-v1", body: { at: now } }]);
}

export async function getPlant(id = DEFAULT_PLANT) {
  await ensureSeed();
  return (await plantStore().get<Plant>("plant", id))!;
}
