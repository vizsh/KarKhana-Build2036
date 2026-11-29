"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { z } from "zod";
import clsx from "clsx";
import { ChatCircleText, X, PaperPlaneRight, Microphone, Sparkle, Cpu, Play, CircleNotch, ArrowSquareOut, Trash } from "@phosphor-icons/react";
import { usePlantContext, type Fact } from "@/lib/assistant/facts";
import { answer, type Action, type Block, type Memory } from "@/lib/assistant/brain";
import { runActions, useCopilot } from "@/lib/assistant/copilot";
import { inr } from "@/lib/engine/decision";
import { Tex } from "@/components/learn/Tex";

type Msg = { role: "user"; text: string } | { role: "assistant"; blocks: Block[]; mode: "claude" | "local"; note?: string; result?: boolean };

const SUGGEST = {
  en: ["Why is CNC-04 orange?", "What if it's down for 72 hours?", "Machine band ho gayi to kitna kharcha hoga?", "What does kurtosis actually mean?", "Show me how restarting machines raises my bill", "How sure are you? Run the tests", "Where do I approve a repair?", "Give me today's plant status"],
  hi: ["CNC-04 पर टैग क्यों लगा है?", "अगर मशीन 72 घंटे बंद रहे तो?", "टूटने तक इंतज़ार किया तो कितना खर्च?", "OEE का मतलब क्या है?", "बिजली का बिल कैसे घटेगा?", "आज प्लांट की स्थिति बताइए"],
};

export const openAsk = (q?: string) => window.dispatchEvent(new CustomEvent("karkhana:ask", { detail: { q } }));

/* ---------------- block renderers ---------------- */

const fmt = (v: number, f: "inr" | "pct" | "num") => (f === "inr" ? inr(v) : f === "pct" ? `${Math.round(v * 100)}%` : v.toLocaleString("en-IN"));

