"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import clsx from "clsx";
import type { TagState } from "@/lib/schema";

const BAND: Record<TagState, { word: string; c: string }> = {
  ok: { word: "OK", c: "var(--ok)" },
  inspect: { word: "Inspect", c: "var(--inspect)" },
  attention: { word: "Attention", c: "var(--inspect)" },
  stop: { word: "Stop", c: "var(--stop)" },
  scheduled: { word: "Scheduled", c: "var(--brass)" },
};

/**
 * The approval tag. The owner tears the perforated stub (drag it down, or use the Approve key).
 * Approval is committed to state first; the tear animation only plays once `torn` is true.
 */
export function TearTag({
  state,
  machine,
  lines,
  torn,
  canTear,
  onTear,
  woId,
}: {
  state: TagState;
  machine: string;
  lines: string[];
  torn: boolean;
  canTear: boolean;
  onTear: () => void;
  woId: string;
}) {
  const reduce = useReducedMotion();
  const b = BAND[state];
  // play the fall only when the stub is torn during this visit
  const [wasTorn] = useState(torn);
  const justTorn = torn && !wasTorn;
  return (
    <div className="relative w-[250px] select-none" style={{ perspective: 800 }}>
      <svg aria-hidden className="absolute left-1/2 -top-9 -translate-x-1/2" width="34" height="42" viewBox="0 0 28 36">
        <path d="M14 34 C 4 24, 4 6, 14 2 C 24 6, 24 24, 14 34" fill="none" stroke="#8d8a80" strokeWidth="1.2" />
      </svg>
      <motion.div
        initial={reduce ? false : { rotate: -6 }}
        animate={{ rotate: 0 }}
        transition={{ type: "spring", stiffness: 50, damping: 5 }}
        style={{ transformOrigin: "50% 8px" }}
      >
        <div
          className="mat-paper relative"
          style={{ clipPath: "polygon(22px 0, calc(100% - 22px) 0, 100% 22px, 100% 100%, 0 100%, 0 22px)", boxShadow: "0 10px 22px -10px rgb(0 0 0 / 0.6)" }}
        >
          <span aria-hidden className="absolute left-1/2 top-[11px] h-4 w-4 -translate-x-1/2 rounded-full" style={{ background: "radial-gradient(circle, var(--graphite) 34%, var(--brass) 38%, var(--brass-lo) 70%, #6d5a3c 100%)" }} />
          <motion.div
            key={state}
            initial={reduce ? false : { backgroundColor: "#e5e1d4" }}
            animate={{ backgroundColor: b.c }}
            transition={{ duration: 0.5 }}
            className="stamped flex h-[78px] items-end justify-center pb-2 font-display text-[26px] font-bold uppercase tracking-[0.06em]"
          >
            {b.word}
          </motion.div>
          <div className="stamped px-4 pb-3 pt-3">
            <div className="font-display text-[17px] font-semibold uppercase tracking-[0.06em]">{machine}</div>
            <ul className="mt-1.5 flex flex-col gap-1 text-[12.5px] leading-snug text-ink-soft">
              {lines.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
            <div className="mt-2 font-mono text-[9.5px] uppercase text-ink-soft">{woId}</div>
          </div>
        </div>

        {/* stub: drag down to tear */}
        <div className="relative">
          <div aria-hidden className="h-0 border-t-2 border-dashed" style={{ borderColor: "rgb(28 31 32 / 0.45)" }} />
          {!torn ? (
            <motion.button
              type="button"
              aria-label="Tear the stub to approve"
              disabled={!canTear}
              drag={canTear ? "y" : false}
              dragConstraints={{ top: 0, bottom: 70 }}
              dragElastic={0.15}
              dragSnapToOrigin
              onDragEnd={(_, info) => {
                if (info.offset.y > 48) onTear();
              }}
              whileHover={canTear && !reduce ? { y: 3 } : undefined}
              className={clsx("mat-paper stamped flex w-full items-center justify-between px-4 py-3 font-mono text-[10.5px] uppercase", canTear ? "cursor-grab active:cursor-grabbing" : "cursor-not-allowed opacity-80")}
            >
              <span>Owner stub</span>
              <span>{canTear ? "Pull to approve" : "Plan required"}</span>
            </motion.button>
          ) : !justTorn ? (
            <div aria-hidden className="h-3 bg-[linear-gradient(transparent_50%,rgb(229_225_212/0.9)_50%)] [mask:radial-gradient(circle_at_6px_0,transparent_4px,#000_4.5px)_0_0/12px_100%]" />
          ) : (
            <motion.div
              initial={{ y: 0, rotate: 0, opacity: 1 }}
              animate={reduce ? { opacity: 0 } : { y: 220, rotate: 24, opacity: 0 }}
              transition={{ duration: 1.1, ease: [0.4, 0, 0.6, 1] }}
              className="mat-paper stamped pointer-events-none flex w-full items-center justify-between px-4 py-3 font-mono text-[10.5px] uppercase"
              aria-hidden
            >
              <span>Owner stub</span>
              <span>Approved</span>
            </motion.div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
