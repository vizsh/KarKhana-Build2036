import clsx from "clsx";
import type { HTMLAttributes, ReactNode } from "react";

/** Four rivet heads, inset from the plate corners. */
export function Rivets({ inset = 8 }: { inset?: number }) {
  const pos = [
    { top: inset, left: inset },
    { top: inset, right: inset },
    { bottom: inset, left: inset },
    { bottom: inset, right: inset },
  ];
  return (
    <>
      {pos.map((p, i) => (
        <span key={i} aria-hidden className="rivet pointer-events-none absolute" style={p} />
      ))}
    </>
  );
}

type PlateProps = HTMLAttributes<HTMLDivElement> & {
  children: ReactNode;
  rivets?: boolean;
  /** rivet inset in px */
  inset?: number;
  as?: "div" | "section" | "header" | "aside" | "article";
};

/** An etched aluminium plate: the base surface of the interface. */
export function Plate({ children, rivets = true, inset = 8, className, as = "div", ...rest }: PlateProps) {
  const Tag = as;
  return (
    <Tag className={clsx("mat-aluminium relative rounded-[2px]", className)} {...rest}>
      {rivets && <Rivets inset={inset} />}
      {children}
    </Tag>
  );
}

/** Engraved label text, set in the condensed engraving face. */
export function Engraved({
  children,
  className,
  as = "span",
}: {
  children: ReactNode;
  className?: string;
  as?: "span" | "h1" | "h2" | "h3" | "p" | "div";
}) {
  const T = as;
  return <T className={clsx("engraved font-display uppercase", className)}>{children}</T>;
}

/** A small engraved key/value row used on nameplates. */
export function PlateField({ label, value, unit }: { label: string; value: ReactNode; unit?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span className="engraved font-display text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-soft">
        {label}
      </span>
      <span className="engraved font-mono text-[12.5px] tabular-nums">
        {value}
        {unit && <span className="ml-1 text-[10px] text-ink-soft">{unit}</span>}
      </span>
    </div>
  );
}
