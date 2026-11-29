import { NextResponse } from "next/server";
import { plantStore } from "@/lib/server/db";
import type { Device } from "@/lib/server/domain";
import { waConfig } from "@/lib/server/whatsapp";

/** Liveness, storage mode, last ingest age and which integrations are configured. No secrets. */
export async function GET() {
  const store = plantStore();
  const t0 = Date.now();
  try {
    const [version, devices] = await Promise.all([store.head(), store.list<Device>("device")]);
    const last = Math.max(0, ...devices.map((d) => d.lastSeenAt ?? 0));
    return NextResponse.json(
      {
        ok: true,
        store: store.mode,
        version,
        latencyMs: Date.now() - t0,
        time: new Date().toISOString(),
        lastIngestAgeS: last ? Math.round((Date.now() - last) / 1000) : null,
        integrations: { whatsapp: waConfig().live, assistantModel: !!process.env.ANTHROPIC_API_KEY, cron: !!process.env.CRON_SECRET, roles: !!process.env.OWNER_PIN },
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (e) {
    return NextResponse.json({ ok: false, store: store.mode, error: (e as Error).message }, { status: 503 });
  }
}
