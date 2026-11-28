"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import { motion, useReducedMotion } from "motion/react";
import { CheckCircle, Clock, Hourglass, Question, UserCircle, Play } from "@phosphor-icons/react";
import type { AgentStep } from "@/lib/engine/agents";

const ICON = {
  queued: Clock,
  working: Hourglass,
  completed: CheckCircle,
  "needs-confirmation": Question,
  "awaiting-approval": UserCircle,
};

const WORD = {
  queued: "Queued",
  working: "Working",
  completed: "Completed",
  "needs-confirmation": "Needs confirmation",
  "awaiting-approval": "Awaiting owner approval",
};

/**
 * Scripted investigation timeline. "Replay" steps through the same deterministic events in
 * order; nothing is generated, and every result line comes from engine output.
 */
export function AgentTimeline({ steps, onFocus }: { steps: AgentStep[]; onFocus?: (s: AgentStep) => void }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(steps.length);
  const [playing, setPlaying] = useState(false);

  const isPlaying = playing && shown < steps.length;
  useEffect(() => {
    if (!isPlaying) return;
    const t = setTimeout(() => setShown((n) => n + 1), 650);
    return () => clearTimeout(t);
  }, [isPlaying, shown]);

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-[15px] font-semibold uppercase tracking-[0.08em] text-fg">Investigation</h2>
        <button
          type="button"
          onClick={() => {
            setShown(0);
            setPlaying(true);
          }}
          className="inline-flex h-8 items-center gap-1.5 rounded-[2px] border border-[var(--rule)] px-2.5 font-display text-[12.5px] font-semibold uppercase tracking-[0.06em] text-fg hover:bg-graphite-3"
        >
          <Play size={13} weight="fill" /> Replay
        </button>
      </div>
      <p className="mt-1 text-[12.5px] leading-snug text-fg-faint">Scripted agents. Numbers come from the calculation engine; no language model is called.</p>
      <ol className="relative mt-4 flex flex-col">
        {steps.map((s, i) => {
          const status = i < shown ? s.status : i === shown && isPlaying ? "working" : "queued";
          const Icon = ICON[status];
          const visible = i <= shown;
          return (
            <motion.li
              key={s.id}
              initial={false}
              animate={{ opacity: visible ? 1 : 0.35 }}
              transition={{ duration: reduce ? 0 : 0.25 }}
              className="relative grid grid-cols-[22px_1fr] gap-x-3 pb-5 last:pb-0"
            >
              {i < steps.length - 1 && <span aria-hidden className="absolute left-[10.5px] top-6 h-[calc(100%-18px)] w-px bg-[var(--rule)]" />}
              <Icon
                size={22}
                weight={status === "completed" ? "fill" : "regular"}
                className={clsx(
                  "mt-0.5",
                  status === "completed" ? "text-ok" : status === "needs-confirmation" || status === "awaiting-approval" ? "text-inspect" : status === "working" ? "text-signal" : "text-fg-faint",
                )}
                aria-hidden
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="font-display text-[14px] font-semibold uppercase tracking-[0.06em] text-fg">{s.agent}</span>
                  <span className="font-mono text-[10px] uppercase text-fg-faint">{WORD[status]}</span>
                </div>
                <p className="text-[13px] text-fg-dim">{s.task}</p>
                {i < shown && (
                  <>
                    <p className="mt-1 font-mono text-[10.5px] leading-snug text-fg-faint">In: {s.input}</p>
                    <p className="mt-1 text-[13.5px] leading-snug text-fg">{s.result}</p>
                    {s.componentId && onFocus && (
                      <button type="button" onClick={() => onFocus(s)} className="mt-1 font-display text-[12px] font-semibold uppercase tracking-[0.06em] text-signal hover:underline">
                        Show evidence in machine
                      </button>
                    )}
                  </>
                )}
              </div>
            </motion.li>
          );
        })}
      </ol>
    </div>
  );
}
