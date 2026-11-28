"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { ArrowCounterClockwise, Command } from "@phosphor-icons/react";
import { openPalette } from "./CommandPalette";
import { useKarkhana } from "@/lib/store";
import { SyncBadge } from "./SyncBadge";

const WORKSPACES = [
  { href: "/floor", label: "Floor" },
  { href: "/live", label: "Live" },
  { href: "/inspect", label: "Inspect" },
  { href: "/signals", label: "Signals" },
  { href: "/diagnosis", label: "Diagnosis" },
  { href: "/maintenance", label: "Maintenance" },
  { href: "/growth", label: "Growth Lab" },
  { href: "/energy", label: "Energy" },
  { href: "/onboard", label: "Add machine" },
  { href: "/data", label: "Import" },
  { href: "/vision", label: "Vision" },
  { href: "/flow", label: "Line flow" },
  { href: "/owner", label: "Owner phone" },
];

export function TopRail() {
  const path = usePathname();
  const scenario = useKarkhana((s) => s.scenario);
  const setScenario = useKarkhana((s) => s.setScenario);
  const reset = useKarkhana((s) => s.reset);
  if (path === "/" || path.startsWith("/owner")) return null;

  return (
    <header className="mat-aluminium relative z-40 flex h-14 shrink-0 items-center gap-4 pl-4 pr-3 md:pl-6">
      <Link href="/" className="engraved shrink-0 font-display text-[21px] font-bold uppercase tracking-[0.14em]" aria-label="Karkhana AI, home">
        Karkhana
      </Link>
      <span aria-hidden className="h-6 w-px shrink-0 bg-ink/25" />
      <nav aria-label="Workspaces" className="no-scrollbar -mb-px flex min-w-0 flex-1 items-stretch self-stretch overflow-x-auto">
        {WORKSPACES.map((w) => {
          const active = path.startsWith(w.href);
          return (
            <Link
              key={w.href}
              href={w.href}
              aria-current={active ? "page" : undefined}
              className={clsx(
                "engraved relative flex shrink-0 items-center px-2.5 font-display text-[14px] font-semibold uppercase tracking-[0.06em] transition-colors xl:px-3",
                active ? "text-ink" : "text-ink-soft hover:text-ink",
              )}
            >
              {w.label}
              {active && <span aria-hidden className="absolute inset-x-2 bottom-0 h-[3px] bg-ink" />}
            </Link>
          );
        })}
      </nav>

      <div className="flex shrink-0 items-center gap-2">
        <SyncBadge className="hidden 2xl:inline-flex" />
        <div role="group" aria-label="Demo condition" className="hidden items-center rounded-[2px] bg-ink/10 p-0.5 sm:flex">
          {(["normal", "degraded"] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setScenario(s)}
              aria-pressed={scenario === s}
              className={clsx(
                "h-8 rounded-[1px] px-2.5 font-display text-[12.5px] font-semibold uppercase tracking-[0.06em] transition-colors",
                scenario === s ? "bg-graphite text-paper" : "engraved text-ink-soft hover:text-ink",
              )}
            >
              {s}
            </button>
          ))}
        </div>
        <button type="button" onClick={openPalette} className="engraved hidden h-9 items-center gap-1 rounded-[2px] px-2 font-mono text-[11px] hover:bg-ink/10 md:inline-flex" title="Command palette (Ctrl K)" aria-label="Open the command palette">
          <Command size={14} weight="bold" />K
        </button>
        <button
          type="button"
          onClick={() => {
            if (confirm("Reset the demo? Work orders and approvals will be cleared on every connected device.")) reset();
          }}
          className="engraved grid h-9 w-9 place-items-center rounded-[2px] hover:bg-ink/10"
          title="Reset demo"
          aria-label="Reset demo"
        >
          <ArrowCounterClockwise size={18} weight="bold" />
        </button>
      </div>
    </header>
  );
}
