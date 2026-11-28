"use client";

import { useCallback, useEffect, useState } from "react";

export type Rule = {
  /** value of data-rule on the source element */
  from: string;
  /** value of data-rule on the target element */
  to: string;
  /** which side of the source the leader leaves from */
  exit?: "right" | "bottom";
  /** data-rule of a corridor element; the leader travels along its vertical centre */
  via?: string;
};

type Seg = { d: string; a: [number, number]; b: [number, number] };

/**
 * The ruling engine: draws one-pixel leaders with square detents between
 * live element boxes, re-solving on resize and scroll. It is how the
 * interface points from a claim to the thing that proves it.
 */
export function RulingLayer({
  rules,
  color = "var(--signal)",
  minWidth = 0,
}: {
  rules: Rule[];
  color?: string;
  /** below this viewport width the layout stacks and leaders are not drawn */
  minWidth?: number;
}) {
  const [segs, setSegs] = useState<Seg[]>([]);

  const solve = useCallback(() => {
    const next: Seg[] = [];
    if (window.innerWidth < minWidth) {
      setSegs(next);
      return;
    }
    for (const r of rules) {
      const a = document.querySelector<HTMLElement>(`[data-rule="${r.from}"]`);
      const b = document.querySelector<HTMLElement>(`[data-rule="${r.to}"]`);
      if (!a || !b) continue;
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      if (ra.width === 0 || rb.width === 0) continue;
      const snap = (v: number) => Math.round(v) + 0.5;
      const corridor = r.via ? document.querySelector<HTMLElement>(`[data-rule="${r.via}"]`) : null;
      if (corridor) {
        const rc = corridor.getBoundingClientRect();
        const cy = snap(rc.top + rc.height / 2);
        const above = ra.top > cy;
        const ax = snap(ra.left + ra.width / 2);
        const ay = snap(above ? ra.top - 4 : ra.bottom + 4);
        const bx = snap(rb.left - 6);
        const by = snap(Math.min(Math.max(cy, rb.top + 18), rb.bottom - 18));
        const turn = snap(bx - 14);
        next.push({ d: `M${ax} ${ay} V${cy} H${turn} V${by} H${bx}`, a: [ax, ay], b: [bx, by] });
        continue;
      }
      if ((r.exit ?? "right") === "right") {
        const ax = snap(ra.right + 6);
        const ay = snap(ra.top + ra.height / 2);
        const bx = snap(rb.left - 6);
        const by = snap(Math.min(Math.max(ay, rb.top + 18), rb.bottom - 18));
        const mx = snap(ax + Math.max(16, (bx - ax) * 0.5));
        next.push({ d: `M${ax} ${ay} H${mx} V${by} H${bx}`, a: [ax, ay], b: [bx, by] });
      } else {
        const ax = snap(ra.left + ra.width / 2);
        const ay = snap(ra.bottom + 6);
        const bx = snap(rb.left + rb.width / 2);
        const by = snap(rb.top - 6);
        const my = snap(ay + (by - ay) * 0.5);
        next.push({ d: `M${ax} ${ay} V${my} H${bx} V${by}`, a: [ax, ay], b: [bx, by] });
      }
    }
    setSegs(next);
  }, [rules, minWidth]);

  useEffect(() => {
    let raf = 0;
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(solve);
    };
    schedule();
    const ro = new ResizeObserver(schedule);
    ro.observe(document.body);
    window.addEventListener("resize", schedule);
    document.addEventListener("scroll", schedule, { capture: true, passive: true });
    const t = window.setTimeout(schedule, 400); // after fonts and entrance motion settle
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("resize", schedule);
      document.removeEventListener("scroll", schedule, { capture: true });
      window.clearTimeout(t);
    };
  }, [solve]);

  return (
    <svg aria-hidden className="pointer-events-none fixed inset-0 z-30 h-full w-full" shapeRendering="crispEdges">
      {segs.map((s, i) => (
        <g key={i} stroke={color} fill="none" strokeWidth={1}>
          <path d={s.d} />
          <rect x={s.a[0] - 2.5} y={s.a[1] - 2.5} width={5} height={5} fill={color} stroke="none" />
          <rect x={s.b[0] - 3} y={s.b[1] - 3} width={6} height={6} fill="var(--graphite)" />
        </g>
      ))}
    </svg>
  );
}
