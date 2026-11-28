import { NextResponse } from "next/server";

/*
  OpenStreetMap building footprints around a point via the Overpass API (ODbL, attribution required).
  Radius capped at 600 m and cached for a day to stay within fair use.
*/

export async function GET(req: Request) {
  const u = new URL(req.url);
  const lat = Number(u.searchParams.get("lat"));
  const lon = Number(u.searchParams.get("lon"));
  const r = Math.min(600, Math.max(100, Number(u.searchParams.get("r") ?? 400)));
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 60) return NextResponse.json({ error: "Invalid coordinates" }, { status: 400 });
  const query = `[out:json][timeout:25];way["building"](around:${r},${lat},${lon});out geom;`;
  try {
    const res = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      body: new URLSearchParams({ data: query }),
      headers: { "User-Agent": "karkhana-ai-prototype/0.1 (hackathon demo)" },
      next: { revalidate: 86400 },
      signal: AbortSignal.timeout(25000),
    });
    if (!res.ok) throw new Error(`Overpass HTTP ${res.status}`);
    const d = (await res.json()) as { elements: { type: string; id: number; geometry?: { lat: number; lon: number }[]; tags?: Record<string, string> }[] };
    const features = d.elements
      .filter((e) => e.type === "way" && e.geometry && e.geometry.length >= 4)
      .map((e) => {
        const ring = e.geometry!.map((p) => [p.lon, p.lat]);
        if (ring[0][0] !== ring[ring.length - 1][0] || ring[0][1] !== ring[ring.length - 1][1]) ring.push(ring[0]);
        const h = Number(e.tags?.height);
        const lv = Number(e.tags?.["building:levels"]);
        return {
          type: "Feature",
          id: e.id,
          properties: { osm_id: e.id, building: e.tags?.building ?? "yes", height: Number.isFinite(h) ? h : null, levels: Number.isFinite(lv) ? lv : null },
          geometry: { type: "Polygon", coordinates: [ring] },
        };
      });
    return NextResponse.json({ type: "FeatureCollection", attribution: "© OpenStreetMap contributors, ODbL", center: [lon, lat], features });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
