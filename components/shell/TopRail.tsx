"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowCounterClockwise,
  Command,
  CaretDown,
  List,
  X,
  Factory,
  Cube,
  Pulse,
  FlowArrow,
  Lightning,
  Waveform,
  Stethoscope,
  Wrench,
  DeviceMobile,
  Sun,
  Plus,
  Table,
  Eye,
  Robot,
  Crosshair,
  Gauge,
  Television,
  Leaf,
  Seal,
  FilmStrip,
  ChatCircleText,
  ShieldCheck,
  Cpu,
  BellRinging,
  Toolbox,
  GearSix,
  Code,
  GraduationCap,
} from "@phosphor-icons/react";
import { openPalette } from "./CommandPalette";
import { startDemo } from "@/lib/demo/script";
import { useKarkhana } from "@/lib/store";
import { useFeed } from "@/lib/agents/feed";
import { SyncBadge } from "./SyncBadge";
import { RoleChip, AlertBell } from "./RoleGate";
import { openAsk } from "@/components/assistant/AskPanel";

type Item = { href: string; label: string; desc: string; icon: typeof Cube; match?: string };
const GROUPS: { label: string; items: Item[] }[] = [
  {
    label: "Plant",
    items: [
      { href: "/floor", label: "Factory floor", desc: "The shed in 3D, live status", icon: Factory },
      { href: "/twins/cnc-04", label: "Digital twins", desc: "4 machines, 13 failure scenarios", icon: Cube, match: "/twins" },
      { href: "/live", label: "Live console", desc: "Oscilloscope and device ingest", icon: Pulse },
      { href: "/oee", label: "OEE", desc: "Availability, speed and quality from one clamp", icon: Gauge },
      { href: "/flow", label: "Line flow", desc: "Bottlenecks and lost output", icon: FlowArrow },
      { href: "/andon", label: "Andon screen", desc: "Big-screen board for the shop floor", icon: Television },
      { href: "/energy", label: "Energy", desc: "Where every kWh goes", icon: Lightning },
    ],
  },
  {
    label: "Diagnose",
    items: [
      { href: "/signals", label: "Signal workbench", desc: "FFT, envelope, CWRU, phone", icon: Waveform },
      { href: "/diagnosis", label: "Diagnosis", desc: "Evidence, hypotheses, walkthrough", icon: Stethoscope },
      { href: "/inspect", label: "Inspection bench", desc: "CNC-04 parts and ball-screw lab", icon: Crosshair },
      { href: "/validation", label: "Validation", desc: "How accurate the engine is, with the tests", icon: ShieldCheck },
      { href: "/learn", label: "Learn", desc: "Sensors, terms and the maths, explained", icon: GraduationCap },
    ],
  },
  {
    label: "Decide",
    items: [
      { href: "/maintenance", label: "Repair decision", desc: "Planned versus breakdown, in rupees", icon: Wrench },
      { href: "/owner", label: "Owner phone", desc: "Approve in Hindi or English", icon: DeviceMobile },
      { href: "/record", label: "Health record", desc: "Tamper-evident history for lenders", icon: Seal },
    ],
  },
  {
    label: "Operate",
    items: [
      { href: "/machines", label: "Machines & devices", desc: "Live sensors, keys, baselines, history", icon: Cpu },
      { href: "/alerts", label: "Alerts", desc: "Raised by the server pipeline", icon: BellRinging },
      { href: "/jobs", label: "Jobs", desc: "Work orders, spares, reliability", icon: Toolbox },
      { href: "/settings", label: "Settings", desc: "Plant, people, audit chain", icon: GearSix },
      { href: "/developers", label: "Developers", desc: "Plant API and device ingest", icon: Code },
    ],
  },
  {
    label: "Grow",
    items: [
      { href: "/growth", label: "Growth Lab", desc: "Rooftop solar on real roofs", icon: Sun },
      { href: "/story", label: "Before and after", desc: "One month with and without Karkhana", icon: FilmStrip },
      { href: "/carbon", label: "Carbon ledger", desc: "CO₂e per part for export buyers", icon: Leaf },
      { href: "/onboard", label: "Add a machine", desc: "Nameplate OCR", icon: Plus },
      { href: "/data", label: "Import data", desc: "CSV and JSON workbench", icon: Table },
      { href: "/vision", label: "Visual inspection", desc: "Screen parts for defects", icon: Eye },
    ],
  },
];

const isActive = (path: string, it: Item) => path.startsWith(it.match ?? it.href);

