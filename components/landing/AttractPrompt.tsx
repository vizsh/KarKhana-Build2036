"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Play, X } from "@phosphor-icons/react";
import { startDemo, useDemo } from "@/lib/demo/script";

/** After 25 seconds without interaction, offer the three-minute film. Shown once per visit. */
export function AttractPrompt() {
  const [show, setShow] = useState(false);
  const running = useDemo((s) => s.running);
  useEffect(() => {
    let id = window.setTimeout(() => setShow(true), 25000);
    const reset = () => {
      window.clearTimeout(id);
      id = window.setTimeout(() => setShow(true), 25000);
    };
    const events = ["pointermove", "keydown", "wheel", "touchstart"] as const;
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    return () => {
      window.clearTimeout(id);
      events.forEach((e) => window.removeEventListener(e, reset));
    };
  }, []);
  return (
    <AnimatePresence>
      {show && !running && (
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} className="glass fixed bottom-5 left-1/2 z-[70] flex w-[min(520px,calc(100%-2rem))] -translate-x-1/2 items-center gap-4 rounded-[18px] p-3 pl-4" role="dialog" aria-label="Watch the story">
          <div className="min-w-0 flex-1">
            <div className="text-[14.5px] font-medium text-fg">Short on time?</div>
            <div className="text-[12.5px] text-fg-dim">Watch the prototype run itself: a 3-minute story from a failing bearing to rupees saved.</div>
          </div>
          <button
            type="button"
            onClick={() => {
              setShow(false);
              startDemo();
            }}
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-paper px-4 text-[13.5px] font-semibold text-ink"
          >
            <Play size={13} weight="fill" /> Watch
          </button>
          <button type="button" onClick={() => setShow(false)} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-fg-faint hover:text-fg" aria-label="Dismiss">
            <X size={14} />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
