import { NextResponse } from "next/server";
import { plantStore } from "@/lib/server/db";
import { parseReply, sendText, signatureOk, waConfig } from "@/lib/server/whatsapp";
import { audit } from "@/lib/server/security";

/*
  WhatsApp Cloud API webhook.
  GET   verification handshake (hub.mode, hub.verify_token, hub.challenge)
  POST  the owner's button tap. The signature is checked with WHATSAPP_APP_SECRET and the sender
        must be OWNER_WHATSAPP, so only the owner's own phone can approve. The work order is
        updated in the plant store; every open screen picks it up on its next sync.
*/

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const c = waConfig();
  if (q.get("hub.mode") === "subscribe" && c.verifyToken && q.get("hub.verify_token") === c.verifyToken) return new Response(q.get("hub.challenge") ?? "", { status: 200 });
  return new Response("Forbidden", { status: 403 });
}

const STATUS = { approve: "approved", defer: "deferred", reject: "rejected" } as const;

export async function POST(req: Request) {
  const raw = await req.text();
  if (!signatureOk(raw, req.headers.get("x-hub-signature-256"))) return new Response("Bad signature", { status: 401 });
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return NextResponse.json({ ok: true });
  }
  const reply = parseReply(json);
  const c = waConfig();
  // always 200 so Meta does not retry; ignore anything that is not the owner's tap
  if (!reply || reply.from !== c.owner) return NextResponse.json({ ok: true });

  const store = plantStore();
  const all = await store.since(0, ["workorder"]);
  const doc = all.docs.find((d) => d.id === reply.woId);
  if (!doc) {
    await sendText(reply.from, `Work order ${reply.woId} was not found. Open Karkhana to check.`).catch(() => undefined);
    return NextResponse.json({ ok: true });
  }
  const wo = doc.body as Record<string, unknown>;
  const now = Date.now();
  const status = STATUS[reply.action];
  const next = { ...wo, status, ...(status === "approved" ? { approvedAt: now } : {}) };
  const text =
    status === "approved"
      ? `Owner approved ${reply.woId} on WhatsApp: ${String(wo.fault)}. Window ${String(wo.window)}.`
      : status === "deferred"
        ? `Owner deferred ${reply.woId} by one week on WhatsApp. Tag stays on the machine.`
        : `Owner rejected ${reply.woId} on WhatsApp. Monitoring continues.`;
  await store.put([
    { kind: "workorder", id: reply.woId, body: next },
    { kind: "event", id: `ev-wa-reply-${reply.woId}-${now}`, body: { id: `ev-wa-reply-${reply.woId}-${now}`, at: now, machineId: String(wo.machineId), kind: status === "approved" ? "approval" : "decision", text, simulated: false } },
  ]);
  await audit({ actor: `owner (+${reply.from.slice(0, 2)}…${reply.from.slice(-4)})`, role: "owner", action: `workorder.${status}`, entity: "workorder", entityId: reply.woId, data: { via: "whatsapp" } });
  await sendText(reply.from, status === "approved" ? `✅ Approved. ${reply.woId} is scheduled for ${String(wo.window)}. The supervisor has been notified.` : status === "deferred" ? `⏸ Deferred by one week. Karkhana keeps watching ${String(wo.machineId).toUpperCase()}.` : `✖ Rejected. Monitoring continues.`).catch(() => undefined);
  return NextResponse.json({ ok: true });
}
