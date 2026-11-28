import { NextResponse } from "next/server";
import { z } from "zod";
import { plantStore } from "@/lib/server/db";
import { WorkOrderZ } from "@/lib/server/contracts";
import { read } from "@/lib/server/session";
import { alertText, sendApproval, waConfig } from "@/lib/server/whatsapp";

/*
  POST /api/whatsapp/notify  { workOrder, breakdown }
  Stores the draft work order (so the owner's reply can find it), then sends the approval request
  to the owner on WhatsApp. Without WhatsApp credentials it returns the exact message as a preview
  plus a wa.me link that opens WhatsApp with the text filled in.
  Allowed for the supervisor and the owner.
*/

const BodyZ = z.object({ workOrder: WorkOrderZ, breakdown: z.number() });

export async function POST(req: Request) {
  const s = read(req);
  if (!s || (s.role !== "supervisor" && s.role !== "owner")) return NextResponse.json({ error: "Sign in as the supervisor or the owner to send alerts" }, { status: 403 });
  const p = BodyZ.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Invalid work order" }, { status: 400 });
  const wo = { ...p.data.workOrder, status: "draft" as const, createdAt: p.data.workOrder.createdAt || Date.now() };
  const alert = { id: wo.id, machineId: wo.machineId, fault: wo.fault, window: wo.window, costPlanned: wo.costPlanned, breakdown: p.data.breakdown };
  const text = alertText(alert);
  const c = waConfig();
  try {
    await plantStore().put([
      { kind: "workorder", id: wo.id, body: wo },
      { kind: "event", id: `ev-wa-${wo.id}-${Date.now()}`, body: { id: `ev-wa-${wo.id}-${Date.now()}`, at: Date.now(), machineId: wo.machineId, kind: "note", text: `${s.name} sent ${wo.id} to the owner on WhatsApp${c.live ? "" : " (preview: WhatsApp not connected on this server)"}.`, simulated: !c.live } },
    ]);
  } catch {
    /* the alert still goes out even if the store is down */
  }
  if (!c.live) {
    const link = `https://wa.me/${c.owner ?? ""}?text=${encodeURIComponent(text)}`;
    return NextResponse.json({ mode: "preview", text, link });
  }
  try {
    const id = await sendApproval(alert);
    return NextResponse.json({ mode: "sent", text, id, to: `+${c.owner!.slice(0, 2)} ••••• ${c.owner!.slice(-4)}` });
  } catch (e) {
    return NextResponse.json({ mode: "error", text, error: (e as Error).message }, { status: 502 });
  }
}
