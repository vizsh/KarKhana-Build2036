"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { MagnifyingGlass, ArrowUpRight, ChatCircleText, Cpu, BookOpenText, Function as FnIcon } from "@phosphor-icons/react";
import { GLOSSARY, GROUPS } from "@/lib/learn/glossary";
import { Tex } from "./Tex";
import { SensorLab } from "./SensorLab";
import { MathLabs } from "./MathLabs";

const ask = (q: string) => window.dispatchEvent(new CustomEvent("karkhana:ask", { detail: { q } }));

function Glossary() {
  const [q, setQ] = useState("");
  const [group, setGroup] = useState<string | null>(null);
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return GLOSSARY.filter((g) => (!group || g.group === group) && (!t || [g.term, g.plain, g.why, ...g.aka].join(" ").toLowerCase().includes(t)));
  }, [q, group]);

  useEffect(() => {
    const id = window.location.hash.replace("#term-", "");
    if (!id || id.startsWith("#")) return;
    const el = document.getElementById(`term-${id}`);
    if (el) window.setTimeout(() => el.scrollIntoView({ block: "center", behavior: "smooth" }), 300);
  }, []);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-[260px] flex-1">
          <MagnifyingGlass size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-fg-faint" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a term: BPFO, kurtosis, kVA, OEE, z-score…" className="h-11 w-full rounded-full border border-white/10 bg-black/30 pl-9 pr-4 text-[14px] text-fg outline-none focus:border-brass" aria-label="Search the glossary" />
        </label>
        <div className="flex flex-wrap gap-1.5">
          {[null, ...GROUPS].map((g) => (
            <button key={g ?? "all"} type="button" onClick={() => setGroup(g)} aria-pressed={group === g} className={clsx("h-8 rounded-full border px-3 text-[12.5px]", group === g ? "border-brass bg-brass/15 text-fg" : "border-white/10 text-fg-dim hover:text-fg")}>
              {g ?? "All"}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-2 font-mono text-[11px] text-fg-faint">{list.length} terms</p>
      <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-2">
        {list.map((g) => (
          <article key={g.id} id={`term-${g.id}`} className="scroll-mt-24 rounded-[16px] border border-white/[0.08] bg-white/[0.02] p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-brass">{g.group}</div>
                <h3 className="mt-0.5 font-headline text-[18px] font-semibold text-fg">{g.term}</h3>
              </div>
              <div className="flex shrink-0 gap-1">
                <button type="button" onClick={() => ask(`Explain ${g.term.split(" (")[0]} in simple words with the numbers`)} className="grid h-8 w-8 place-items-center rounded-full text-fg-dim hover:bg-white/[0.07] hover:text-fg" aria-label={`Ask about ${g.term}`}>
                  <ChatCircleText size={16} />
                </button>
                <Link href={g.href} className="grid h-8 w-8 place-items-center rounded-full text-fg-dim hover:bg-white/[0.07] hover:text-fg" aria-label={`Open where ${g.term} is used`}>
                  <ArrowUpRight size={16} />
                </Link>
              </div>
            </div>
            <p className="mt-2 text-[14.5px] leading-relaxed text-fg">{g.plain}</p>
            <p className="mt-2 text-[13.5px] leading-relaxed text-fg-dim">
              <b className="font-semibold text-fg-dim">Why it matters here: </b>
              {g.why}
            </p>
            {g.tex && (
              <div className="mt-3 rounded-[10px] bg-black/30 px-3 py-1.5 text-fg">
                <Tex tex={g.tex} block />
              </div>
            )}
            {g.example && (
              <p className="mt-3 border-l-2 border-brass/60 pl-3 text-[13px] leading-relaxed text-fg-dim">
                <span className="font-mono text-[10.5px] uppercase text-brass">Worked example · </span>
                {g.example}
              </p>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}

export function LearnWorkspace() {
  const sections = [
    { id: "sensors", label: "The sensors", icon: Cpu, sub: "How each one works, with live demos" },
    { id: "glossary", label: "Every term", icon: BookOpenText, sub: `${GLOSSARY.length} words in plain language` },
    { id: "math", label: "The maths", icon: FnIcon, sub: "Formulas behind the decisions" },
  ];
  return (
    <div className="mx-auto w-full max-w-[1500px] px-4 py-6 md:px-8">
      <header className="grid grid-cols-1 items-end gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-fg-faint">Learn · from the sensor to the rupee</p>
          <h1 className="mt-1 font-headline text-[clamp(2rem,4vw,3.6rem)] font-semibold leading-[1] tracking-[-0.03em] text-fg">
            How Karkhana <span className="text-brass">hears</span>, decides and explains.
          </h1>
          <p className="mt-3 max-w-[64ch] text-[15px] leading-relaxed text-fg-dim">Every number in the app comes from a sensor, a formula and a rule. This page shows all three: what each sensor measures and why, what each technical word means, and the maths the engine actually runs, with sliders so you can check it yourself.</p>
        </div>
        <nav className="grid grid-cols-3 gap-2" aria-label="Sections">
          {sections.map((s) => (
            <a key={s.id} href={`#${s.id}`} className="rounded-[14px] border border-white/10 bg-white/[0.03] p-3 hover:bg-white/[0.06]">
              <s.icon size={20} className="text-brass" />
              <div className="mt-2 font-headline text-[15px] font-semibold text-fg">{s.label}</div>
              <div className="text-[12px] leading-snug text-fg-faint">{s.sub}</div>
            </a>
          ))}
        </nav>
      </header>

      <section id="sensors" className="mt-10 scroll-mt-20">
        <h2 className="font-headline text-[26px] font-semibold tracking-[-0.02em] text-fg">The sensors, taken apart</h2>
        <p className="mt-1 max-w-[80ch] text-[14px] text-fg-dim">Three clip-on sensors and one small computer per machine. Move the sliders to see what each one turns into a signal.</p>
        <div className="mt-4">
          <SensorLab />
        </div>
      </section>

      <section id="glossary" className="mt-12 scroll-mt-20">
        <h2 className="font-headline text-[26px] font-semibold tracking-[-0.02em] text-fg">Every term, in plain words</h2>
        <p className="mt-1 max-w-[80ch] text-[14px] text-fg-dim">What it means, why it matters in this shop, the formula, and a worked example with the engine&apos;s own numbers. Press the chat icon to ask the assistant about any term.</p>
        <div className="mt-4">
          <Glossary />
        </div>
      </section>

      <section id="math" className="mt-12 scroll-mt-20">
        <h2 className="font-headline text-[26px] font-semibold tracking-[-0.02em] text-fg">The maths behind the decisions</h2>
        <p className="mt-1 max-w-[80ch] text-[14px] text-fg-dim">Each lab runs the same functions as the app. Change an input and the formula, filled with your numbers, updates.</p>
        <div className="mt-4">
          <MathLabs />
        </div>
      </section>
    </div>
  );
}
