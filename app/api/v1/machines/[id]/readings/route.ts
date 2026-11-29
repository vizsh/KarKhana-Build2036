import { plantStore } from "@/lib/server/db";
import { json } from "@/lib/server/http";

/*
  GET /api/v1/machines/:id/readings?channel=vib_x&hours=24&limit=500
  Time series of analysed windows: rms, kurtosis, crest, envelope ratio at BPFO, state, kW.
*/

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const { id } = await params;
  const q = new URL(req.url).searchParams;
  const hours = Math.min(24 * 90, Math.max(0.1, Number(q.get("hours") ?? 24) || 24));
  const limit = Math.min(5000, Math.max(1, Number(q.get("limit") ?? 500) || 500));
  const channel = q.get("channel") ?? undefined;
  const rows = await plantStore().readings({ machineId: id, channel, since: Date.now() - hours * 3600_000, limit });
  return json({
    machineId: id,
    points: rows.map((r) => ({
      ts: r.ts, channel: r.channel, state: r.state, rms: r.features.rms, kurtosis: r.features.kurtosis, crest: r.features.crest,
      envRatio: r.defect ? +(r.defect.bpfoEnv / Math.max(r.defect.floor, 1e-9)).toFixed(3) : undefined, kw: r.kw, kva: r.kva, quality: r.quality.verdict, source: r.source,
    })),
  });
}
