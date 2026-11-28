"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ChatCircleText, X, PaperPlaneRight, Microphone, Sparkle, Database } from "@phosphor-icons/react";
import { usePlantFacts, type Fact } from "@/lib/assistant/facts";

type Msg = { role: "user" | "assistant"; text: string; cited?: string[]; mode?: string; note?: string };

const SUGGEST = {
  en: ["Why is CNC-04 orange?", "What does waiting a week cost?", "What should the mistri check first?", "Where is the energy bill going?"],
  hi: ["CNC-04 पर टैग क्यों लगा है?", "इंतज़ार करने में कितना खर्च होगा?", "मिस्त्री पहले क्या जाँचे?", "बिजली का बिल कहाँ जा रहा है?"],
};

export const openAsk = () => window.dispatchEvent(new Event("karkhana:ask"));

/** "Ask your plant": answers grounded only on engine facts, each claim linked to its source. */
export function AskPanel() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [lang, setLang] = useState<"en" | "hi">("en");
  const [q, setQ] = useState("");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const facts = usePlantFacts();
  const byId = Object.fromEntries(facts.map((f) => [f.id, f])) as Record<string, Fact>;

  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener("karkhana:ask", on);
    return () => window.removeEventListener("karkhana:ask", on);
  }, []);
  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [msgs, busy]);

  const ask = async (question: string) => {
    const text = question.trim();
    if (!text || busy) return;
    const history = msgs.slice(-6).map((m) => ({ role: m.role, text: m.text }));
    setMsgs((m) => [...m, { role: "user", text }]);
    setQ("");
    setBusy(true);
    try {
      const r = await fetch("/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question: text, facts, history }) });
      const j = await r.json();
      setMsgs((m) => [...m, r.ok ? { role: "assistant", text: j.answer, cited: j.cited, mode: j.mode, note: j.note } : { role: "assistant", text: j.error ?? "Something went wrong.", mode: "error" }]);
    } catch {
      setMsgs((m) => [...m, { role: "assistant", text: "Could not reach the server.", mode: "error" }]);
    } finally {
      setBusy(false);
    }
  };

  const listen = () => {
    type Rec = { lang: string; interimResults: boolean; onresult: (e: { results: { 0: { transcript: string } }[] }) => void; onend: () => void; start: () => void };
    const W = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
    const SR = W.SpeechRecognition ?? W.webkitSpeechRecognition;
    if (!SR) return;
    const rec = new SR();
    rec.lang = lang === "hi" ? "hi-IN" : "en-IN";
    rec.interimResults = false;
    rec.onresult = (e) => {
      const t = e.results[0][0].transcript;
      setQ(t);
      void ask(t);
    };
    rec.onend = () => setListening(false);
    setListening(true);
    rec.start();
  };

  const render = (m: Msg) =>
    m.text.split(/(\[F\d+\])/g).map((part, i) => {
      const id = part.match(/^\[(F\d+)\]$/)?.[1];
      if (!id || !byId[id]) return <span key={i}>{part}</span>;
      return (
        <Link key={i} href={byId[id].href} title={byId[id].text} className="mx-0.5 inline-flex h-[18px] items-center rounded-full bg-brass/20 px-1.5 align-middle font-mono text-[10.5px] text-brass hover:bg-brass/30">
          {id}
        </Link>
      );
    });

  if (path === "/") return null;
  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          initial={{ x: 40, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 40, opacity: 0 }}
          transition={{ duration: 0.25, ease: [0.2, 0, 0, 1] }}
          className="fixed bottom-3 right-3 top-[64px] z-[90] flex w-[min(440px,calc(100vw-24px))] flex-col overflow-hidden rounded-[18px] border border-white/10 bg-[#0e1213]/97 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)] backdrop-blur-md"
          aria-label="Ask your plant"
        >
          <header className="flex items-center gap-2 border-b border-white/[0.08] px-4 py-3">
            <ChatCircleText size={20} className="text-brass" />
            <div className="flex-1">
              <div className="font-headline text-[16px] font-semibold text-fg">{lang === "hi" ? "अपने प्लांट से पूछिए" : "Ask your plant"}</div>
              <div className="font-mono text-[10.5px] text-fg-faint">Grounded on {facts.length} engine facts · cites every claim</div>
            </div>
            <div className="inline-flex rounded-full border border-white/10 p-0.5">
              {(["en", "hi"] as const).map((l) => (
                <button key={l} type="button" onClick={() => setLang(l)} aria-pressed={lang === l} className={`h-7 rounded-full px-2.5 text-[12px] ${lang === l ? "bg-paper text-ink" : "text-fg-dim"}`}>
                  {l === "en" ? "EN" : "हिं"}
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setOpen(false)} className="grid h-8 w-8 place-items-center rounded-full text-fg-dim hover:bg-white/[0.07] hover:text-fg" aria-label="Close">
              <X size={16} />
            </button>
          </header>

          <div ref={scroller} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
            {!msgs.length && (
              <div>
                <p className="text-[13.5px] leading-relaxed text-fg-dim">
                  {lang === "hi" ? "यह केवल इंजन के आँकड़ों से जवाब देता है और हर बात का स्रोत दिखाता है। मंज़ूरी और ख़रीद मालिक ही करते हैं।" : "It answers only from the engine's numbers for this plant and links every claim to its source. It explains and suggests; the owner still approves."}
                </p>
                <div className="mt-3 flex flex-col gap-2">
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
                <div key={i} className="max-w-[94%]">
                  <div className="whitespace-pre-line rounded-[12px] rounded-bl-[3px] border border-white/[0.08] bg-white/[0.04] px-3 py-2.5 text-[14px] leading-relaxed text-fg">{render(m)}</div>
                  <div className="mt-1 flex items-center gap-1.5 font-mono text-[10.5px] text-fg-faint">
                    {m.mode === "claude" ? <Sparkle size={11} className="text-brass" /> : <Database size={11} />}
                    {m.mode === "claude" ? "Claude Opus 5.5 · answers only from cited facts" : m.mode === "offline" ? "Answered from engine facts (no model on this server)" : "Error"}
                    {m.note ? ` · ${m.note}` : ""}
                  </div>
                </div>
              ),
            )}
            {busy && <div className="h-9 w-24 animate-pulse rounded-[12px] bg-white/[0.05]" />}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void ask(q);
            }}
            className="flex items-center gap-2 border-t border-white/[0.08] p-3"
          >
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={lang === "hi" ? "हिंदी या अंग्रेज़ी में पूछिए…" : "Ask in English or Hindi…"} className="h-10 flex-1 rounded-full border border-white/10 bg-black/30 px-4 text-[14px] text-fg outline-none focus:border-brass" />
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
