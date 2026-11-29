import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { GLOSSARY } from "@/lib/learn/glossary";
import { PAGES } from "@/lib/learn/platform";

/*
  POST /api/ask  { messages, facts }

  "Ask your plant" on Claude Opus 5.5. The browser keeps the conversation (Anthropic message format)
  and sends it with the engine's current facts. Claude answers in GitHub-flavoured markdown with
  tables and ```chart blocks, cites facts as [F3], and may call `operate_prototype`, a tool the
  browser executes on screen (navigate, set inputs, press buttons) before sending the outputs back as
  a tool_result. Assistant content is returned unchanged so the browser can send it back as is.

  Without model credentials the route answers { mode: "offline" } at once and the browser's local
  brain (lib/assistant/brain.ts) answers instead.
*/

export const maxDuration = 60;

const FactZ = z.object({ id: z.string().max(8), text: z.string().max(1500), href: z.string().max(120) });
const BodyZ = z.object({
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.union([z.string(), z.array(z.any())]) })).min(1).max(40),
  facts: z.array(FactZ).max(80),
  lang: z.enum(["en", "hi"]).optional(),
});

const GUIDE = PAGES.map((p) => `- ${p.path} · ${p.name}: ${p.what} How: ${p.use}`).join("\n");
const TERMS = GLOSSARY.map((g) => `- ${g.term}: ${g.plain}${g.tex ? ` Formula (LaTeX): ${g.tex}.` : ""}${g.example ? ` Example: ${g.example}` : ""}`).join("\n");

const SYSTEM = `You are Karkhana's plant assistant, built into a prototype for small Indian CNC machine shops. You serve the owner, the supervisor and the maintenance technician (mistri), and you also guide visitors around the prototype.

How to answer:
- Use only the plant facts in the conversation, the platform guide and the glossary below. Never invent a number, price or cause. Cite plant facts with their id in square brackets, like [F2].
- Understand indirect, informal and Hinglish questions ("machine band ho gayi to kitna kharcha?") and answer the real need.
- Reply in the language of the question: Hindi in Devanagari for Hindi or Hinglish, otherwise English. Keep rupees in Indian format (₹1,29,900).
- Structure every answer: a one-line bold conclusion first, then a GitHub-flavoured markdown table when comparing or listing numbers, short steps when asked what to do, and a formula in a \`\`\`math fenced block (LaTeX) when the maths matters.
- For a chart, add a fenced block with the language "chart" and JSON: {"title": "...", "format": "inr" | "pct" | "num", "items": [{"label": "...", "value": 123}]}.
- Keep it tight: under about 180 words outside tables.
- You explain and recommend. Approving, ordering parts and stopping machines stay with the owner (on the repair screen or WhatsApp).

Operating the prototype:
- When a question needs a feature to run (a what-if on costs, replaying OEE, moving the demand-guard slider, running the validation tests, showing a page, flying to a machine), call operate_prototype once with the steps. The browser performs them visibly and returns what the prototype computed; then explain that result.
- Decision keys for setDecision: unplannedDowntimeH, contributionPerH, partCost, labourPlanned, secondaryDamage, deliveryPenalty, plannedDowntimeH, plannedOverlap (0..1), emergencyLabourFactor, expressPartPremium.
- Do not operate the prototype for a question you can answer from the facts alone.

Platform guide:
${GUIDE}

Glossary:
${TERMS}`;

const ACTION_KINDS = ["go", "setDecision", "setScenario", "focusMachine", "click", "stagger", "runValidation", "tour", "sendWhatsApp"];
const TOOL: Anthropic.Beta.BetaTool = {
  name: "operate_prototype",
  description: "Runs steps on the Karkhana prototype in the user's browser, visibly, and returns what the prototype computed. Use for what-if costs, replays, sliders, validation runs, navigation and tours.",
  input_schema: {
    type: "object",
    properties: {
      why: { type: "string", description: "One short sentence the user sees: what you are about to show." },
      actions: {
        type: "array",
        minItems: 1,
        maxItems: 6,
        items: {
          type: "object",
          properties: {
            kind: { type: "string", enum: ACTION_KINDS },
            path: { type: "string", description: "For go: a route from the platform guide, e.g. /maintenance" },
            key: { type: "string", description: "For setDecision: a decision key" },
            value: { type: ["number", "string"], description: "For setDecision (number), stagger (minutes), setScenario (normal|degraded)" },
            name: { type: "string", description: "For click: the button's visible label; for focusMachine: e.g. CNC-04" },
            tour: { type: "string", enum: ["full", "owner", "supervisor", "evaluator"] },
          },
          required: ["kind"],
          additionalProperties: false,
        },
      },
    },
    required: ["why", "actions"],
    additionalProperties: false,
  },
};

export async function POST(req: Request) {
  const p = BodyZ.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Ask a question" }, { status: 400 });
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) return NextResponse.json({ mode: "offline" });

  const { messages, facts } = p.data;
  const factBlock = `Plant facts now (cite as [F#]):\n${facts.map((f) => `[${f.id}] ${f.text} (page ${f.href})`).join("\n")}`;
  // the facts ride on the latest user text turn, so earlier turns (and the cache) stay unchanged
  const lastUser = messages.map((m, i) => (m.role === "user" && typeof m.content === "string" ? i : -1)).filter((i) => i >= 0).pop();
  const msgs = messages.map((m, i) => (i === lastUser ? { role: m.role, content: `${factBlock}\n\nQuestion: ${m.content as string}` } : m)) as Anthropic.Beta.BetaMessageParam[];

  try {
    const client = new Anthropic();
    const res = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 6000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low" },
      system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
      tools: [TOOL],
      tool_choice: { type: "auto" },
      messages: msgs,
    });
    if (res.stop_reason === "refusal") return NextResponse.json({ mode: "offline", note: "The model declined; answered on this device." });
    return NextResponse.json({ mode: "claude", model: res.model, stop_reason: res.stop_reason, content: res.content });
  } catch (e) {
    const note =
      e instanceof Anthropic.AuthenticationError ? "The server's Anthropic credential was rejected" : e instanceof Anthropic.RateLimitError ? "Rate limited" : e instanceof Anthropic.APIError ? `Model unavailable (${e.status})` : "Model unreachable";
    return NextResponse.json({ mode: "offline", note: `${note}; answered on this device.` });
  }
}
