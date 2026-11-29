import { plantStore } from "@/lib/server/db";
import type { Alert, Daily, Machine, Tag } from "@/lib/server/domain";
import { json, fail } from "@/lib/server/http";
import { getPlant } from "@/lib/server/seed";
import { checkOffline } from "@/lib/server/pipeline";
import { sendText, waConfig } from "@/lib/server/whatsapp";
import { log } from "@/lib/server/log";

/*
  GET /api/cron/maintenance[?digest=1]   scheduled housekeeping (vercel.json runs it daily at 08:00 IST)
  Auth: Authorization: Bearer $CRON_SECRET (Vercel Cron sends this automatically).
    - raises "sensor offline" alerts for silent devices
    - deletes raw readings older than RETENTION_DAYS (default 90); daily totals are kept
    - with digest=1: sends the owner a morning summary on WhatsApp and files it as an alert
*/

export const maxDuration = 60;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return fail("Unauthorized", 401);
  const store = plantStore();
  const offline = await checkOffline();
  const days = Number(process.env.RETENTION_DAYS ?? 90);
  const pruned = await store.pruneReadings(Date.now() - days * 86_400_000);

  let digest: string | null = null;
  if (new URL(req.url).searchParams.get("digest") === "1") {
    const plant = await getPlant();
    const [machines, tags, alerts] = await Promise.all([store.list<Machine>("machine"), store.list<Tag>("tag"), store.list<Alert>("alert")]);
    const yday = new Date(Date.now() + 5.5 * 3600_000 - 86_400_000).toISOString().slice(0, 10);
    const lines: string[] = [];
    let kWh = 0;
    for (const m of machines) {
      const t = tags.find((x) => x.machineId === m.id);
      const d = await store.get<Daily>("daily", `${m.id}:${yday}`);
      kWh += d?.kWh ?? 0;
      const run = d ? ((d.seconds.idle + d.seconds.cutting) / 3600).toFixed(1) : "–";
      lines.push(`${m.name}: ${(t?.state ?? "no data").toUpperCase()}${d ? `, ran ${run} h, ${d.kWh.toFixed(0)} kWh` : ""}`);
    }
    const open = alerts.filter((a) => !a.ackAt).length;
    digest = [`☀️ Karkhana morning summary · ${plant.name} · ${yday}`, ...lines, `Energy: ${kWh.toFixed(0)} kWh (≈ ₹${Math.round(kWh * plant.tariff).toLocaleString("en-IN")}) · Open alerts: ${open}`].join("\n");
    const now = Date.now();
    const a: Alert = { id: `al-digest-${yday}`, plantId: plant.id, machineId: "plant", kind: "digest", severity: "info", title: `Morning summary for ${yday}`, text: digest, createdAt: now, notified: [] };
    if (waConfig().live) {
      try {
        await sendText(waConfig().owner!, digest);
        a.notified!.push({ channel: "whatsapp", ok: true });
      } catch (e) {
        a.notified!.push({ channel: "whatsapp", ok: false, detail: (e as Error).message });
      }
    }
    await store.put([{ kind: "alert", id: a.id, body: a }]);
  }
  log("cron.maintenance", { offline: offline.length, pruned, digest: !!digest });
  return json({ ok: true, offlineAlerts: offline, pruned, digest });
}
