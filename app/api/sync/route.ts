import { NextResponse } from "next/server";
import { plantStore, type DocKind } from "@/lib/server/db";
import { OpsZ } from "@/lib/server/contracts";

/*
  GET  /api/sync?since=N   documents changed after version N (work orders, events, control)
  POST /api/sync           { ops: [...] } apply writes; returns the new version
*/

const KINDS: DocKind[] = ["workorder", "event", "control"];

export async function GET(req: Request) {
  const since = Math.max(0, Number(new URL(req.url).searchParams.get("since") ?? 0) || 0);
  const store = plantStore();
  try {
    const r = await store.since(since, KINDS);
    return NextResponse.json({ mode: store.mode, ...r }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: "Store unavailable", detail: (e as Error).message }, { status: 503 });
  }
}

export async function POST(req: Request) {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > 256_000) return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Body must be JSON" }, { status: 400 });
  }
  const parsed = OpsZ.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Invalid ops", issues: parsed.error.issues.slice(0, 5) }, { status: 400 });

  const store = plantStore();
  try {
    let version = 0;
    const writes: { kind: DocKind; id: string; body: unknown }[] = [];
    for (const op of parsed.data.ops) {
      if (op.kind === "reset") {
        if (writes.length) version = await store.put(writes.splice(0));
        version = await store.reset();
      } else {
        writes.push({ kind: op.kind, id: op.body.id, body: op.body });
      }
    }
    if (writes.length) version = await store.put(writes);
    return NextResponse.json({ mode: store.mode, version });
  } catch (e) {
    return NextResponse.json({ error: "Store unavailable", detail: (e as Error).message }, { status: 503 });
  }
}
