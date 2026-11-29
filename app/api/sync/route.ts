import { NextResponse } from "next/server";
import { plantStore, type DocKind } from "@/lib/server/db";
import { OpsZ } from "@/lib/server/contracts";
import { read, STATUS_ROLES } from "@/lib/server/session";
import { audit } from "@/lib/server/security";

/*
  GET  /api/sync?since=N   documents changed after version N (work orders, events, control)
  POST /api/sync           { ops: [...] } apply writes; returns the new version. Work-order status
                           changes are checked against the signed-in role (lib/server/session.ts).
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
  const session = read(req);
  const refused: string[] = [];
  try {
    let version = 0;
    const writes: { kind: DocKind; id: string; body: unknown }[] = [];
    for (const op of parsed.data.ops) {
      // a work order only moves into a status the signed-in role is allowed to set
      if (op.kind === "workorder" && op.body.status !== "draft" && !(session && STATUS_ROLES[op.body.status]?.includes(session.role))) {
        refused.push(op.body.id);
        continue;
      }
      if (op.kind === "workorder" && session && ["approved", "rejected", "deferred", "completed"].includes(op.body.status)) {
        await audit({ actor: session.name, role: session.role, action: `workorder.${op.body.status}`, entity: "workorder", entityId: op.body.id, data: { via: "app", costPlanned: op.body.costPlanned } });
      }
      if (op.kind === "reset") {
        if (writes.length) version = await store.put(writes.splice(0));
        version = await store.reset();
      } else {
        writes.push({ kind: op.kind, id: op.body.id, body: op.body });
      }
    }
    if (writes.length) version = await store.put(writes);
    if (refused.length) return NextResponse.json({ mode: store.mode, version, refused, error: "Only the owner can approve, defer or reject a work order" }, { status: 403 });
    return NextResponse.json({ mode: store.mode, version });
  } catch (e) {
    return NextResponse.json({ error: "Store unavailable", detail: (e as Error).message }, { status: 503 });
  }
}
