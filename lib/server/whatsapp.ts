import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/*
  WhatsApp approvals through the WhatsApp Business Cloud API (Meta Graph API).

  Env (all optional; without them the app shows a preview and a wa.me share link instead):
    WHATSAPP_TOKEN            permanent access token of the WhatsApp Business app
    WHATSAPP_PHONE_NUMBER_ID  the sending number's id
    OWNER_WHATSAPP            owner's number in international format, digits only (e.g. 9198xxxxxxxx)
    WHATSAPP_APP_SECRET       app secret, used to verify webhook signatures
    WHATSAPP_VERIFY_TOKEN     any string; entered in the Meta dashboard when registering the webhook
    WHATSAPP_TEMPLATE         optional approved template name with three quick-reply buttons
                              (approve / defer / reject). Needed to start a conversation outside
                              WhatsApp's 24-hour customer-service window; inside it, an interactive
                              message is sent.
*/

const GRAPH = "https://graph.facebook.com/v21.0";

export type AlertWO = { id: string; machineId: string; fault: string; window: string; costPlanned: number; breakdown: number };

export function waConfig() {
  const token = process.env.WHATSAPP_TOKEN, phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID, owner = process.env.OWNER_WHATSAPP?.replace(/\D/g, "");
  return { live: !!(token && phoneId && owner), token, phoneId, owner, template: process.env.WHATSAPP_TEMPLATE, appSecret: process.env.WHATSAPP_APP_SECRET, verifyToken: process.env.WHATSAPP_VERIFY_TOKEN };
}

const inr = (v: number) => "₹" + Math.round(v).toLocaleString("en-IN");
const machine = (id: string) => id.toUpperCase();

export function alertText(wo: AlertWO) {
  return [
    `🔶 Karkhana · ${machine(wo.machineId)} needs attention`,
    `${wo.fault.replace(/^Possible /, "")}.`,
    `Repair in the planned window (${wo.window}): ${inr(wo.costPlanned)}.`,
    `If it breaks down instead: about ${inr(wo.breakdown)}.`,
    `Work order ${wo.id}. Reply Approve, Defer or Reject.`,
  ].join("\n");
}

async function post(body: unknown) {
  const c = waConfig();
  const r = await fetch(`${GRAPH}/${c.phoneId}/messages`, { method: "POST", headers: { authorization: `Bearer ${c.token}`, "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = (await r.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message: string } };
  if (!r.ok) throw new Error(j.error?.message ?? `WhatsApp API ${r.status}`);
  return j.messages?.[0]?.id ?? null;
}

/** Sends the approval request to the owner. Returns the WhatsApp message id. */
export async function sendApproval(wo: AlertWO) {
  const c = waConfig();
  if (c.template) {
    return post({
      messaging_product: "whatsapp",
      to: c.owner,
      type: "template",
      template: {
        name: c.template,
        language: { code: "en" },
        components: [
          { type: "body", parameters: [machine(wo.machineId), wo.fault.replace(/^Possible /, ""), inr(wo.costPlanned), inr(wo.breakdown), wo.window, wo.id].map((text) => ({ type: "text", text })) },
          ...["approve", "defer", "reject"].map((a, i) => ({ type: "button", sub_type: "quick_reply", index: String(i), parameters: [{ type: "payload", payload: `${a}:${wo.id}` }] })),
        ],
      },
    });
  }
  return post({
    messaging_product: "whatsapp",
    to: c.owner,
    type: "interactive",
    interactive: {
      type: "button",
      body: { text: alertText(wo) },
      footer: { text: "Nothing is ordered without your approval" },
      action: {
        buttons: [
          { type: "reply", reply: { id: `approve:${wo.id}`, title: "Approve" } },
          { type: "reply", reply: { id: `defer:${wo.id}`, title: "Defer 1 week" } },
          { type: "reply", reply: { id: `reject:${wo.id}`, title: "Reject" } },
        ],
      },
    },
  });
}

export async function sendText(to: string, text: string) {
  return post({ messaging_product: "whatsapp", to, type: "text", text: { body: text } });
}

/** Meta signs webhook bodies with the app secret: X-Hub-Signature-256: sha256=<hex>. */
export function signatureOk(raw: string, header: string | null) {
  const c = waConfig();
  if (!c.appSecret) return false;
  const want = "sha256=" + createHmac("sha256", c.appSecret).update(raw).digest("hex");
  const got = header ?? "";
  return want.length === got.length && timingSafeEqual(Buffer.from(want), Buffer.from(got));
}

/** Pulls the owner's button tap out of a webhook payload. */
export function parseReply(payload: unknown): { from: string; action: "approve" | "defer" | "reject"; woId: string } | null {
  type Msg = { from?: string; interactive?: { button_reply?: { id?: string } }; button?: { payload?: string } };
  const msg = (payload as { entry?: { changes?: { value?: { messages?: Msg[] } }[] }[] })?.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
  const id = msg?.interactive?.button_reply?.id ?? msg?.button?.payload;
  if (!msg?.from || !id) return null;
  const [action, woId] = id.split(":");
  if (!["approve", "defer", "reject"].includes(action) || !woId) return null;
  return { from: msg.from, action: action as "approve" | "defer" | "reject", woId };
}
