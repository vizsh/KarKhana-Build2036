import { NextResponse } from "next/server";
import { plantStore } from "@/lib/server/db";
import { TelemetryZ, type TelemetrySummary } from "@/lib/server/contracts";
import { summarise } from "@/lib/server/telemetry";

/*
  POST /api/telemetry   ingest one packet from a device: validated, analysed with the
                        product's DSP on the server, and stored as the channel's latest summary.
  GET  /api/telemetry   latest summary per machine and channel.

  Example:
    curl -X POST https://<host>/api/telemetry -H "content-type: application/json" \
      -d '{"machineId":"cnc-04","channel":"vib_x","unit":"g","fs":12800,"samples":[...]}'
*/

export async function POST(req: Request) {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > 1_500_000) return NextResponse.json({ error: "Payload too large: send at most 65,536 samples" }, { status: 413 });
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Body must be JSON" }, { status: 400 });
  }
  const parsed = TelemetryZ.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Invalid packet", issues: parsed.error.issues.slice(0, 5) }, { status: 400 });

  const summary = summarise(parsed.data, Date.now());
  try {
    const store = plantStore();
    const version = await store.put([{ kind: "telemetry", id: `${summary.machineId}:${summary.channel}`, body: summary }]);
    return NextResponse.json({ ok: true, version, mode: store.mode, summary });
  } catch (e) {
    return NextResponse.json({ ok: false, summary, error: "Analysed, but the store is unavailable", detail: (e as Error).message }, { status: 503 });
  }
}

export async function GET() {
  const store = plantStore();
  try {
    const r = await store.since(0, ["telemetry"]);
    const items = r.docs.map((d) => d.body as TelemetrySummary).sort((a, b) => b.receivedAt - a.receivedAt);
    return NextResponse.json({ mode: store.mode, version: r.version, items }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: "Store unavailable", detail: (e as Error).message }, { status: 503 });
  }
}
