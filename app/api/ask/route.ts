import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { answerOffline } from "@/lib/assistant/offline";

/*
  POST /api/ask  { question, facts: [{id, text, href}], history? }

  "Ask your plant". The model sees only the facts the engine computed for this plant and must cite
  them as [F3]. It can explain and suggest, never act: approvals and purchases stay with the owner.

  With Anthropic credentials on the server (ANTHROPIC_API_KEY, or any credential the SDK resolves)
  the answer comes from Claude Opus 5.5. Without them, the same facts are answered by a
  deterministic matcher in lib/assistant/offline.ts, and the response says which one answered.
*/

export const maxDuration = 60;

const FactZ = z.object({ id: z.string().max(8), text: z.string().max(1200), href: z.string().max(120) });
const BodyZ = z.object({
  question: z.string().min(1).max(600),
  facts: z.array(FactZ).min(1).max(60),
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(3000) })).max(8).optional(),
});

const SYSTEM = `You are Karkhana's plant assistant for a small Indian CNC machine shop. You answer questions from the owner, the shift supervisor or the maintenance technician (mistri).

Rules:
- Use only the numbered facts in the user's message. They come from the plant's own diagnosis, decision and energy engines. Do not add numbers, causes or prices that are not in them.
- Cite every claim with the fact id in square brackets, like [F2]. A sentence may cite more than one fact.
- If the facts do not answer the question, say so plainly and point to the page that would help.
- Reply in the language of the question: Hindi (Devanagari) if the question is in Hindi or Hinglish, otherwise English. Keep rupee amounts in Indian format (₹1,29,900).
- Be brief: two to five short sentences, or a short list when steps are asked for. Plain words a shop owner uses; explain any technical term in a few words.
- You can explain and recommend. You cannot approve repairs, order parts or stop machines; say that the owner approves on the repair screen or on WhatsApp.`;

export async function POST(req: Request) {
  const p = BodyZ.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Ask a question" }, { status: 400 });
  const { question, facts, history = [] } = p.data;
  const factBlock = facts.map((f) => `[${f.id}] ${f.text}`).join("\n");

  let client: Anthropic | null = null;
  try {
    client = new Anthropic();
  } catch {
    client = null; // no credentials on this server
  }
  if (!client) return NextResponse.json({ ...answerOffline(question, facts), mode: "offline" });

  const messages: Anthropic.Beta.BetaMessageParam[] = [
    ...history.map((h) => ({ role: h.role, content: h.text }) as Anthropic.Beta.BetaMessageParam),
    { role: "user", content: `Plant facts (the only source you may use):\n${factBlock}\n\nQuestion: ${question}` },
  ];
  try {
    const res = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low" },
      system: SYSTEM,
      messages,
    });
    if (res.stop_reason === "refusal") return NextResponse.json({ ...answerOffline(question, facts), mode: "offline", note: "The model declined; answered from the engine facts instead." });
    const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim();
    const cited = [...new Set([...text.matchAll(/\[(F\d+)\]/g)].map((m) => m[1]))].filter((id) => facts.some((f) => f.id === id));
    return NextResponse.json({ answer: text, cited, mode: "claude", model: res.model });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return NextResponse.json({ ...answerOffline(question, facts), mode: "offline", note: "The server's Anthropic credential was rejected; answered from the engine facts." });
    if (e instanceof Anthropic.RateLimitError) return NextResponse.json({ ...answerOffline(question, facts), mode: "offline", note: "Rate limited; answered from the engine facts." });
    if (e instanceof Anthropic.APIError) return NextResponse.json({ ...answerOffline(question, facts), mode: "offline", note: `Model unavailable (${e.status}); answered from the engine facts.` });
    const noCredential = e instanceof Anthropic.AnthropicError && /api ?key|auth/i.test((e as Error).message);
    return NextResponse.json({ ...answerOffline(question, facts), mode: "offline", note: noCredential ? "No model credential on this server; set ANTHROPIC_API_KEY to use Claude." : "Model unreachable; answered from the engine facts." });
  }
}