export function TopRail() {
  const path = usePathname();
  const scenario = useKarkhana((s) => s.scenario);
  const setScenario = useKarkhana((s) => s.setScenario);
  const reset = useKarkhana((s) => s.reset);
  const feedOpen = useFeed((s) => s.open);
  const unseen = useFeed((s) => s.unseen);
  const setFeed = useFeed((s) => s.setOpen);
  const [menu, setMenu] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const bar = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!menu) return;
    const off = (e: MouseEvent) => {
      if (bar.current && !bar.current.contains(e.target as Node)) setMenu(null);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMenu(null);
    window.addEventListener("mousedown", off);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("mousedown", off);
      window.removeEventListener("keydown", esc);
    };
  }, [menu]);

  if (path === "/" || path.startsWith("/owner") || path.startsWith("/andon")) return null;

  return (
    <header ref={bar} className="relative z-[80] flex h-14 shrink-0 items-center gap-3 border-b border-white/[0.07] bg-[#0c0f10]/95 pl-4 pr-3 backdrop-blur-md md:pl-5">
      <Link href="/" className="shrink-0 font-display text-[19px] font-bold uppercase tracking-[0.18em] text-fg" aria-label="Karkhana AI, home">
        Karkhana
      </Link>
      <span aria-hidden className="hidden h-5 w-px shrink-0 bg-white/10 md:block" />

      {/* grouped navigation */}
      <nav aria-label="Workspaces" className="hidden items-center gap-0.5 md:flex">
        {GROUPS.map((g) => {
          const active = g.items.some((it) => isActive(path, it));
          const open = menu === g.label;
          return (
            <div key={g.label} className="relative">
              <button
                type="button"
                aria-expanded={open}
                aria-haspopup="menu"
                onClick={() => setMenu(open ? null : g.label)}
                onMouseEnter={() => menu && setMenu(g.label)}
                className={clsx("inline-flex h-9 items-center gap-1 rounded-full px-3 text-[13.5px] transition-colors", active ? "bg-white/[0.08] text-fg" : "text-fg-dim hover:bg-white/[0.05] hover:text-fg")}
              >
                {g.label}
                <CaretDown size={11} className={clsx("transition-transform", open && "rotate-180")} />
              </button>
              <AnimatePresence>
                {open && (
                  <motion.div
                    role="menu"
                    initial={{ opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16 }}
                    className="surface-pop absolute left-0 top-[calc(100%+8px)] w-[300px] rounded-[14px] p-1.5"
                  >
                    {g.items.map((it) => (
                      <Link
                        key={it.href}
                        role="menuitem"
                        href={it.href}
                        onClick={() => setMenu(null)}
                        aria-current={isActive(path, it) ? "page" : undefined}
                        className={clsx("flex items-start gap-3 rounded-[10px] px-3 py-2.5 transition-colors hover:bg-white/[0.06]", isActive(path, it) && "bg-white/[0.06]")}
                      >
                        <it.icon size={17} className="mt-0.5 shrink-0 text-signal" aria-hidden />
                        <span>
                          <span className="block text-[13.5px] font-medium text-fg">{it.label}</span>
                          <span className="block text-[12px] text-fg-faint">{it.desc}</span>
                        </span>
                      </Link>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </nav>

      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        <SyncBadge tone="dark" className="hidden xl:inline-flex" />
        <button type="button" onClick={() => openAsk()} className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] text-fg-dim hover:bg-white/[0.06] hover:text-fg" aria-label="Ask your plant">
          <ChatCircleText size={16} /> <span className="hidden lg:inline">Ask</span>
        </button>
        <AlertBell />
        <RoleChip />
        <div role="group" aria-label="Demo condition" className="hidden items-center rounded-full border border-white/10 p-0.5 sm:flex">
          {(["normal", "degraded"] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setScenario(s)}
              aria-pressed={scenario === s}
              className={clsx("h-7 rounded-full px-3 text-[12px] capitalize transition-colors", scenario === s ? (s === "degraded" ? "bg-[#ff8a6b] text-ink" : "bg-paper text-ink") : "text-fg-dim hover:text-fg")}
            >
              {s}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => startDemo()} className="hidden h-9 items-center gap-1.5 rounded-full px-3 text-[13px] text-fg-dim hover:bg-white/[0.06] hover:text-fg lg:inline-flex" aria-label="Watch the story">
          <FilmStrip size={16} /> Watch the story
        </button>
        <button
          type="button"
          onClick={() => setFeed(!feedOpen)}
          aria-pressed={feedOpen}
          className={clsx("relative inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] transition-colors", feedOpen ? "bg-paper text-ink" : "text-fg-dim hover:bg-white/[0.06] hover:text-fg")}
          aria-label="Agent activity"
        >
          <Robot size={16} />
          <span className="hidden lg:inline">Agents</span>
          {unseen > 0 && !feedOpen && <span className="grid h-4 min-w-4 place-items-center rounded-full bg-[#ff6b55] px-1 font-mono text-[9.5px] text-ink">{unseen}</span>}
        </button>
        <button type="button" onClick={openPalette} className="hidden h-9 items-center gap-1 rounded-full px-2.5 font-mono text-[11px] text-fg-dim hover:bg-white/[0.06] hover:text-fg md:inline-flex" title="Command palette (Ctrl K)" aria-label="Open the command palette">
          <Command size={13} weight="bold" />K
        </button>
        <button
          type="button"
          onClick={() => {
            if (confirm("Reset the demo? Work orders and approvals will be cleared on every connected device.")) reset();
          }}
          className="grid h-9 w-9 place-items-center rounded-full text-fg-dim hover:bg-white/[0.06] hover:text-fg"
          title="Reset demo"
          aria-label="Reset demo"
        >
          <ArrowCounterClockwise size={17} />
        </button>
        <button type="button" onClick={() => setSheet(true)} className="grid h-9 w-9 place-items-center rounded-full text-fg md:hidden" aria-label="Open the menu">
          <List size={19} />
        </button>
      </div>

      {/* mobile sheet */}
      <AnimatePresence>
        {sheet && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[90] overflow-y-auto bg-[#0b0d0e]/97 p-5 md:hidden">
            <div className="flex items-center justify-between">
              <span className="font-display text-[19px] font-bold uppercase tracking-[0.18em] text-fg">Karkhana</span>
              <button type="button" onClick={() => setSheet(false)} className="grid h-9 w-9 place-items-center rounded-full text-fg" aria-label="Close the menu">
                <X size={19} />
              </button>
            </div>
            {GROUPS.map((g) => (
              <div key={g.label} className="mt-6">
                <div className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-fg-faint">{g.label}</div>
                <ul className="mt-2">
                  {g.items.map((it) => (
                    <li key={it.href}>
                      <Link href={it.href} onClick={() => setSheet(false)} className="flex items-center gap-3 border-b border-white/[0.06] py-3 text-[16px] text-fg">
                        <it.icon size={18} className="text-signal" /> {it.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
