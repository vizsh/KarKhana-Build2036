import { NextResponse } from "next/server";
import { z } from "zod";
import { plantStore } from "@/lib/server/db";
import { TelemetryZ } from "@/lib/server/contracts";
import { summarise } from "@/lib/server/telemetry";
import { deviceFromRequest, rateLimit, tooMany } from "@/lib/server/security";
import { getPlant } from "@/lib/server/seed";
import type { Device, Machine } from "@/lib/server/domain";
import { processReading, readingFrom } from "@/lib/server/pipeline";
import { count, log } from "@/lib/server/log";

/*
  POST /api/v1/ingest      authenticated device ingest
  Header: Authorization: Bearer kk_live_<prefix>_<secret>   (created in /machines → Devices)
  Body:   { packets: [ { channel, unit, fs, samples[], rpm?, bearing?, ts? }, ... ],
            health?: { firmware, rssi, heapFree, uptimeS, intervalS } }

  The machine comes from the device's binding, never from the body, so a device can only write to
  its own machine. Each packet is analysed with the product's DSP, stored in the time series and
  run through the detection pipeline. The response carries the device's configuration (interval,
  firmware) so the fleet can be steered from the server.
  Limits: 30 requests a minute per device, 8 packets per request, 65,536 samples per packet.
*/

export const maxDuration = 30;

const PacketZ = TelemetryZ.omit({ machineId: true, source: true }).extend({ ts: z.number().int().positive().optional() });
const BodyZ = z.object({
  packets: z.array(PacketZ).min(1).max(8),
  health: z.object({ firmware: z.string().max(32).optional(), rssi: z.number().optional(), heapFree: z.number().optional(), uptimeS: z.number().optional(), intervalS: z.number().min(1).max(3600).optional() }).optional(),
});

export async function POST(req: Request) {
  const device = await deviceFromRequest(req);
  if (!device) return NextResponse.json({ error: "Missing or invalid device key" }, { status: 401 });
  const rl = rateLimit(`ingest:${device.id}`, 30, 40);
  if (!rl.ok) return tooMany(rl.retryAfterS);
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > 4_000_000) return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  const p = BodyZ.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Invalid body", issues: p.error.issues.slice(0, 5) }, { status: 400 });

  const store = plantStore();
  const machine = await store.get<Machine>("machine", device.machineId);
  if (!machine) return NextResponse.json({ error: `Device is bound to ${device.machineId}, which no longer exists` }, { status: 409 });
  const plant = await getPlant(machine.plantId);

  const now = Date.now();
  const results = [];
  for (const pk of p.data.packets) {
    // devices may stamp windows; accept stamps within ±10 minutes of the server clock
    const ts = pk.ts && Math.abs(pk.ts - now) < 600_000 ? pk.ts : now;
    const summary = summarise({ ...pk, machineId: machine.id, source: `device:${device.id}`, rpm: pk.rpm ?? machine.rpm, bearing: pk.bearing ?? machine.bearing }, ts);
    const reading = readingFrom(summary, device.id);
    await processReading(machine, plant, reading);
    results.push({ channel: summary.channel, quality: summary.quality.verdict, rms: summary.features.rms, state: reading.state, envRatio: summary.defect ? +(summary.defect.bpfoEnv / Math.max(summary.defect.floor, 1e-9)).toFixed(2) : undefined });
  }

  const h = p.data.health ?? {};
  const updated: Device = { ...device, lastSeenAt: now, packets: (device.packets ?? 0) + p.data.packets.length, firmware: h.firmware ?? device.firmware, rssi: h.rssi ?? device.rssi, heapFree: h.heapFree ?? device.heapFree, uptimeS: h.uptimeS ?? device.uptimeS, intervalS: h.intervalS ?? device.intervalS };
  await store.put([{ kind: "device", id: device.id, body: updated }]);
  count("ingest.packets", p.data.packets.length);
  log("ingest", { device: device.id, machine: machine.id, packets: p.data.packets.length });

  const tag = await store.get<{ state: string; strength: number; baseline: unknown }>("tag", machine.id);
  return NextResponse.json({
    ok: true,
    machineId: machine.id,
    results,
    tag: tag ? { state: tag.state, strength: tag.strength, baseline: tag.baseline } : null,
    config: { intervalS: device.intervalS ?? 10, firmware: process.env.FIRMWARE_VERSION ? { version: process.env.FIRMWARE_VERSION, url: process.env.FIRMWARE_URL } : null },
  });
}
