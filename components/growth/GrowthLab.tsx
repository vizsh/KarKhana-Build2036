"use client";

import { useState } from "react";
import clsx from "clsx";
import { SolarPlanner } from "./SolarPlanner";
import { LayoutPlanner } from "./LayoutPlanner";

export function GrowthLab() {
  const [tab, setTab] = useState<"solar" | "layout">("solar");
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-12 shrink-0 items-stretch gap-1 border-b border-[var(--rule)] bg-[#141718] px-4 md:px-6" role="tablist" aria-label="Growth Lab">
        <span className="mr-4 self-center font-display text-[15px] font-semibold uppercase tracking-[0.1em] text-brass">Factory Growth Lab</span>
        {(
          [
            ["solar", "Rooftop solar"],
            ["layout", "Expansion layout"],
          ] as const
        ).map(([k, l]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={clsx("relative px-3 font-display text-[14px] font-semibold uppercase tracking-[0.06em]", tab === k ? "text-fg" : "text-fg-dim hover:text-fg")}
          >
            {l}
            {tab === k && <span className="absolute inset-x-2 bottom-0 h-[2px] bg-brass" />}
          </button>
        ))}
      </div>
      {tab === "solar" ? <SolarPlanner /> : <LayoutPlanner />}
    </div>
  );
}
