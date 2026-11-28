import { NextResponse } from "next/server";
import fallback from "@/public/data/pvgis-demo.json";

/*
  Proxy for the PVGIS 5.3 PVcalc API (European Commission JRC). Validates inputs and the
  response; on any failure returns the cached demo result scaled per kWp, labelled as fallback.
*/


type Monthly = { month: number; E_d: number; E_m: number; "H(i)_d"?: number };

export async function GET(req: Request) {
  const u = new URL(req.url);
  const lat = Number(u.searchParams.get("lat"));
  const lon = Number(u.searchParams.get("lon"));
  const kwp = Number(u.searchParams.get("kwp") ?? 1);
  const angle = Number(u.searchParams.get("angle") ?? 20);
  const aspect = Number(u.searchParams.get("aspect") ?? 0);
  const loss = Number(u.searchParams.get("loss") ?? 14);
  const valid =
    Number.isFinite(lat) && Math.abs(lat) <= 60 && Number.isFinite(lon) && Math.abs(lon) <= 180 && kwp > 0 && kwp < 10000 && angle >= 0 && angle <= 90 && Math.abs(aspect) <= 180 && loss >= 0 && loss < 60;
  if (!valid) return NextResponse.json({ error: "Invalid parameters" }, { status: 400 });

  const q = new URLSearchParams({ lat: String(lat), lon: String(lon), peakpower: String(kwp), loss: String(loss), angle: String(angle), aspect: String(aspect), outputformat: "json" });
  try {
    const r = await fetch(`https://re.jrc.ec.europa.eu/api/v5_3/PVcalc?${q}`, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(12000) });
    if (!r.ok) throw new Error(`PVGIS HTTP ${r.status}`);
    const d = await r.json();
    const monthly: Monthly[] = d?.outputs?.monthly?.fixed;
    const Ey = d?.outputs?.totals?.fixed?.E_y;
    if (!Array.isArray(monthly) || monthly.length !== 12 || typeof Ey !== "number") throw new Error("Unexpected PVGIS response");
    return NextResponse.json({
      source: "pvgis",
      label: "PVGIS 5.3 (European Commission JRC)",
      kwp,
      E_y: Ey,
      monthly: monthly.map((m) => ({ month: m.month, E_d: m.E_d, E_m: m.E_m })),
      radiationDb: d?.inputs?.meteo_data?.radiation_db ?? null,
    });
  } catch (e) {
    const f = fallback as { totals: { E_y: number }; monthly: Monthly[]; query: { lat: number; lon: number } };
    return NextResponse.json({
      source: "fallback",
      label: `Cached PVGIS result for the demo location (${f.query.lat.toFixed(3)}, ${f.query.lon.toFixed(3)}), scaled to ${kwp} kWp. Live request failed: ${(e as Error).message}`,
      kwp,
      E_y: f.totals.E_y * kwp,
      monthly: f.monthly.map((m) => ({ month: m.month, E_d: m.E_d * kwp, E_m: m.E_m * kwp })),
      radiationDb: null,
    });
  }
}
