import { NextResponse } from "next/server";

/*
  Nominatim (OpenStreetMap) geocoding proxy. One request per search, cached for a day, with an
  identifying User-Agent as the usage policy requires. Results are limited to India.
*/

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 3 || q.length > 160) return NextResponse.json({ results: [], error: "Query must be 3 to 160 characters" }, { status: 400 });
  const params = new URLSearchParams({ q, format: "json", limit: "5", countrycodes: "in" });
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
      headers: { "User-Agent": "karkhana-ai-prototype/0.1 (hackathon demo)", "Accept-Language": "en" },
      next: { revalidate: 86400 },
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) throw new Error(`Nominatim HTTP ${r.status}`);
    const d = (await r.json()) as { display_name: string; lat: string; lon: string }[];
    return NextResponse.json({ results: d.map((x) => ({ name: x.display_name, lat: Number(x.lat), lon: Number(x.lon) })) });
  } catch (e) {
    return NextResponse.json({ results: [], error: (e as Error).message }, { status: 502 });
  }
}
