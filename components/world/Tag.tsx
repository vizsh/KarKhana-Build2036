"use client";

import clsx from "clsx";
import { motion, useReducedMotion } from "motion/react";
import type { TagState } from "@/lib/schema";

const STATE: Record<TagState, { word: string; band: string; sub: string }> = {
  ok: { word: "OK", band: "var(--ok)", sub: "Running within monitored conditions" },
  inspect: { word: "Inspect", band: "var(--inspect)", sub: "Maintenance attention recommended" },
  attention: { word: "Attention", band: "var(--inspect)", sub: "Strong evidence of a developing fault" },
  stop: { word: "Stop", band: "var(--stop)", sub: "Isolate before work" },
  scheduled: { word: "Scheduled", band: "var(--brass)", sub: "Repair approved and scheduled" },
};

type TagProps = {
  state: TagState;
  machine: string;
  note?: string;
  size?: "xs" | "sm" | "lg";
  /** demo data marker printed on the stub */
  demo?: boolean;
  className?: string;
  swing?: boolean;
};

/**
 * A manila inspection tag: die-cut card, brass eyelet, wire, coloured state band,
 * perforated stub. Hangs from its eyelet and settles with a damped swing.
 */
export function InspectionTag({ state, machine, note, size = "sm", demo = true, className, swing = true }: TagProps) {
  const reduce = useReducedMotion();
  const s = STATE[state];
  const lg = size === "lg";

  if (size === "xs") {
    return (
      <motion.div
        className={clsx("relative w-[58px] select-none", className)}
        style={{ transformOrigin: "50% 4px" }}
        initial={reduce || !swing ? false : { rotate: -18 }}
        animate={{ rotate: 0 }}
        transition={{ type: "spring", stiffness: 60, damping: 4.2, mass: 0.5, delay: 0.6 }}
        aria-label={`${machine}: ${s.word}`}
      >
        <div
          className="mat-paper relative overflow-hidden"
          style={{
            clipPath: "polygon(8px 0, calc(100% - 8px) 0, 100% 8px, 100% 100%, 0 100%, 0 8px)",
            boxShadow: "0 6px 10px -6px rgb(0 0 0 / 0.6)",
          }}
        >
          <span
            aria-hidden
            className="absolute left-1/2 top-[4px] h-[7px] w-[7px] -translate-x-1/2 rounded-full"
            style={{ background: "radial-gradient(circle, var(--graphite) 34%, var(--brass) 40%, var(--brass-lo) 100%)" }}
          />
          <div
            className="stamped flex h-[30px] items-end justify-center pb-[3px] font-display text-[10px] font-bold uppercase tracking-[0.04em]"
            style={{ background: s.band }}
          >
            {s.word}
          </div>
          <div aria-hidden className="h-[9px] border-t border-dashed" style={{ borderColor: "rgb(28 31 32 / 0.35)" }} />
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      className={clsx("relative select-none", lg ? "w-[188px]" : "w-[92px]", className)}
      style={{ transformOrigin: "50% 6px" }}
      initial={reduce || !swing ? false : { rotate: -14 }}
      animate={{ rotate: 0 }}
      transition={{ type: "spring", stiffness: 60, damping: 4.2, mass: 0.6 }}
      whileHover={reduce || !swing ? undefined : { rotate: [0, 3, -2, 1, 0], transition: { duration: 1.1 } }}
    >
      {/* wire loop */}
      <svg
        aria-hidden
        className="absolute left-1/2 -translate-x-1/2"
        style={{ top: lg ? -30 : -20 }}
        width={lg ? 28 : 18}
        height={lg ? 36 : 24}
        viewBox="0 0 28 36"
      >
        <path d="M14 34 C 4 24, 4 6, 14 2 C 24 6, 24 24, 14 34" fill="none" stroke="#8d8a80" strokeWidth="1.2" />
      </svg>

      <div
        className="mat-paper relative overflow-hidden"
        style={{
          clipPath: lg
            ? "polygon(18px 0, calc(100% - 18px) 0, 100% 18px, 100% 100%, 0 100%, 0 18px)"
            : "polygon(10px 0, calc(100% - 10px) 0, 100% 10px, 100% 100%, 0 100%, 0 10px)",
          boxShadow: "0 8px 16px -8px rgb(0 0 0 / 0.55)",
        }}
      >
        {/* eyelet */}
        <span
          aria-hidden
          className="absolute left-1/2 -translate-x-1/2 rounded-full"
          style={{
            top: lg ? 9 : 5,
            width: lg ? 14 : 9,
            height: lg ? 14 : 9,
            background: "radial-gradient(circle, var(--graphite) 34%, var(--brass) 38%, var(--brass-lo) 70%, #6d5a3c 100%)",
          }}
        />

        {/* state band */}
        <div
          className={clsx("stamped mt-0 flex items-end justify-center font-display font-bold uppercase", lg ? "h-[64px] pb-2 text-[22px] tracking-[0.06em]" : "h-[38px] pb-1 text-[12px] tracking-[0.05em]")}
          style={{ background: s.band }}
        >
          {s.word}
        </div>

        <div className={clsx("stamped", lg ? "px-3.5 pb-3 pt-2.5" : "px-2 pb-1.5 pt-1.5")}>
          <div className={clsx("font-display font-semibold uppercase tracking-[0.06em]", lg ? "text-[15px]" : "text-[10.5px]")}>
            {machine}
          </div>
          {lg && <p className="mt-1.5 text-[12.5px] leading-snug text-ink-soft">{note ?? s.sub}</p>}
        </div>

        {/* perforation + stub */}
        <div
          aria-hidden
          className="relative h-0 border-t border-dashed"
          style={{ borderColor: "rgb(28 31 32 / 0.35)" }}
        />
        <div className={clsx("stamped flex items-center justify-between font-mono uppercase text-ink-soft", lg ? "px-3.5 py-2 text-[9.5px]" : "px-2 py-1 text-[7.5px]")}>
          <span>Stub</span>
          {demo && <span>Demo tag</span>}
        </div>
      </div>
    </motion.div>
  );
}
