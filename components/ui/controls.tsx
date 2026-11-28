"use client";

import clsx from "clsx";
import type { ReactNode } from "react";

/** A row of pressed keys; exactly one is down. */
export function Keys<T extends string>({
  value,
  options,
  onChange,
  label,
  size = "md",
  className,
}: {
  value: T;
  options: { value: T; label: ReactNode; title?: string }[];
  onChange: (v: T) => void;
  label: string;
  size?: "sm" | "md";
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={clsx("instrument inline-flex rounded-[2px] p-0.5", className)}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={clsx(
              "flex items-center gap-1.5 rounded-[1px] font-display font-semibold uppercase tracking-[0.06em] transition-colors",
              size === "sm" ? "h-7 px-2 text-[12px]" : "h-8 px-3 text-[13px]",
              on ? "bg-paper text-ink shadow-[inset_0_-1px_0_rgb(0_0_0/0.25)]" : "text-fg-dim hover:bg-graphite-3 hover:text-fg",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Labelled machined slider with a live readout. */
export function Slide({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
  format,
  hint,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (v: number) => void;
  format?: (v: number) => string;
  hint?: string;
}) {
  const p = ((value - min) / (max - min)) * 100;
  const id = `s-${label.replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[13px] text-fg-dim">
          {label}
        </label>
        <span className="font-mono text-[12px] tabular-nums text-fg">
          {format ? format(value) : value}
          {unit && <span className="ml-1 text-[10px] text-fg-faint">{unit}</span>}
        </span>
      </div>
      <input
        id={id}
        type="range"
        className="machined"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ ["--p" as string]: `${p}%` }}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {hint && <span className="text-[11.5px] leading-snug text-fg-faint">{hint}</span>}
    </div>
  );
}

export function PanelHead({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="font-display text-[15px] font-semibold uppercase tracking-[0.08em] text-fg">{children}</h2>
      {aside}
    </div>
  );
}

export function GhostButton({ children, onClick, className, title, disabled }: { children: ReactNode; onClick?: () => void; className?: string; title?: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={clsx(
        "inline-flex h-8 items-center gap-1.5 rounded-[2px] border border-[var(--rule)] px-2.5 font-display text-[12.5px] font-semibold uppercase tracking-[0.06em] text-fg transition-colors hover:bg-graphite-3 disabled:opacity-45",
        className,
      )}
    >
      {children}
    </button>
  );
}
