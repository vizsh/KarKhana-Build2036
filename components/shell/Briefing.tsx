"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Play, Stop, SpeakerHigh } from "@phosphor-icons/react";
import { usePlan } from "@/lib/approval";
import { shiftBriefing, type Lang } from "@/lib/agents/briefing";

/* Wall clock for the plant-clock twin frames, read in a handler. */
const clock = () => Date.now();

/**
 * Spoken shift briefing. Sentences are written from engine and twin values and read by the
 * browser's own speech synthesis (Web Speech API), with captions that follow along.
 */
export function Briefing() {
  const { analysis, result, actionable, torn, slot } = usePlan(true);
  const [lang, setLang] = useState<Lang>("en");
  const [lines, setLines] = useState<string[]>([]);
  const [at, setAt] = useState(-1);
  const [note, setNote] = useState<string | null>(null);
  const alive = useRef(true);
  const supported = typeof window !== "undefined" && "speechSynthesis" in window;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, []);

  const stop = () => {
    window.speechSynthesis?.cancel();
    setAt(-1);
  };

  const play = () => {
    const text = shiftBriefing(lang, clock(), analysis, result, { actionable, pending: actionable && !torn, slotShort: slot.short });
    setLines(text);
    setNote(null);
    if (!supported) {
      setNote("This browser cannot speak; the briefing is shown as text.");
      return;
    }
    const synth = window.speechSynthesis;
    synth.cancel();
    const want = lang === "hi" ? "hi" : "en";
    const voices = synth.getVoices();
    const voice = voices.find((v) => v.lang.toLowerCase().startsWith(lang === "hi" ? "hi" : "en-in")) ?? voices.find((v) => v.lang.toLowerCase().startsWith(want));
    if (lang === "hi" && !voice) {
      setNote("No Hindi voice is installed on this device, so the briefing is shown as text. Most Android phones and Windows with the Hindi language pack can speak it.");
      setAt(0);
      return;
    }
    const speak = (i: number) => {
      if (!alive.current || i >= text.length) {
        setAt(-1);
        return;
      }
      setAt(i);
      const u = new SpeechSynthesisUtterance(text[i]);
      if (voice) u.voice = voice;
      u.lang = lang === "hi" ? "hi-IN" : "en-IN";
      u.rate = lang === "hi" ? 0.95 : 1;
      u.onend = () => speak(i + 1);
      u.onerror = () => setAt(-1);
      synth.speak(u);
    };
    speak(0);
  };

  const speaking = at >= 0 && !note;

  return (
    <section aria-labelledby="brief-h" className="border-b border-white/10 px-4 py-3">
      <div className="flex items-center justify-between gap-2">
        <h3 id="brief-h" className="inline-flex items-center gap-2 text-[13px] font-medium text-fg">
          <SpeakerHigh size={15} className="text-signal" /> Shift briefing
        </h3>
        <div className="flex items-center gap-1">
          <div role="group" aria-label="Briefing language" className="flex rounded-full border border-white/10 p-0.5">
            {(["en", "hi"] as const).map((l) => (
              <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)} className={clsx("h-6 rounded-full px-2.5 text-[11.5px]", lang === l ? "bg-white/15 text-fg" : "text-fg-faint hover:text-fg")}>
                {l === "en" ? "EN" : "हिं"}
              </button>
            ))}
          </div>
          <button type="button" onClick={speaking ? stop : play} className="inline-flex h-7 items-center gap-1.5 rounded-full bg-paper px-3 text-[12px] font-semibold text-ink" aria-label={speaking ? "Stop the briefing" : "Play the shift briefing"}>
            {speaking ? <Stop size={12} weight="fill" /> : <Play size={12} weight="fill" />}
            {speaking ? "Stop" : "Play"}
          </button>
        </div>
      </div>
      {lines.length > 0 && (
        <ol className={clsx("mt-2.5 flex flex-col gap-1", lang === "hi" && "font-deva")} lang={lang === "hi" ? "hi" : "en"} aria-live="polite">
          {lines.map((l, i) => (
            <li key={i} className={clsx("rounded-[6px] px-2 py-1 text-[12.5px] leading-snug transition-colors duration-300", i === at ? "bg-white/[0.08] text-fg" : at >= 0 && i < at ? "text-fg-dim" : "text-fg-faint")}>
              {l}
            </li>
          ))}
        </ol>
      )}
      {note && <p className="mt-2 text-[11.5px] leading-snug text-[#f0b544]">{note}</p>}
    </section>
  );
}
