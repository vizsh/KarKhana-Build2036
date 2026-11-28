"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { ArrowRight } from "@phosphor-icons/react";
import { KeyButton } from "@/components/world/Marks";

const KEY = "karkhana-opened";

/* Each figure is quoted from the source named under it (see the research plan, sources S8, S12, S18). */
const STATS = [
  { figure: "75%", line: "of Indian manufacturing establishments have fewer than five paid workers. In the US it is 38%.", source: "Swarajya, India's productivity problem lies in its smallest factories" },
  { figure: "48.6%", line: "of India's exports come from MSMEs, which also make 35.4% of its manufacturing output.", source: "PIB MSME factsheet, 2026" },
  { figure: "15%", line: "of Indian MSMEs use AI, against 35 to 40% in manufacturing in China, Germany and the US.", source: "Analytics India Magazine, MSME AI adoption" },
];

/**
 * The opening: the shed lights come up, three sourced figures engrave, then the floor.
 * Shown once per browser session; add ?intro to the URL to replay it.
 */
export function Opening() {
  const reduce = !!useReducedMotion();
  const [open, setOpen] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).has("intro") || sessionStorage.getItem(KEY) !== "1";
    } catch {
      return false;
    }
  });

  const close = () => {
    try {
      sessionStorage.setItem(KEY, "1");
    } catch {
      /* private mode: the opening simply shows again next time */
    }
    setOpen(false);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const d = (i: number) => (reduce ? 0 : 0.9 + i * 0.85);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="opening"
          role="dialog"
          aria-modal="true"
          aria-labelledby="opening-title"
          className="absolute inset-0 z-50 flex flex-col justify-end overflow-hidden px-5 pb-10 md:px-12 md:pb-14"
          exit={{ opacity: 0 }}
          transition={{ duration: reduce ? 0 : 0.6 }}
        >
          {/* the lights coming up: a dark shade that lifts off the scene behind */}
          <motion.div
            aria-hidden
            className="absolute inset-0 bg-[linear-gradient(to_bottom,rgb(12_14_14/0.97)_0%,rgb(12_14_14/0.9)_45%,rgb(12_14_14/0.72)_100%)]"
            initial={{ opacity: 1, backgroundColor: "rgb(12 14 14 / 1)" }}
            animate={{ opacity: 1, backgroundColor: "rgb(12 14 14 / 0)" }}
            transition={{ duration: reduce ? 0 : 1.6, ease: [0.2, 0, 0, 1] }}
          />
          {!reduce && (
            <motion.div
              aria-hidden
              className="absolute inset-x-0 top-0 h-1/2 bg-[linear-gradient(to_bottom,rgb(255_244_226/0.10),transparent)]"
              initial={{ opacity: 0 }}
              animate={{ opacity: [0, 0.9, 0.35, 1] }}
              transition={{ duration: 0.9, times: [0, 0.2, 0.35, 1], delay: 0.2 }}
            />
          )}

          <div className="relative mx-auto w-full max-w-[1200px]">
            <motion.h1
              id="opening-title"
              className="font-display text-[34px] font-semibold leading-[1.02] text-fg md:text-[52px]"
              initial={reduce ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.4 }}
            >
              Small factories make India&apos;s goods.
              <br />
              <span className="text-fg-dim">Most of them run without data.</span>
            </motion.h1>

            <ol className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3 md:gap-10">
              {STATS.map((s, i) => (
                <motion.li
                  key={s.figure}
                  className="border-t border-[var(--rule)] pt-4"
                  initial={reduce ? false : { opacity: 0, clipPath: "inset(0 100% 0 0)" }}
                  animate={{ opacity: 1, clipPath: "inset(0 0% 0 0)" }}
                  transition={{ duration: 0.7, delay: d(i), ease: [0.4, 0, 0.2, 1] }}
                >
                  <div className="font-display text-[44px] font-bold leading-none tabular-nums text-paper md:text-[56px]">{s.figure}</div>
                  <p className="mt-2 max-w-[36ch] text-[14.5px] leading-snug text-fg-dim">{s.line}</p>
                  <p className="mt-2 font-mono text-[10px] uppercase leading-snug text-fg-faint">{s.source}</p>
                </motion.li>
              ))}
            </ol>

            <motion.div
              className="mt-10 flex flex-wrap items-center gap-5"
              initial={reduce ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: d(3) }}
            >
              <KeyButton onClick={close} autoFocus className="h-12 px-6 text-[16px]">
                Enter the factory <ArrowRight size={18} weight="bold" />
              </KeyButton>
              <button type="button" onClick={close} className="text-[13px] text-fg-faint underline-offset-4 hover:text-fg hover:underline">
                Skip
              </button>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
