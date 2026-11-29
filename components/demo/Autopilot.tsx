"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Pause, Play, SkipForward, X, SpeakerHigh, SpeakerSlash, LinkSimple, Check } from "@phosphor-icons/react";
import { TOURS, chaptersOf, chapterLink, useDemo, type Step, type TourId } from "@/lib/demo/script";
import { useKarkhana } from "@/lib/store";
import { ensureDemoOwner } from "@/lib/session";

/** One shared player for the film's narration: neural voice clips in public/narration/{en,hi}/{chapter}.mp3. */
let voice: HTMLAudioElement | null = null;
const player = () => (voice ??= typeof Audio !== "undefined" ? new Audio() : null);
const stopVoice = () => {
  const v = player();
  if (v) {
    v.pause();
    v.removeAttribute("src");
  }
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const norm = (s: string) => s.replace(/\s+/g, " ").trim();

/** Find a control by its accessible name (aria-label or visible text). */
function findControl(name: string | RegExp): HTMLElement | null {
  const els = Array.from(document.querySelectorAll<HTMLElement>("button, a, [role=tab], [role=menuitem], label"));
  const match = (el: HTMLElement) => {
    const label = norm(el.getAttribute("aria-label") ?? el.textContent ?? "");
    return typeof name === "string" ? label === name : name.test(label);
  };
  return els.find((el) => match(el) && el.offsetParent !== null) ?? null;
}

function findRange(label: string): HTMLInputElement | null {
  const byAria = document.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`);
  if (byAria) return byAria;
  const lab = Array.from(document.querySelectorAll("label")).find((l) => norm(l.textContent ?? "").startsWith(label));
  const id = lab?.getAttribute("for");
  if (id) return document.getElementById(id) as HTMLInputElement | null;
  return lab?.parentElement?.querySelector<HTMLInputElement>("input[type=range]") ?? lab?.closest("div")?.querySelector<HTMLInputElement>("input[type=range]") ?? null;
}

/**
 * The autopilot film. Drives the real app through the story in `FILM`: navigation, a visible
 * cursor that moves to each control and clicks it, smooth scrolling, sliders, captions and
 * chapter cards. Esc exits; reduced motion keeps the captions and drops the moving cursor.
 */
export function Autopilot() {
  const router = useRouter();
  const path = usePathname();
  const reduce = !!useReducedMotion();
  const { running, paused, chapter, narrate, tour, lang, stop, setPaused, setChapter, setNarrate, setLang, start } = useDemo();
  const [copied, setCopied] = useState(false);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const [ripple, setRipple] = useState(0);
  const [caption, setCaption] = useState<{ title: string; body: string } | null>(null);
  const [card, setCard] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const pathRef = useRef(path);
  const ctl = useRef({ paused: false, skip: false, alive: false });

  useEffect(() => {
    pathRef.current = path;
  }, [path]);
  useEffect(() => {
    ctl.current.paused = paused;
    const v = player();
    if (!v || !v.src) return;
    if (paused) v.pause();
    else if (!v.ended && running) void v.play().catch(() => undefined);
  }, [paused, running]);
  useEffect(() => {
    const v = player();
    if (v) v.muted = !narrate;
  }, [narrate]);

  // ?autoplay=1 starts the film from any page
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("autoplay") === "1") {
      const t = q.get("tour");
      const opts = {
        tour: (t && t in TOURS ? t : "full") as TourId,
        chapter: Math.max(0, Number(q.get("chapter") ?? 0) || 0),
        lang: q.get("lang") === "hi" ? ("hi" as const) : ("en" as const),
        loop: q.get("loop") === "1",
      };
      const id = window.setTimeout(() => start(opts), 1200);
      return () => window.clearTimeout(id);
    }
  }, [start]);

  useEffect(() => {
    if (!running) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") stop();
      if (e.key === " " && e.target === document.body) {
        e.preventDefault();
        setPaused(!ctl.current.paused);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [running, stop, setPaused]);

  useEffect(() => {
    if (!running) {
      stopVoice();
      return;
    }
    const c = ctl.current;
    c.alive = true;
    const hold = async (ms: number) => {
      let left = ms;
      while (left > 0 && c.alive && !c.skip) {
        await sleep(100);
        if (!c.paused) left -= 100;
      }
    };
    const waitFor = async <T,>(get: () => T | null, timeout = 12000): Promise<T | null> => {
      const t0 = Date.now();
      while (Date.now() - t0 < timeout && c.alive && !c.skip) {
        const v = get();
        if (v) return v;
        await sleep(150);
      }
      return null;
    };
    const moveTo = async (el: HTMLElement) => {
      el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
      await hold(450);
      const r = el.getBoundingClientRect();
      if (!reduce) setCursor({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
      await hold(reduce ? 100 : 700);
    };
    // chapter voiceover: plays alongside the chapter's steps; the chapter ends only when it has finished
    const narrateChapter = (id: string) => {
      const v = player();
      if (!v) return;
      v.pause();
      v.src = `/narration/${useDemo.getState().lang}/${id}.mp3`;
      v.muted = !useDemo.getState().narrate;
      v.currentTime = 0;
      // autoplay can be refused before any user gesture: captions still carry the story
      void v.play().catch(() => undefined);
    };
    const voiceDone = async () => {
      const v = player();
      const t0 = Date.now();
      while (v && v.src && !v.ended && c.alive && !c.skip && Date.now() - t0 < 60000) {
        // not playing and not paused by us means playback was refused or failed
        if (v.paused && !c.paused && v.currentTime === 0 && Date.now() - t0 > 1500) break;
        await sleep(150);
      }
    };
    const run = async (s: Step) => {
      switch (s.t) {
        case "go":
          if (pathRef.current !== s.path.split("?")[0] || s.path.includes("?")) router.push(s.path);
          await waitFor(() => (pathRef.current === s.path.split("?")[0] ? true : null));
          await hold(600);
          return;
        case "wait":
          return hold(s.ms);
        case "caption": {
          const c2 = useDemo.getState().lang === "hi" && s.hi ? s.hi : { title: s.title, body: s.body };
          setCaption(c2);
          return;
        }
        case "call":
          if (s.fn === "degraded" && useKarkhana.getState().scenario !== "degraded") useKarkhana.getState().setScenario("degraded");
          // the hosted demo's owner PIN is public, so the film can approve as the owner
          if (s.fn === "owner") await ensureDemoOwner();
          return;
        case "scrollBy": {
          const from = window.scrollY;
          const to = from + s.vh * window.innerHeight;
          const t0 = performance.now();
          while (c.alive && !c.skip) {
            if (c.paused) {
              await sleep(100);
              continue;
            }
            const f = Math.min(1, (performance.now() - t0) / (reduce ? 1 : s.ms));
            const e = f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
            window.scrollTo(0, from + (to - from) * e);
            if (f >= 1) break;
            await sleep(16);
          }
          return;
        }
        case "scrollTo": {
          const el = await waitFor(() => document.querySelector<HTMLElement>(s.selector));
          el?.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
          return hold(900);
        }
        case "click": {
          const el = await waitFor(() => findControl(s.name), s.optional ? 2500 : 12000);
          if (!el) return;
          await moveTo(el);
          setRipple((r) => r + 1);
          el.click();
          return hold(300);
        }
        case "range": {
          const el = await waitFor(() => findRange(s.label));
          if (!el) return;
          await moveTo(el);
          const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
          const from = Number(el.value);
          for (let i = 1; i <= 12 && c.alive; i++) {
            setter.call(el, String(Math.round(from + ((s.value - from) * i) / 12)));
            el.dispatchEvent(new Event("input", { bubbles: true }));
            await sleep(reduce ? 0 : 60);
          }
          return;
        }
      }
    };
    void (async () => {
      await sleep(0);
      setCursor(null);
      setCaption(null);
      setCard(null);
      const list = chaptersOf(useDemo.getState().tour);
      for (let i = Math.min(useDemo.getState().chapter, list.length - 1); i < list.length && c.alive; i++) {
        const ch = list[i];
        const hi = useDemo.getState().lang === "hi";
        setChapter(i);
        c.skip = false;
        setProgress(i / list.length);
        setCard(hi ? ch.hi.title : ch.title);
        setCaption(hi ? ch.hi.caption : ch.caption);
        narrateChapter(ch.id);
        await hold(1500);
        setCard(null);
        for (const s of ch.steps) {
          if (!c.alive || c.skip) break;
          await run(s);
        }
        // let the voiceover finish before the next chapter
        if (c.alive && !c.skip) await voiceDone();
        if (c.skip) stopVoice();
        // kiosk loop: rest on the andon board, then start again
        if (i === list.length - 1 && c.alive && useDemo.getState().loop) {
          setProgress(1);
          setCaption(null);
          router.push("/andon");
          await hold(45000);
          if (useKarkhana.getState().scenario !== "degraded") useKarkhana.getState().setScenario("degraded");
          window.scrollTo(0, 0);
          i = -1;
        }
      }
      if (c.alive) {
        setProgress(1);
        const hi = useDemo.getState().lang === "hi";
        setCard(hi ? "अब आपकी बारी" : "Now it's your turn");
        setCaption(
          hi
            ? { title: "ख़ुद देखिए", body: "आपने जो भी स्क्रीन देखी, वह असली है। प्लांट खोलिए, कोई ट्विन चुनिए, या कहीं भी जाने के लिए Ctrl K दबाइए।" }
            : { title: "Explore it yourself", body: "Every screen you just saw is live. Open the plant, pick a twin, or press Ctrl K to jump anywhere." },
        );
        await hold(4000);
        stopVoice();
        stop();
      }
    })();
    return () => {
      c.alive = false;
    };
    // the film runs once per start; navigation is tracked through refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  if (!running) return null;
  const list = chaptersOf(tour);
  const ch = list[chapter];
  const copyLink = async () => {
    const url = chapterLink(window.location.origin, tour, chapter, lang);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt("Copy this link", url);
    }
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-[120]" aria-live="polite">
      {/* chapter card */}
      <AnimatePresence>
        {card && (
          <motion.div key={card} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.45 }} className="absolute inset-0 grid place-items-center bg-[#07090a]/80 backdrop-blur-sm">
            <motion.div initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.6, ease: [0.2, 0, 0, 1] }} className="px-6 text-center">
              <div className="font-mono text-[12px] uppercase tracking-[0.2em] text-brass">{lang === "hi" ? "अध्याय" : "Chapter"} {Math.min(chapter + 1, list.length)}</div>
              <div className="mt-3 font-headline text-[clamp(2.2rem,5vw,4.6rem)] font-semibold leading-[1] tracking-[-0.035em] text-fg">{card}</div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* cursor */}
      {cursor && (
        <motion.div className="absolute left-0 top-0" animate={{ x: cursor.x, y: cursor.y }} transition={{ type: "spring", stiffness: 90, damping: 18, mass: 0.9 }}>
          <AnimatePresence>
            <motion.span key={ripple} initial={{ scale: 0.2, opacity: 0.7 }} animate={{ scale: 2.4, opacity: 0 }} transition={{ duration: 0.7 }} className="absolute -left-5 -top-5 h-10 w-10 rounded-full border-2 border-paper" />
          </AnimatePresence>
          <svg width="26" height="30" viewBox="0 0 26 30" className="drop-shadow-[0_4px_10px_rgba(0,0,0,0.6)]">
            <path d="M2 2 L2 24 L8 18 L12 28 L16 26 L12 16 L21 16 Z" fill="#f4f1e8" stroke="#0b0d0e" strokeWidth="1.6" strokeLinejoin="round" />
          </svg>
        </motion.div>
      )}

      {/* caption bar */}
      {caption && (
        <div className="pointer-events-auto absolute inset-x-0 bottom-5 flex justify-center px-4">
          <motion.div key={caption.title} initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.4 }} className="w-full max-w-[780px] overflow-hidden rounded-[18px] border border-white/10 bg-[#0c0f10]/92 shadow-[0_30px_70px_-30px_rgba(0,0,0,0.9)] backdrop-blur-md">
            <div className="flex items-start gap-4 px-5 py-4">
              <div className="min-w-0 flex-1">
                <div className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-brass">
                  {TOURS[tour].label} · {chapter + 1} / {list.length} · {lang === "hi" ? ch?.hi.title : ch?.title}
                </div>
                <div className="mt-1 font-headline text-[19px] font-semibold leading-tight tracking-[-0.015em] text-fg">{caption.title}</div>
                <p className="mt-1 text-[14px] leading-snug text-fg-dim">{caption.body}</p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button type="button" onClick={() => setLang(lang === "hi" ? "en" : "hi")} className="grid h-9 min-w-9 place-items-center rounded-full px-2 font-mono text-[12px] text-fg-dim hover:bg-white/[0.07] hover:text-fg" aria-label={lang === "hi" ? "Switch the film to English" : "Switch the film to Hindi"}>
                  {lang === "hi" ? "EN" : "हिं"}
                </button>
                <button type="button" onClick={copyLink} className="grid h-9 w-9 place-items-center rounded-full text-fg-dim hover:bg-white/[0.07] hover:text-fg" aria-label="Copy a link to this chapter">
                  {copied ? <Check size={16} /> : <LinkSimple size={16} />}
                </button>
                <button type="button" onClick={() => setNarrate(!narrate)} aria-pressed={narrate} className="grid h-9 w-9 place-items-center rounded-full text-fg-dim hover:bg-white/[0.07] hover:text-fg" aria-label={narrate ? "Turn narration off" : "Turn narration on"}>
                  {narrate ? <SpeakerHigh size={16} /> : <SpeakerSlash size={16} />}
                </button>
                <button type="button" onClick={() => setPaused(!paused)} className="grid h-9 w-9 place-items-center rounded-full text-fg-dim hover:bg-white/[0.07] hover:text-fg" aria-label={paused ? "Resume the film" : "Pause the film"}>
                  {paused ? <Play size={16} weight="fill" /> : <Pause size={16} weight="fill" />}
                </button>
                <button type="button" onClick={() => {
                    ctl.current.skip = true;
                    stopVoice();
                  }} className="grid h-9 w-9 place-items-center rounded-full text-fg-dim hover:bg-white/[0.07] hover:text-fg" aria-label="Skip to the next chapter">
                  <SkipForward size={16} weight="fill" />
                </button>
                <button type="button" onClick={stop} className="grid h-9 w-9 place-items-center rounded-full text-fg-dim hover:bg-white/[0.07] hover:text-fg" aria-label="Exit the film">
                  <X size={16} />
                </button>
              </div>
            </div>
            <div className="h-1 bg-white/[0.06]">
              <motion.div className="h-full bg-paper" animate={{ width: `${progress * 100}%` }} transition={{ duration: 0.6 }} />
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
