import clsx from "clsx";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import type { Provenance } from "@/lib/schema";

const PROV: Record<Provenance, string> = {
  observed: "Observed",
  calculated: "Calculated",
  inferred: "Inferred",
  simulated: "Simulated",
};

/** A small stamped mark that says where a value came from. */
export function ProvenanceMark({ kind, onPlate = false, className }: { kind: Provenance; onPlate?: boolean; className?: string }) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 rounded-[1px] border px-1.5 py-[1px] font-mono text-[9.5px] uppercase leading-[1.5]",
        onPlate ? "border-ink/40 text-ink-soft" : "border-brass/60 text-brass",
        className,
      )}
      title={`${PROV[kind]} value`}
    >
      {PROV[kind]}
    </span>
  );
}

/** Pressed-metal key: the product's button. */
export function KeyButton({
  children,
  tone = "metal",
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { children: ReactNode; tone?: "metal" | "graphite" }) {
  return (
    <button
      className={clsx(
        "group relative inline-flex h-10 items-center justify-center gap-2 rounded-[2px] px-4 font-display text-[14px] font-semibold uppercase tracking-[0.08em] transition-[transform,box-shadow,background-color] duration-150 ease-out active:translate-y-px disabled:cursor-not-allowed disabled:opacity-55",
        tone === "metal"
          ? "mat-aluminium engraved hover:brightness-[1.04]"
          : "border border-[var(--rule)] bg-graphite-3 text-fg shadow-[inset_0_1px_0_rgb(255_255_255/0.06),0_1px_2px_rgb(0_0_0/0.4)] hover:bg-steel",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
