"use client";

import { useMemo, useState } from "react";
import { useReducedMotion } from "motion/react";
import Link from "next/link";
import { energyModel } from "@/lib/energy";
import { inr } from "@/lib/engine/decision";
import { Slide, PanelHead } from "@/components/ui/controls";
import { ProvenanceMark } from "@/components/world/Marks";
import { DemandGuard } from "./DemandGuard";

type Node = { id: string; label: string; value: number; col: 0 | 1 | 2; color: string };
type Link_ = { from: string; to: string; value: number; color: string };

export function EnergyWorkspace() {
  const [tariff, setTariff] = useState(8);
  const [solarKWhDay, setSolar] = useState(0);
  const [days, setDays] = useState(300);
  const m = useMemo(() => energyModel({ tariff, solarKWhDay, days }), [tariff, solarKWhDay, days]);

  const groups = ["Production", "Utilities", "Building"] as const;
  const groupTotal = (g: string) => m.rows.filter((r) => r.group === g).reduce((s, r) => s + r.total, 0);
  const nodes: Node[] = [
    { id: "grid", label: "Grid", value: m.grid, col: 0, color: "#777c7a" },
    ...(m.solar > 0 ? [{ id: "solar", label: "Rooftop solar", value: m.solar, col: 0 as const, color: "#b99b70" }] : []),
    ...groups.map((g) => ({ id: g, label: g, value: groupTotal(g), col: 1 as const, color: "#8a9692" })),
    { id: "productive", label: "Productive work", value: m.productive, col: 2, color: "#9aae90" },
    { id: "idle", label: "Idle running", value: m.idle, col: 2, color: "#db8d69" },
    { id: "offhour", label: "Off-hour load (leaks)", value: m.offHour, col: 2, color: "#c46b5a" },
  ];
  const links: Link_[] = [];
  for (const g of groups) {
    const t = groupTotal(g);
    const sShare = m.total ? m.solar / m.total : 0;
    links.push({ from: "grid", to: g, value: t * (1 - sShare), color: "rgba(119,124,122,0.45)" });
    if (m.solar > 0) links.push({ from: "solar", to: g, value: t * sShare, color: "rgba(185,155,112,0.5)" });
    const rows = m.rows.filter((r) => r.group === g);
    links.push({ from: g, to: "productive", value: rows.reduce((s, r) => s + r.productive, 0), color: "rgba(154,174,144,0.45)" });
    const idle = rows.reduce((s, r) => s + r.idle, 0);
    if (idle > 0) links.push({ from: g, to: "idle", value: idle, color: "rgba(219,141,105,0.5)" });
    const off = rows.reduce((s, r) => s + r.offHour, 0);
    if (off > 0) links.push({ from: g, to: "offhour", value: off, color: "rgba(196,107,90,0.55)" });
  }

  return (
    <div className="mx-auto grid w-full max-w-[1560px] grid-cols-1 gap-x-10 gap-y-8 px-4 py-6 md:px-8 xl:grid-cols-[minmax(0,1fr)_340px]">
      <header className="xl:col-span-2">
        <h1 className="font-headline text-[34px] font-semibold leading-[1.02] tracking-[-0.03em] text-fg md:text-[42px]">
          {Math.round(m.total).toLocaleString("en-IN")} kWh a day. {Math.round(((m.idle + m.offHour) / m.total) * 100)}% does no work.
        </h1>
        <p className="mt-2 max-w-[72ch] text-[14.5px] leading-relaxed text-fg-dim">
          Where the demo plant&apos;s electricity goes on a typical two-shift day. Loads come from the scenario&apos;s rated power, load factors and hours, all stated below; once panel clamps are fitted, these become measured.
        </p>
      </header>

      <div className="min-w-0">
        <div className="mb-2 flex items-center justify-between">
          <PanelHead>Energy flow, kWh per day</PanelHead>
          <ProvenanceMark kind="simulated" />
        </div>
        <Sankey nodes={nodes} links={links} />

        <div className="mt-8">
          <DemandGuard />
        </div>

        <div className="mt-8">
          <PanelHead>By machine</PanelHead>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-[13px]">
              <thead className="text-fg-faint">
                <tr>
                  <th className="py-1.5 font-normal">Consumer</th>
                  <th className="py-1.5 text-right font-normal">Rated</th>
                  <th className="py-1.5 text-right font-normal">Productive</th>
                  <th className="py-1.5 text-right font-normal">Idle</th>
                  <th className="py-1.5 text-right font-normal">Off-hour</th>
                  <th className="py-1.5 pl-6 font-normal">Share of the day</th>
                </tr>
              </thead>
              <tbody className="font-mono text-fg">
                {m.rows.map((r) => (
                  <tr key={r.id} className="border-t border-[var(--rule)]">
                    <td className="py-2 font-sans">{r.name}</td>
                    <td className="py-2 text-right">{r.ratedKW} kW</td>
                    <td className="py-2 text-right">{r.productive.toFixed(0)}</td>
                    <td className="py-2 text-right text-inspect">{r.idle ? r.idle.toFixed(0) : ""}</td>
                    <td className="py-2 text-right text-stop">{r.offHour ? r.offHour.toFixed(0) : ""}</td>
                    <td className="py-2 pl-6">
                      <span className="flex h-2.5 items-stretch" style={{ width: `${(r.total / Math.max(...m.rows.map((x) => x.total))) * 100}%` }}>
                        <span style={{ flex: r.productive, background: "#9aae90" }} />
                        <span style={{ flex: r.idle, background: "#db8d69" }} />
                        <span style={{ flex: r.offHour, background: "#c46b5a" }} />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[12px] text-fg-faint">Coincident peak demand at shift start: about {m.peakKW.toFixed(0)} kW (all machines at their running load plus the compressor at full load).</p>
        </div>
      </div>

      <aside className="flex flex-col gap-6">
        <div className="flex flex-col gap-3">
          <PanelHead>Assumptions</PanelHead>
          <Slide label="Energy charge" value={tariff} min={4} max={14} step={0.1} unit="₹/kWh" onChange={setTariff} format={(v) => v.toFixed(1)} hint="Use the per-unit rate from your bill; this is a demo value." />
          <Slide label="Working days a year" value={days} min={250} max={360} step={1} onChange={setDays} />
          <Slide label="Rooftop solar used on site" value={solarKWhDay} min={0} max={1400} step={10} unit="kWh/day" onChange={setSolar} hint="Size it in the Growth Lab, then enter the daily figure." />
          <Link href="/growth" className="text-[13px] text-signal underline-offset-4 hover:underline">
            Open the Growth Lab
          </Link>
        </div>
        <div className="flex flex-col gap-4 border-t border-[var(--rule)] pt-5">
          <PanelHead aside={<ProvenanceMark kind="calculated" />}>Opportunities</PanelHead>
          {m.opportunities.map((o) => (
            <div key={o.id} className="mat-paper px-4 py-3 text-ink">
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-display text-[15px] font-semibold uppercase tracking-[0.04em]">{o.title}</span>
                {o.rupeesYear > 0 && <span className="font-mono text-[12px]">{inr(o.rupeesYear)}/yr</span>}
              </div>
              <p className="mt-1 text-[13px] leading-snug">{o.detail}</p>
              <p className="mt-1 font-mono text-[10px] text-ink-soft">
                {o.kWhDay > 0 ? `${o.kWhDay.toFixed(0)} kWh/day. ` : ""}Basis: {o.basis}
              </p>
            </div>
          ))}
          <p className="text-[11.5px] leading-snug text-fg-faint">Estimates on stated assumptions, not measured savings. Verify with a clamp on each feeder for a week.</p>
        </div>
      </aside>
    </div>
  );
}

function Sankey({ nodes, links }: { nodes: Node[]; links: Link_[] }) {
  const reduce = useReducedMotion();
  const W = 900;
  const H = 420;
  const colX = [40, W / 2 - 60, W - 240];
  const nodeW = 14;
  const gap = 26;
  const maxCol = Math.max(...[0, 1, 2].map((c) => nodes.filter((n) => n.col === c).reduce((s, n) => s + n.value, 0)));
  const k = (H - 40 - gap * 3) / (maxCol || 1);
  // layout: node boxes, then link paths with their stacked offsets
  const pos = new Map<string, { x: number; y: number; h: number }>();
  for (const c of [0, 1, 2]) {
    const ns = nodes.filter((n) => n.col === c);
    const tot = ns.reduce((s, n) => s + n.value * k, 0) + gap * (ns.length - 1);
    let y = (H - tot) / 2;
    for (const n of ns) {
      const h = Math.max(2, n.value * k);
      pos.set(n.id, { x: colX[c], y, h });
      y += h + gap;
    }
  }
  const outY = new Map<string, number>([...pos].map(([id, p]) => [id, p.y]));
  const inY = new Map<string, number>([...pos].map(([id, p]) => [id, p.y]));
  const paths = links.map((l) => {
    const a = pos.get(l.from)!;
    const b = pos.get(l.to)!;
    const w = Math.max(1, l.value * k);
    const y0 = (outY.get(l.from) ?? a.y) + w / 2;
    const y1 = (inY.get(l.to) ?? b.y) + w / 2;
    outY.set(l.from, (outY.get(l.from) ?? a.y) + w);
    inY.set(l.to, (inY.get(l.to) ?? b.y) + w);
    const x0 = a.x + nodeW;
    const x1 = b.x;
    const mx = (x0 + x1) / 2;
    const loss = l.to === "idle" || l.to === "offhour";
    return { d: `M${x0} ${y0} C${mx} ${y0} ${mx} ${y1} ${x1} ${y1}`, w, color: l.color, loss, value: l.value };
  });
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Energy flow diagram with moving particles proportional to power">
      {paths.map((p, i) => (
        <path key={i} id={`flow-${i}`} d={p.d} stroke={p.color} strokeWidth={p.w} fill="none" />
      ))}
      {!reduce &&
        paths.map((p, i) => {
          // particle count proportional to energy; speed fixed so density reads as power
          const n = Math.max(1, Math.min(18, Math.round(p.w / 5)));
          const dur = p.loss ? 3.2 : 4.2;
          return (
            <g key={`p${i}`}>
              {Array.from({ length: n }, (_, j) => {
                const spread = ((j * 7919) % 100) / 100 - 0.5;
                return (
                  <circle key={j} r={p.loss ? 2.4 : 1.9} cy={spread * p.w * 0.8} fill={p.loss ? "#ffb07a" : "#e8f6f1"} opacity={p.loss ? 0.95 : 0.7}>
                    <animateMotion dur={`${dur}s`} begin={`${(-j * dur) / n}s`} repeatCount="indefinite">
                      <mpath href={`#flow-${i}`} />
                    </animateMotion>
                  </circle>
                );
              })}
            </g>
          );
        })}
      {nodes.map((n) => {
        const p = pos.get(n.id)!;
        return (
          <g key={n.id}>
            <rect x={p.x} y={p.y} width={nodeW} height={p.h} rx={2} fill={n.color} />
            <text x={p.x + nodeW + 8} y={p.y + p.h / 2 - 3} fill="#e5e1d4" fontSize="13" fontFamily="var(--font-geist)">
              {n.label}
            </text>
            <text x={p.x + nodeW + 8} y={p.y + p.h / 2 + 12} fill="#a8a69d" fontSize="11" fontFamily="var(--font-geist-mono)">
              {Math.round(n.value)} kWh
            </text>
          </g>
        );
      })}
    </svg>
  );
}
