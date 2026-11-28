"use client";

import { useState } from "react";
import clsx from "clsx";
import { Play } from "@phosphor-icons/react";
import { TOURS, startDemo, type Lang, type TourId } from "@/lib/demo/script";

const ORDER: TourId[] = ["owner", "supervisor", "evaluator", "full"];

/** Pick a short film for who you are, in English or Hindi. */
export function TourPicker() {
  const [lang, setLang] = useState<Lang>("en");
  return (
    <section className="relative px-4 py-20 md:px-8 md:py-28" aria-labelledby="tours-h">
      <div className="mx-auto max-w-[1400px]">
        <div className="reveal mb-10 flex flex-wrap items-end justify-between gap-6">
          <div>
            <h2 id="tours-h" className="font-headline text-[clamp(2rem,4.4vw,4.2rem)] font-semibold leading-[1.0] tracking-[-0.035em] text-fg">
              Pick your tour.
            </h2>
            <p className="mt-3 max-w-[52ch] text-[15.5px] leading-relaxed text-fg-dim">Each one drives the live app by itself, with captions. Choose the one that matches why you are here.</p>
          </div>
          <div role="radiogroup" aria-label="Film language" className="inline-flex rounded-full border border-white/10 bg-white/[0.03] p-1">
            {(["en", "hi"] as const).map((l) => (
              <button key={l} type="button" role="radio" aria-checked={lang === l} onClick={() => setLang(l)} className={clsx("h-9 rounded-full px-4 text-[13.5px] transition-colors", lang === l ? "bg-paper text-ink" : "text-fg-dim hover:text-fg")}>
                {l === "en" ? "English" : "हिंदी"}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {ORDER.map((id) => {
            const t = TOURS[id];
            return (
              <button
                key={id}
                type="button"
                onClick={() => startDemo({ tour: id, lang })}
                aria-label={`Play the tour: ${t.label}`}
                className={clsx(
                  "group flex min-h-[220px] flex-col justify-between overflow-hidden rounded-[22px] border p-6 text-left transition-colors duration-500",
                  id === "full" ? "border-brass/40 bg-brass/[0.07] hover:bg-brass/[0.12]" : "border-white/[0.08] bg-white/[0.025] hover:bg-white/[0.06]",
                )}
              >
                <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.14em] text-fg-mute">
                  <span>{t.chapters.length} chapters</span>
                  <span>{t.minutes}</span>
                </div>
                <div>
                  <div className="font-headline text-[26px] font-semibold leading-tight tracking-[-0.02em] text-fg">{t.label}</div>
                  <p className="mt-2 text-[14px] leading-snug text-fg-dim">{t.who}</p>
                  <span className="mt-5 inline-flex h-10 items-center gap-2 rounded-full bg-paper pl-1.5 pr-4 text-[13.5px] font-medium text-ink">
                    <span className="grid h-7 w-7 place-items-center rounded-full bg-ink text-paper transition-transform duration-500 group-hover:scale-110">
                      <Play size={11} weight="fill" />
                    </span>
                    Play
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
