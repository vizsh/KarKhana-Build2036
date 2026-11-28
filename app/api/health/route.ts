import { NextResponse } from "next/server";
import { plantStore } from "@/lib/server/db";

/** Liveness and storage mode. */
export async function GET() {
  const store = plantStore();
  const t0 = Date.now();
  try {
    const { version } = await store.since(Number.MAX_SAFE_INTEGER);
    return NextResponse.json({ ok: true, store: store.mode, version, latencyMs: Date.now() - t0, time: new Date().toISOString() }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ ok: false, store: store.mode, error: (e as Error).message }, { status: 503 });
  }
}
