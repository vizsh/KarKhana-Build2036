"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Sparkle, CheckCircle } from "@phosphor-icons/react";
import { useKarkhana } from "@/lib/store";
import { decide, inr } from "@/lib/engine/decision";
import { simulateShift } from "@/lib/engine/shift";
import { startDemo } from "@/lib/demo/script";
import { PAGES } from "@/lib/learn/platform";
import { DECISION_LABEL, type Action, type Block } from "@/lib/assistant/brain";
import { findControl, findRange, useCopilot, type CopilotOutput } from "@/lib/assistant/copilot";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const pageName = (path: string) => PAGES.find((p) => p.path === path.split("#")[0])?.name ?? path;

function describe(a: Action): string {
  switch (a.kind) {
    case "go": return `Opening ${pageName(a.path)}`;
    case "setDecision": return `Setting ${DECISION_LABEL[a.key]} to ${a.key.endsWith("H") ? `${a.value} h` : a.key === "plannedOverlap" ? `${Math.round(a.value * 100)}%` : a.key.endsWith("Factor") || a.key.endsWith("Premium") ? `×${a.value}` : inr(a.value)}`;
    case "setScenario": return `Switching the plant to ${a.value}`;
    case "focusMachine": return `Flying to ${a.name} on the floor`;
    case "click": return `Pressing "${a.name}"`;
    case "stagger": return `Staggering restarts by ${a.value} minutes`;
    case "runValidation": return "Running 30 fresh tests in this browser";
    case "tour": return `Starting the ${a.tour} tour`;
    case "sendWhatsApp": return "Sending the decision to the owner on WhatsApp";
  }
}

/**
 * The assistant's hands. Runs an action plan on the real prototype the way a person would: it opens
 * pages, moves the cursor to controls, drags sliders and presses buttons, with a caption for each
 * step, then reads back what the prototype computed.
 */