function Bars({ b }: { b: Extract<Block, { type: "bars" }> }) {
  const max = Math.max(...b.items.map((i) => i.value), 1e-9);
  return (
    <div className="rounded-[10px] border border-white/[0.08] bg-black/25 p-3">
      <div className="mb-2 font-mono text-[10.5px] uppercase tracking-[0.08em] text-fg-faint">{b.title}</div>
      <div className="space-y-1.5">
        {b.items.map((i) => (
          <div key={i.label} className="flex items-center gap-2 text-[12.5px]">
            <span className="w-24 shrink-0 truncate text-fg-dim">{i.label}</span>
            <div className="h-4 flex-1 rounded-[3px] bg-white/[0.05]">
              <motion.div initial={{ width: 0 }} animate={{ width: `${(i.value / max) * 100}%` }} transition={{ duration: 0.7, ease: [0.2, 0, 0, 1] }} className="h-full rounded-[3px]" style={{ background: i.color ?? "#c9a55a" }} />
            </div>
            <span className="w-20 shrink-0 text-right font-mono text-fg">{fmt(i.value, b.format)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Ladder({ s, tag }: { s: number; tag: string }) {
  return (
    <div className="rounded-[10px] border border-white/[0.08] bg-black/25 p-3">
      <div className="mb-2 flex justify-between font-mono text-[10.5px] uppercase tracking-[0.08em] text-fg-faint">
        <span>Evidence strength</span>
        <span className="text-fg">
          {s.toFixed(2)} → {tag.toUpperCase()}
        </span>
      </div>
      <div className="relative h-3 rounded-full bg-gradient-to-r from-[#2f8a57] via-[#d99a2b] to-[#e0573b]">
        {[0.4, 0.72, 0.85].map((v) => (
          <span key={v} className="absolute top-0 h-full w-px bg-black/60" style={{ left: `${v * 100}%` }} />
        ))}
        <motion.span initial={{ left: "0%" }} animate={{ left: `${Math.min(100, s * 100)}%` }} transition={{ duration: 0.8 }} className="absolute -top-1 h-5 w-[3px] -translate-x-1/2 rounded bg-white" />
      </div>
      <div className="mt-1 grid grid-cols-4 font-mono text-[10px] text-fg-faint">
        <span>OK</span>
        <span className="text-center">INSPECT 0.40</span>
        <span className="text-center">ATTENTION 0.72</span>
        <span className="text-right">STOP 0.85+60°C</span>
      </div>
    </div>
  );
}

function Md({ md, byId }: { md: string; byId: Record<string, Fact> }) {
  // fact citations become links
  const withCites = md.replace(/\[(F\d+)\]/g, (m, id) => (byId[id] ? `[${id}](${byId[id].href} "${byId[id].text.replace(/"/g, "'").slice(0, 180)}")` : m));
  return (
    <div className="kk-md text-[14px] leading-relaxed text-fg">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          table: (p) => (
            <div className="my-2 overflow-x-auto rounded-[10px] border border-white/[0.08]">
              <table className="w-full border-collapse text-[12.5px]" {...p} />
            </div>
          ),
          th: (p) => <th className="bg-white/[0.06] px-2.5 py-1.5 text-left font-mono text-[10.5px] font-semibold uppercase tracking-[0.06em] text-fg-dim" {...p} />,
          td: (p) => <td className="border-t border-white/[0.06] px-2.5 py-1.5 align-top" {...p} />,
          a: ({ href, children, title }) =>
            /^F\d+$/.test(String(children)) ? (
              <Link href={href ?? "#"} title={title} className="mx-0.5 inline-flex h-[18px] items-center rounded-full bg-brass/20 px-1.5 align-middle font-mono text-[10.5px] text-brass no-underline hover:bg-brass/30">
                {children}
              </Link>
            ) : (
              <Link href={href ?? "#"} className="text-brass underline-offset-2 hover:underline">
                {children}
              </Link>
            ),
          ul: (p) => <ul className="my-1.5 list-disc space-y-1 pl-5" {...p} />,
          ol: (p) => <ol className="my-1.5 list-decimal space-y-1 pl-5" {...p} />,
          h3: (p) => <h3 className="mb-1 mt-2 font-headline text-[15.5px] font-semibold text-fg" {...p} />,
          blockquote: (p) => <blockquote className="my-2 border-l-2 border-brass/60 pl-3 text-fg-dim" {...p} />,
          p: (p) => <p className="my-1.5" {...p} />,
          code: ({ className, children }) => {
            const lang = /language-(\w+)/.exec(className ?? "")?.[1];
            const src = String(children).trim();
            if (lang === "chart") {
              try {
                const j = JSON.parse(src);
                return <Bars b={{ type: "bars", title: j.title ?? "", format: j.format ?? "num", items: j.items ?? [] }} />;
              } catch {
                return null;
              }
            }
            if (lang === "math" || lang === "latex") return <Tex tex={src} block />;
            return <code className="rounded bg-white/[0.07] px-1 py-0.5 font-mono text-[12.5px]">{children}</code>;
          },
          pre: ({ children }) => <div className="my-2">{children}</div>,
        }}
      >
        {withCites}
      </ReactMarkdown>
    </div>
  );
}

function Blocks({ blocks, byId, onRun, busy }: { blocks: Block[]; byId: Record<string, Fact>; onRun: (a: Action[]) => void; busy: boolean }) {
  return (
    <div className="space-y-2.5">
      {blocks.map((b, i) => {
        switch (b.type) {
          case "md":
            return <Md key={i} md={b.md} byId={byId} />;
          case "table":
            return (
              <div key={i}>
                {b.title && <div className="mb-1 font-mono text-[10.5px] uppercase tracking-[0.08em] text-fg-faint">{b.title}</div>}
                <Md md={[`| ${b.columns.join(" | ")} |`, `| ${b.columns.map((_, j) => (b.align?.[j] === "r" ? "---:" : "---")).join(" | ")} |`, ...b.rows.map((r) => `| ${r.map((c) => c.replace(/\|/g, "/")).join(" | ")} |`)].join("\n")} byId={byId} />
              </div>
            );
          case "bars":
            return <Bars key={i} b={b} />;
          case "ladder":
            return <Ladder key={i} s={b.strength} tag={b.tag} />;
          case "formula":
            return (
              <div key={i} className="rounded-[10px] border border-white/[0.08] bg-black/25 px-3 py-2 text-fg">
                <Tex tex={b.tex} block />
                {b.caption && <div className="mt-1 text-[12px] text-fg-faint">{b.caption}</div>}
              </div>
            );
          case "steps":
            return (
              <div key={i} className="rounded-[10px] border border-white/[0.08] bg-black/25 p-3">
                <div className="mb-1.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-fg-faint">{b.title}</div>
                <ol className="space-y-1.5">
                  {b.items.map((s, j) => (
                    <li key={j} className="flex gap-2 text-[13.5px]">
                      <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brass/20 font-mono text-[11px] text-brass">{j + 1}</span>
                      <div className="min-w-0 flex-1">
                        <Md md={s} byId={byId} />
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            );
          case "facts":
            return b.ids.length ? (
              <div key={i} className="flex flex-wrap items-center gap-1 font-mono text-[10.5px] text-fg-faint">
                Sources:
                {b.ids.map((id) =>
                  byId[id] ? (
                    <Link key={id} href={byId[id].href} title={byId[id].text} className="rounded-full bg-brass/15 px-1.5 py-0.5 text-brass hover:bg-brass/25">
                      {id}
                    </Link>
                  ) : null,
                )}
              </div>
            ) : null;
          case "links":
            return (
              <div key={i} className="flex flex-wrap gap-1.5">
                {b.items.map((l) => (
                  <Link key={l.href + l.label} href={l.href} className="inline-flex items-center gap-1 rounded-full border border-white/10 px-2.5 py-1 text-[12px] text-fg-dim hover:text-fg">
                    {l.label} <ArrowSquareOut size={11} />
                  </Link>
                ))}
              </div>
            );
          case "actions":
            return b.actions.length ? (
              <button key={i} type="button" disabled={busy} onClick={() => onRun(b.actions)} className="inline-flex items-center gap-2 rounded-full border border-brass/50 bg-brass/10 px-3 py-1.5 text-[12.5px] font-medium text-fg hover:bg-brass/20 disabled:opacity-50">
                <Play size={12} weight="fill" className="text-brass" /> {b.title} <span className="font-mono text-[10.5px] text-fg-faint">· on screen</span>
              </button>
            ) : null;
        }
      })}
    </div>
  );
}

/* ---------------- Claude tool input → actions ---------------- */

const KEYS = ["unplannedDowntimeH", "contributionPerH", "partCost", "labourPlanned", "secondaryDamage", "deliveryPenalty", "plannedDowntimeH", "plannedOverlap", "emergencyLabourFactor", "expressPartPremium"] as const;
const RawZ = z.object({ kind: z.string(), path: z.string().optional(), key: z.string().optional(), value: z.union([z.number(), z.string()]).optional(), name: z.string().optional(), tour: z.string().optional() });
function toActions(input: unknown): Action[] {
  const p = z.object({ actions: z.array(RawZ).max(6) }).safeParse(input);
  if (!p.success) return [];
  const out: Action[] = [];
  for (const a of p.data.actions) {
    if (a.kind === "go" && a.path?.startsWith("/")) out.push({ kind: "go", path: a.path });
    else if (a.kind === "setDecision" && KEYS.includes(a.key as (typeof KEYS)[number]) && Number.isFinite(Number(a.value))) out.push({ kind: "setDecision", key: a.key as (typeof KEYS)[number], value: Number(a.value) });
    else if (a.kind === "setScenario" && (a.value === "normal" || a.value === "degraded")) out.push({ kind: "setScenario", value: a.value });
    else if (a.kind === "focusMachine" && a.name) out.push({ kind: "focusMachine", name: a.name });
    else if (a.kind === "click" && a.name) out.push({ kind: "click", name: a.name });
    else if (a.kind === "stagger" && Number.isFinite(Number(a.value))) out.push({ kind: "stagger", value: Math.max(0, Math.min(10, Number(a.value))) });
    else if (a.kind === "runValidation") out.push({ kind: "runValidation" });
    else if (a.kind === "tour" && ["full", "owner", "supervisor", "evaluator"].includes(a.tour ?? "")) out.push({ kind: "tour", tour: a.tour as "full" });
    else if (a.kind === "sendWhatsApp") out.push({ kind: "sendWhatsApp" });
  }
  return out;
}

/* ---------------- panel ---------------- */

type ApiBlock = { type: string; text?: string; id?: string; name?: string; input?: unknown };

/** "Ask your plant": a guide, an analyst and a pair of hands on the prototype. */
export function AskPanel() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [lang, setLang] = useState<"en" | "hi">("en");
  const [q, setQ] = useState("");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const mem = useRef<Memory>({});
  const claude = useRef<{ role: "user" | "assistant"; content: unknown }[]>([]);
  const ctx = usePlantContext();
  const ctxRef = useRef(ctx);
  const { running, steps, step } = useCopilot();
  const byId = Object.fromEntries(ctx.facts.map((f) => [f.id, f])) as Record<string, Fact>;

  useEffect(() => {
    ctxRef.current = ctx;
  }, [ctx]);
  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [msgs, busy]);

  const push = (m: Msg) => setMsgs((x) => [...x, m]);

  const execute = useCallback(async (actions: Action[]) => {
    if (!actions.length) return null;
    const out = await runActions(actions);
    if (out.blocks.length) push({ role: "assistant", mode: "local", result: true, blocks: [{ type: "md", md: `**Result from the prototype** · ${out.done.length} step${out.done.length === 1 ? "" : "s"} done on screen` }, ...out.blocks] });
    return out;
  }, []);

  const ask = useCallback(
    async (question: string) => {
      const text = question.trim();
      if (!text || busy) return;
      setQ("");
      push({ role: "user", text });
      setBusy(true);
      try {
        claude.current.push({ role: "user", content: text });
        let mode: "claude" | "offline" = "offline";
        let note: string | undefined;
        for (let turn = 0; turn < 3; turn++) {
          const r = await fetch("/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ messages: claude.current, facts: ctxRef.current.facts, lang }) });
          const j = await r.json();
          note = j.note;
          if (j.mode !== "claude") break;
          mode = "claude";
          const content = j.content as ApiBlock[];
          claude.current.push({ role: "assistant", content });
          const textMd = content.filter((b) => b.type === "text").map((b) => b.text).join("\n\n").trim();
          const tools = content.filter((b) => b.type === "tool_use" && b.name === "operate_prototype");
          if (textMd) push({ role: "assistant", mode: "claude", blocks: [{ type: "md", md: textMd }] });
          if (j.stop_reason !== "tool_use" || !tools.length) break;
          const results = [];
          for (const t of tools) {
            const actions = toActions(t.input);
            const why = (t.input as { why?: string })?.why;
            if (why) push({ role: "assistant", mode: "claude", blocks: [{ type: "md", md: `_${why}_` }] });
            const out = actions.length ? await execute(actions) : null;
            const summary = out ? [`Done on screen: ${out.done.join("; ")}.`, ...out.blocks.filter((b) => b.type === "table").map((b) => (b.type === "table" ? `${b.title}: ${b.rows.map((r) => r.join(" ")).join("; ")}` : "")), ...out.blocks.filter((b) => b.type === "md").map((b) => (b.type === "md" ? b.md : ""))].join("\n") : "No valid steps to run.";
            results.push({ type: "tool_result", tool_use_id: t.id, content: summary });
          }
          claude.current.push({ role: "user", content: results });
        }
        if (mode === "offline") {
          // drop the unanswered turn so the model transcript stays valid if a key is added later
          claude.current.pop();
          const res = answer(text, ctxRef.current, mem.current, lang);
          mem.current = res.mem;
          push({ role: "assistant", mode: "local", note, blocks: res.answer.blocks });
          const auto = res.answer.blocks.find((b): b is Extract<Block, { type: "actions" }> => b.type === "actions" && b.auto);
          if (auto) {
            await new Promise((r) => setTimeout(r, 500));
            await execute(auto.actions);
          }
        }
      } catch {
        push({ role: "assistant", mode: "local", blocks: [{ type: "md", md: "Something went wrong reaching the server. Try again." }] });
      } finally {
        setBusy(false);
      }
    },
    [busy, lang, execute],
  );

  useEffect(() => {
    const on = (e: Event) => {
      setOpen(true);
      const d = (e as CustomEvent<{ q?: string }>).detail;
      if (d?.q) window.setTimeout(() => void ask(d.q!), 250);
    };
    window.addEventListener("karkhana:ask", on);
    return () => window.removeEventListener("karkhana:ask", on);
  }, [ask]);

  const listen = () => {
    type Rec = { lang: string; interimResults: boolean; onresult: (e: { results: { 0: { transcript: string } }[] }) => void; onend: () => void; start: () => void };
    const W = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
    const SR = W.SpeechRecognition ?? W.webkitSpeechRecognition;
    if (!SR) return;
    const rec = new SR();
    rec.lang = lang === "hi" ? "hi-IN" : "en-IN";
    rec.interimResults = false;
    rec.onresult = (e) => void ask(e.results[0][0].transcript);
    rec.onend = () => setListening(false);
    setListening(true);
    rec.start();
  };

  if (path === "/") return null;
  return (
    <AnimatePresence>
      {open && running && (
        <motion.div data-assistant key="pill" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="fixed bottom-4 right-4 z-[125] flex items-center gap-2 rounded-full border border-brass/40 bg-[#0e1213]/95 px-4 py-2.5 text-[13px] text-fg shadow-xl">
          <CircleNotch size={15} className="animate-spin text-brass" /> {steps[step] ?? "Working…"}
        </motion.div>
      )}
      {open && !running && (
        <motion.aside
          data-assistant
          key="panel"
          initial={{ x: 40, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 40, opacity: 0 }}
          transition={{ duration: 0.25, ease: [0.2, 0, 0, 1] }}
          className="fixed bottom-3 right-3 top-[64px] z-[90] flex w-[min(540px,calc(100vw-24px))] flex-col overflow-hidden rounded-[18px] border border-white/10 bg-[#0e1213]/97 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)] backdrop-blur-md"
          aria-label="Ask your plant"
        >
          <header className="flex items-center gap-2 border-b border-white/[0.08] px-4 py-3">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-brass/15">
              <ChatCircleText size={18} className="text-brass" />
            </span>
            <div className="flex-1">
              <div className="font-headline text-[16px] font-semibold text-fg">{lang === "hi" ? "अपने प्लांट से पूछिए" : "Ask your plant"}</div>
              <div className="font-mono text-[10.5px] text-fg-faint">Guide · analyst · runs features on screen · {ctx.facts.length} live facts</div>
            </div>
            <div className="inline-flex rounded-full border border-white/10 p-0.5">
              {(["en", "hi"] as const).map((l) => (
                <button key={l} type="button" onClick={() => setLang(l)} aria-pressed={lang === l} className={`h-7 rounded-full px-2.5 text-[12px] ${lang === l ? "bg-paper text-ink" : "text-fg-dim"}`}>
                  {l === "en" ? "EN" : "हिं"}
                </button>
              ))}
            </div>
            {msgs.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMsgs([]);
                  mem.current = {};
                  claude.current = [];
                }}
                className="grid h-8 w-8 place-items-center rounded-full text-fg-dim hover:bg-white/[0.07] hover:text-fg"
                aria-label="Clear the conversation"
              >
                <Trash size={15} />
              </button>
            )}
            <button type="button" onClick={() => setOpen(false)} className="grid h-8 w-8 place-items-center rounded-full text-fg-dim hover:bg-white/[0.07] hover:text-fg" aria-label="Close">
              <X size={16} />
            </button>
          </header>

          <div ref={scroller} className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
            {!msgs.length && (
              <div>
                <p className="text-[13.5px] leading-relaxed text-fg-dim">
                  {lang === "hi" ? "प्लांट, प्रोटोटाइप या किसी भी शब्द के बारे में पूछिए, सीधे या घुमाकर। जहाँ ज़रूरी हो, मैं फ़ीचर स्क्रीन पर ख़ुद चलाकर नतीजा दिखाऊँगा। हर आँकड़ा इंजन से आता है।" : "Ask about the plant, the prototype or any term, directly or roundabout, in English, Hindi or Hinglish. When a question needs a feature, I run it on screen and bring the result back. Every number comes from the engine."}
                </p>
                <div className="mt-3 grid grid-cols-1 gap-1.5">
                  {SUGGEST[lang].map((s) => (
                    <button key={s} type="button" onClick={() => void ask(s)} className="rounded-[10px] border border-white/10 bg-white/[0.03] px-3 py-2 text-left text-[13.5px] text-fg hover:bg-white/[0.07]">
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {msgs.map((m, i) =>
              m.role === "user" ? (
                <div key={i} className="ml-auto max-w-[85%] rounded-[12px] rounded-br-[3px] bg-paper px-3 py-2 text-[14px] text-ink">
                  {m.text}
                </div>
              ) : (
                <div key={i} className={clsx("max-w-full", m.result && "rounded-[12px] border border-[#5fbf86]/30 bg-[#5fbf86]/[0.05] p-3")}>
                  <Blocks blocks={m.blocks} byId={byId} onRun={(a) => void execute(a)} busy={busy || running} />
                  <div className="mt-1.5 flex items-center gap-1.5 font-mono text-[10.5px] text-fg-faint">
                    {m.mode === "claude" ? <Sparkle size={11} className="text-brass" /> : <Cpu size={11} />}
                    {m.mode === "claude" ? "Claude Opus 5.5 · grounded on the engine" : m.result ? "Read back from the prototype" : "On-device engine · no data leaves the browser"}
                    {m.note ? ` · ${m.note}` : ""}
                  </div>
                </div>
              ),
            )}
            {busy && !running && (
              <div className="flex items-center gap-2 text-[12.5px] text-fg-faint">
                <CircleNotch size={14} className="animate-spin" /> Thinking with the engine…
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void ask(q);
            }}
            className="flex items-center gap-2 border-t border-white/[0.08] p-3"
          >
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={lang === "hi" ? "हिंदी, हिंग्लिश या अंग्रेज़ी में पूछिए…" : "Ask anything about the plant or the app…"} className="h-10 flex-1 rounded-full border border-white/10 bg-black/30 px-4 text-[14px] text-fg outline-none focus:border-brass" />
            <button type="button" onClick={listen} className={`grid h-10 w-10 place-items-center rounded-full border border-white/10 ${listening ? "bg-[#e0573b] text-white" : "text-fg-dim hover:text-fg"}`} aria-label="Ask by voice">
              <Microphone size={17} />
            </button>
            <button type="submit" disabled={!q.trim() || busy} className="grid h-10 w-10 place-items-center rounded-full bg-paper text-ink disabled:opacity-40" aria-label="Send">
              <PaperPlaneRight size={16} weight="fill" />
            </button>
          </form>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
