"use client";

import { useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { ArrowClockwise, Plus, Trash, FloppyDisk } from "@phosphor-icons/react";
import { Slide, PanelHead, GhostButton } from "@/components/ui/controls";
import { ProvenanceMark } from "@/components/world/Marks";

/*
  Exploratory machine-placement planner. Footprints include the working zone around each machine.
  Checks are simple geometric rules; this is not certified layout engineering.
*/

type LibItem = { key: string; name: string; w: number; d: number; zone: number; kW: number; air: boolean; partsPerH: number };

const LIB: LibItem[] = [
  { key: "vmc", name: "VMC 850 class", w: 2.4, d: 2.2, zone: 1.0, kW: 15, air: true, partsPerH: 6 },
  { key: "tc", name: "Turning centre", w: 2.6, d: 1.4, zone: 1.0, kW: 11, air: true, partsPerH: 10 },
  { key: "press", name: "Power press 63 t", w: 1.6, d: 1.4, zone: 1.2, kW: 7.5, air: false, partsPerH: 300 },
  { key: "comp", name: "Screw compressor 22 kW", w: 1.5, d: 1.0, zone: 0.8, kW: 22, air: false, partsPerH: 0 },
  { key: "qc", name: "Inspection bench", w: 1.8, d: 0.9, zone: 0.8, kW: 0.5, air: false, partsPerH: 0 },
  { key: "rack", name: "Material rack", w: 2.5, d: 0.8, zone: 0.6, kW: 0, air: false, partsPerH: 0 },
];

type Placed = { id: string; key: string; x: number; y: number; rot: number };

const START: Placed[] = [
  { id: "a", key: "vmc", x: 3.5, y: 3, rot: 0 },
  { id: "b", key: "vmc", x: 8.5, y: 3, rot: 0 },
  { id: "c", key: "tc", x: 14, y: 3, rot: 0 },
  { id: "d", key: "comp", x: 20, y: 10.5, rot: 0 },
  { id: "e", key: "qc", x: 6, y: 10.5, rot: 0 },
];

function rect(p: Placed) {
  const it = LIB.find((l) => l.key === p.key)!;
  const w = p.rot % 180 ? it.d : it.w;
  const d = p.rot % 180 ? it.w : it.d;
  return { it, x0: p.x - w / 2 - it.zone, x1: p.x + w / 2 + it.zone, y0: p.y - d / 2 - it.zone, y1: p.y + d / 2 + it.zone, w, d };
}

export function LayoutPlanner() {
  const [W, setW] = useState(24);
  const [D, setD] = useState(14);
  const [aisle, setAisle] = useState(1.2);
  const [items, setItems] = useState<Placed[]>(START);
  const [sel, setSel] = useState<string | null>(null);
  const [saved, setSaved] = useState<{ name: string; count: number; kW: number; util: number; cap: number; issues: number }[]>([]);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);

  const S = 34; // px per metre
  const issues = useMemo(() => {
    const out: { ids: string[]; text: string }[] = [];
    const rs = items.map((p) => ({ p, r: rect(p) }));
    for (let i = 0; i < rs.length; i++) {
      const a = rs[i].r;
      if (a.x0 < 0 || a.y0 < 0 || a.x1 > W || a.y1 > D) out.push({ ids: [rs[i].p.id], text: `${a.it.name}: working zone extends past the wall` });
      for (let j = i + 1; j < rs.length; j++) {
        const b = rs[j].r;
        const gapX = Math.max(b.x0 - a.x1, a.x0 - b.x1);
        const gapY = Math.max(b.y0 - a.y1, a.y0 - b.y1);
        const gap = Math.max(gapX, gapY);
        if (gap < 0) out.push({ ids: [rs[i].p.id, rs[j].p.id], text: `${a.it.name} and ${b.it.name}: working zones overlap` });
        else if (gap < aisle) out.push({ ids: [rs[i].p.id, rs[j].p.id], text: `${a.it.name} and ${b.it.name}: ${gap.toFixed(1)} m clear, below the ${aisle} m aisle` });
      }
    }
    return out;
  }, [items, W, D, aisle]);

  const stats = useMemo(() => {
    const rs = items.map(rect);
    const foot = rs.reduce((s, r) => s + r.w * r.d, 0);
    const zone = rs.reduce((s, r) => s + (r.x1 - r.x0) * (r.y1 - r.y0), 0);
    const kW = rs.reduce((s, r) => s + r.it.kW, 0);
    const cap = rs.reduce((s, r) => s + r.it.partsPerH, 0) * 8 * 0.7; // one 8 h shift, 70% availability assumption
    const needsAir = rs.some((r) => r.it.air);
    const hasAir = items.some((i) => i.key === "comp");
    return { foot, zone, kW, cap, util: zone / (W * D), needsAir, hasAir };
  }, [items, W, D]);

  const bad = new Set(issues.flatMap((i) => i.ids));
  const toM = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    const k = (W * S + 40) / r.width;
    return [((e.clientX - r.left) * k - 20) / S, ((e.clientY - r.top) * k - 20) / S] as const;
  };

  return (
    <div className="mx-auto grid w-full max-w-[1560px] grid-cols-1 gap-8 px-4 py-6 md:px-8 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-headline text-[30px] font-semibold leading-[1.02] tracking-[-0.03em] text-fg md:text-[36px]">Floor layout planner</h1>
            <p className="mt-1.5 max-w-[66ch] text-[13.5px] text-fg-dim">Drag machines on the plan. Shaded margins are working zones. Rules check clearances, walls and utilities; this is exploratory, not certified layout engineering.</p>
          </div>
          <ProvenanceMark kind="simulated" />
        </div>
        <div className="overflow-x-auto">
          <svg
            ref={svg}
            viewBox={`0 0 ${W * S + 40} ${D * S + 40}`}
            className="mat-board block w-full min-w-[640px] touch-none select-none rounded-[2px]"
            onPointerMove={(e) => {
              const d = drag.current;
              if (!d) return;
              const [mx, my] = toM(e);
              setItems((xs) => xs.map((p) => (p.id === d.id ? { ...p, x: Math.round((mx - d.dx) * 10) / 10, y: Math.round((my - d.dy) * 10) / 10 } : p)));
            }}
            onPointerUp={() => (drag.current = null)}
            onPointerLeave={() => (drag.current = null)}
            role="application"
            aria-label="Shed floor plan"
          >
            <rect x={20} y={20} width={W * S} height={D * S} fill="#202425" stroke="#5a5f5f" strokeWidth={3} />
            {Array.from({ length: Math.floor(W / 4) + 1 }).map((_, i) => (
              <text key={i} x={20 + i * 4 * S} y={14} fill="#7c7c75" fontSize="10" fontFamily="var(--font-geist-mono)">
                {i * 4} m
              </text>
            ))}
            {items.map((p) => {
              const r = rect(p);
              const on = sel === p.id;
              return (
                <g
                  key={p.id}
                  className="cursor-grab"
                  onPointerDown={(e) => {
                    (e.target as Element).setPointerCapture?.(e.pointerId);
                    const [mx, my] = toM(e);
                    drag.current = { id: p.id, dx: mx - p.x, dy: my - p.y };
                    setSel(p.id);
                  }}
                >
                  <rect x={20 + r.x0 * S} y={20 + r.y0 * S} width={(r.x1 - r.x0) * S} height={(r.y1 - r.y0) * S} fill={bad.has(p.id) ? "rgba(196,107,90,0.18)" : "rgba(185,208,203,0.07)"} stroke={bad.has(p.id) ? "#c46b5a" : "rgba(185,208,203,0.35)"} strokeDasharray="4 3" />
                  <rect x={20 + (p.x - r.w / 2) * S} y={20 + (p.y - r.d / 2) * S} width={r.w * S} height={r.d * S} fill={on ? "#dedbd0" : "#c8c5b9"} stroke={on ? "#b9d0cb" : "#7c7c75"} strokeWidth={on ? 2 : 1} />
                  <text x={20 + p.x * S} y={20 + p.y * S + 4} textAnchor="middle" fill="#1c1f20" fontSize="11" fontWeight={600} fontFamily="var(--font-barlow-condensed)">
                    {r.it.name.split(" ")[0]}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {LIB.map((l) => (
            <GhostButton key={l.key} onClick={() => setItems((xs) => [...xs, { id: Math.random().toString(36).slice(2, 7), key: l.key, x: W / 2, y: D / 2, rot: 0 }])}>
              <Plus size={13} /> {l.name}
            </GhostButton>
          ))}
        </div>
      </div>

      <aside className="flex flex-col gap-6">
        <div className="flex flex-col gap-3">
          <PanelHead>Shed</PanelHead>
          <Slide label="Width" value={W} min={12} max={40} step={1} unit="m" onChange={setW} />
          <Slide label="Depth" value={D} min={8} max={24} step={1} unit="m" onChange={setD} />
          <Slide label="Minimum aisle" value={aisle} min={0.8} max={3} step={0.1} unit="m" onChange={setAisle} />
        </div>
        {sel && (
          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--rule)] pt-4">
            <span className="mr-auto text-[13.5px] text-fg">{rect(items.find((i) => i.id === sel)!).it.name}</span>
            <GhostButton onClick={() => setItems((xs) => xs.map((p) => (p.id === sel ? { ...p, rot: (p.rot + 90) % 360 } : p)))}>
              <ArrowClockwise size={14} /> Rotate
            </GhostButton>
            <GhostButton
              onClick={() => {
                setItems((xs) => xs.filter((p) => p.id !== sel));
                setSel(null);
              }}
            >
              <Trash size={14} /> Remove
            </GhostButton>
          </div>
        )}
        <div className="border-t border-[var(--rule)] pt-4">
          <PanelHead aside={<ProvenanceMark kind="calculated" />}>Scenario</PanelHead>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 font-mono text-[13px] text-fg">
            <Pair k="Floor area" v={`${W * D} m²`} />
            <Pair k="Machines" v={String(items.length)} />
            <Pair k="Footprint" v={`${stats.foot.toFixed(0)} m²`} />
            <Pair k="With work zones" v={`${Math.round(stats.util * 100)}% of floor`} />
            <Pair k="Connected load" v={`${stats.kW.toFixed(1)} kW`} />
            <Pair k="Capacity" v={`${Math.round(stats.cap)} parts/shift`} hint="70% availability assumed" />
          </dl>
        </div>
        <div className="border-t border-[var(--rule)] pt-4">
          <PanelHead>Constraints</PanelHead>
          <ul className="mt-2 flex flex-col gap-1.5 text-[13px] leading-snug">
            {stats.needsAir && !stats.hasAir && <li className="text-inspect">Machines need compressed air but no compressor is placed.</li>}
            {issues.length === 0 && !(stats.needsAir && !stats.hasAir) && <li className="text-ok">No clearance or wall conflicts.</li>}
            {issues.map((i) => (
              <li key={i.text} className={clsx("text-inspect")}>
                {i.text}
              </li>
            ))}
          </ul>
          <GhostButton className="mt-3" onClick={() => setSaved((s) => [{ name: `Layout ${s.length + 1}`, count: items.length, kW: stats.kW, util: stats.util, cap: stats.cap, issues: issues.length }, ...s].slice(0, 4))}>
            <FloppyDisk size={14} /> Save to compare
          </GhostButton>
          {saved.length > 0 && (
            <table className="mt-3 w-full text-left text-[12.5px]">
              <thead className="text-fg-faint">
                <tr>
                  <th className="py-1 font-normal">Layout</th>
                  <th className="py-1 text-right font-normal">Machines</th>
                  <th className="py-1 text-right font-normal">kW</th>
                  <th className="py-1 text-right font-normal">Parts/shift</th>
                  <th className="py-1 text-right font-normal">Issues</th>
                </tr>
              </thead>
              <tbody className="font-mono text-fg">
                {saved.map((s) => (
                  <tr key={s.name} className="border-t border-[var(--rule)]">
                    <td className="py-1 font-sans">{s.name}</td>
                    <td className="py-1 text-right">{s.count}</td>
                    <td className="py-1 text-right">{s.kW.toFixed(0)}</td>
                    <td className="py-1 text-right">{Math.round(s.cap)}</td>
                    <td className="py-1 text-right">{s.issues}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </aside>
    </div>
  );
}

function Pair({ k, v, hint }: { k: string; v: string; hint?: string }) {
  return (
    <div className="flex flex-col">
      <dt className="font-sans text-[11.5px] text-fg-faint">{k}</dt>
      <dd className="tabular-nums">{v}</dd>
      {hint && <span className="font-sans text-[10.5px] text-fg-faint">{hint}</span>}
    </div>
  );
}