export function Copilot() {
  const router = useRouter();
  const path = usePathname();
  const pathRef = useRef(path);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const [ripple, setRipple] = useState(0);
  const { running, steps, step } = useCopilot();

  useEffect(() => {
    pathRef.current = path;
  }, [path]);

  useEffect(() => {
    const waitFor = async <T,>(get: () => T | null, timeout = 9000): Promise<T | null> => {
      const t0 = Date.now();
      while (Date.now() - t0 < timeout) {
        const v = get();
        if (v) return v;
        await sleep(120);
      }
      return null;
    };
    const moveTo = async (el: HTMLElement) => {
      el.scrollIntoView({ block: "center", behavior: "smooth" });
      await sleep(450);
      const r = el.getBoundingClientRect();
      setCursor({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
      await sleep(650);
    };
    const go = async (p: string) => {
      const [route, hash] = p.split("#");
      if (pathRef.current !== route) router.push(p);
      await waitFor(() => (pathRef.current === route ? true : null));
      await sleep(900);
      if (hash) document.getElementById(hash)?.scrollIntoView({ block: "start", behavior: "smooth" });
    };
    const click = async (name: string | RegExp) => {
      const el = await waitFor(() => findControl(name));
      if (!el) return false;
      await moveTo(el);
      setRipple((r) => r + 1);
      el.click();
      await sleep(400);
      return true;
    };
    const slide = async (label: string, value: number) => {
      const el = await waitFor(() => findRange(label));
      if (!el) return false;
      await moveTo(el);
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      const from = Number(el.value), to = Math.min(Number(el.max || value), Math.max(Number(el.min || value), value));
      for (let i = 1; i <= 14; i++) {
        setter.call(el, String(from + ((to - from) * i) / 14));
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
        await sleep(55);
      }
      return true;
    };

    const run = async (actions: Action[]): Promise<CopilotOutput> => {
      const before = { ...useKarkhana.getState().decision };
      useCopilot.setState({ running: true, steps: actions.map(describe), step: 0 });
      const done: string[] = [];
      const blocks: Block[] = [];
      try {
        for (let i = 0; i < actions.length; i++) {
          useCopilot.setState({ step: i });
          const a = actions[i];
          switch (a.kind) {
            case "go":
              await go(a.path);
              break;
            case "setDecision":
              if (pathRef.current !== "/maintenance") await go("/maintenance");
              await slide(DECISION_LABEL[a.key], a.value);
              useKarkhana.getState().setDecision({ [a.key]: a.value }); // exact value even beyond the slider's range
              break;
            case "setScenario":
              useKarkhana.getState().setScenario(a.value);
              await sleep(600);
              break;
            case "focusMachine":
              if (pathRef.current !== "/floor") await go("/floor");
              await sleep(1200);
              await click(new RegExp(`^${a.name}\\b`, "i"));
              await sleep(1600);
              break;
            case "click":
              await click(a.name);
              await sleep(600);
              break;
            case "stagger":
              if (pathRef.current !== "/energy") await go("/energy");
              await slide("Stagger between machine restarts", a.value);
              break;
            case "runValidation":
              if (pathRef.current !== "/validation") await go("/validation");
              await sleep(1500);
              await click(/^Run 30 tests/);
              await waitFor(() => (/\b30 of 30\b|\b\d+ of 30 correct/.test(document.body.innerText) && !/Running \d+\/30/.test(document.body.innerText) ? true : null), 20000);
              break;
            case "tour":
              startDemo({ tour: a.tour });
              break;
            case "sendWhatsApp":
              if (pathRef.current !== "/maintenance") await go("/maintenance");
              await click(/^Send to owner|^Send again/);
              await sleep(1800);
              break;
          }
          done.push(describe(a));
        }
      } finally {
        await sleep(300);
        setCursor(null);
        useCopilot.setState({ running: false, step: 0 });
      }

      // read back what the prototype computed
      const kinds = new Set(actions.map((a) => a.kind));
      if (kinds.has("setDecision")) {
        const now = useKarkhana.getState().decision;
        const r0 = decide(before), r1 = decide(now);
        blocks.push({ type: "table", title: "Result from the repair screen", columns: ["", "Before", "Now on screen"], rows: [["Planned repair", inr(r0.planned.total), inr(r1.planned.total)], ["Breakdown", inr(r0.breakdown.total), inr(r1.breakdown.total)], ["**Saving by planning**", `**${inr(r0.difference)}**`, `**${inr(r1.difference)}**`]], align: ["l", "r", "r"] });
        blocks.push({ type: "actions", title: "Undo: restore the previous inputs", actions: (Object.keys(before) as (keyof typeof before)[]).filter((k) => before[k] !== now[k] && k in DECISION_LABEL).map((k) => ({ kind: "setDecision" as const, key: k as keyof typeof DECISION_LABEL, value: before[k] as number })), auto: false });
      }
      if (kinds.has("stagger")) {
        const v = (actions.find((a) => a.kind === "stagger") as { value: number }).value;
        const sc = useKarkhana.getState().scenario === "degraded" ? "degraded" : "normal";
        const p0 = simulateShift(sc, 0).peakKVA, p1 = simulateShift(sc, v).peakKVA;
        blocks.push({ type: "table", title: "Result from the demand guard", columns: ["Restart pattern", "Billed peak", "Demand charge at ₹350/kVA"], rows: [["All together", `${p0.toFixed(1)} kVA`, inr(p0 * 350)], [`Staggered ${v} min`, `${p1.toFixed(1)} kVA`, inr(p1 * 350)]], align: ["l", "r", "r"] });
      }
      if (kinds.has("runValidation")) {
        const m = document.body.innerText.match(/(\d+) of (\d+) correct · (\d+) ms per window/);
        blocks.push({ type: "md", md: m ? `**The fresh run scored ${m[1]} of ${m[2]} correct** at ${m[3]} ms per window, on random seeds generated just now.` : "The fresh test run is on screen." });
      }
      if (kinds.has("sendWhatsApp")) {
        const txt = Array.from(document.querySelectorAll<HTMLElement>(".whitespace-pre-line")).map((e) => e.innerText).find((x) => x.includes("Karkhana"));
        blocks.push({ type: "md", md: txt ? `**Message prepared for the owner:**\n\n> ${txt.split("\n").join("\n> ")}` : "Sign in as the supervisor or the owner to send WhatsApp alerts." });
      }
      return { blocks, done };
    };
    useCopilot.getState().setRunner(run);
    return () => useCopilot.getState().setRunner(null);
  }, [router]);

  return (
    <div className="pointer-events-none fixed inset-0 z-[130]" aria-live="polite">
      {cursor && running && (
        <motion.div className="absolute left-0 top-0" animate={{ x: cursor.x, y: cursor.y }} transition={{ type: "spring", stiffness: 110, damping: 18 }}>
          <AnimatePresence>
            <motion.span key={ripple} initial={{ scale: 0.2, opacity: 0.8 }} animate={{ scale: 2.4, opacity: 0 }} transition={{ duration: 0.7 }} className="absolute -left-5 -top-5 h-10 w-10 rounded-full border-2 border-[#e0c27e]" />
          </AnimatePresence>
          <svg width="26" height="30" viewBox="0 0 26 30" className="drop-shadow-[0_4px_10px_rgba(0,0,0,0.6)]">
            <path d="M2 2 L2 24 L8 18 L12 28 L16 26 L12 16 L21 16 Z" fill="#e0c27e" stroke="#0b0d0e" strokeWidth="1.6" strokeLinejoin="round" />
          </svg>
        </motion.div>
      )}
      <AnimatePresence>
        {running && (
          <motion.div initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -20, opacity: 0 }} className="absolute left-1/2 top-[70px] w-[min(560px,92vw)] -translate-x-1/2 rounded-[16px] border border-brass/40 bg-[#0e1213]/95 px-4 py-3 shadow-[0_20px_60px_-20px_rgba(0,0,0,0.8)] backdrop-blur-md">
            <div className="flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.12em] text-brass">
              <Sparkle size={13} weight="fill" /> Karkhana is doing it on screen · step {step + 1} of {steps.length}
            </div>
            <ol className="mt-2 space-y-1">
              {steps.map((s, i) => (
                <li key={i} className={`flex items-center gap-2 text-[13.5px] ${i < step ? "text-fg-faint" : i === step ? "text-fg" : "text-fg-faint/60"}`}>
                  {i < step ? <CheckCircle size={14} className="text-[#5fbf86]" /> : <span className={`h-2 w-2 rounded-full ${i === step ? "animate-pulse bg-brass" : "bg-white/20"}`} />}
                  {s}
                </li>
              ))}
            </ol>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
