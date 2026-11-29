"use client";

import type { ReactNode } from "react";
import clsx from "clsx";

/* Small building blocks shared by the operations pages (machines, alerts, jobs, settings). */

export const TAG_STYLE: Record<string, string> = {
  ok: "bg-[#2f8a57]/20 text-[#7ddca3] border-[#2f8a57]/50",
  learning: "bg-[#3c7d8c]/20 text-[#8fd3e2] border-[#3c7d8c]/50",
  inspect: "bg-[#d99a2b]/15 text-[#f0c46a] border-[#d99a2b]/50",
  attention: "bg-[#e07a2e]/20 text-[#ffab6b] border-[#e07a2e]/60",
  stop: "bg-[#e0573b]/25 text-[#ff8a6b] border-[#e0573b]/70",
  offline: "bg-white/[0.05] text-fg-faint border-white/15",
  info: "bg-[#3c7d8c]/20 text-[#8fd3e2] border-[#3c7d8c]/50",
  warning: "bg-[#d99a2b]/15 text-[#f0c46a] border-[#d99a2b]/50",
  critical: "bg-[#e0573b]/25 text-[#ff8a6b] border-[#e0573b]/70",
  draft: "bg-white/[0.05] text-fg-dim border-white/15",
  approved: "bg-[#2f8a57]/20 text-[#7ddca3] border-[#2f8a57]/50",
  "in-progress": "bg-[#3c7d8c]/20 text-[#8fd3e2] border-[#3c7d8c]/50",
  completed: "bg-white/[0.06] text-fg border-white/20",
  deferred: "bg-[#d99a2b]/15 text-[#f0c46a] border-[#d99a2b]/50",
  rejected: "bg-[#e0573b]/15 text-[#ff8a6b] border-[#e0573b]/40",
};

export function Pill({ v, children, className }: { v: string; children?: ReactNode; className?: string }) {
  return <span className={clsx("inline-flex h-6 items-center rounded-full border px-2.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em]", TAG_STYLE[v] ?? TAG_STYLE.offline, className)}>{children ?? v}</span>;
}

export function Card({ children, className, onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  return (
    <div onClick={onClick} className={clsx("rounded-[16px] border border-white/[0.08] bg-[#111516] p-4", onClick && "cursor-pointer transition-colors hover:border-white/20", className)}>
      {children}
    </div>
  );
}

export function H({ k, title, right }: { k?: string; title: string; right?: ReactNode }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <div>
        {k && <div className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-brass">{k}</div>}
        <h2 className="font-headline text-[19px] font-semibold tracking-[-0.01em] text-fg">{title}</h2>
      </div>
      {right}
    </div>
  );
}

export function Btn({ children, onClick, tone = "ghost", disabled, type = "button", className, title }: { children: ReactNode; onClick?: () => void; tone?: "primary" | "ghost" | "danger"; disabled?: boolean; type?: "button" | "submit"; className?: string; title?: string }) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={clsx(
        "inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40",
        tone === "primary" && "bg-paper text-ink hover:bg-white",
        tone === "ghost" && "border border-white/15 text-fg hover:bg-white/[0.06]",
        tone === "danger" && "border border-[#e0573b]/50 text-[#ff8a6b] hover:bg-[#e0573b]/10",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="text-[12px] text-fg-dim">{label}</span>
      <div className="mt-1">{children}</div>
      {hint && <span className="mt-1 block text-[11px] text-fg-faint">{hint}</span>}
    </label>
  );
}

export const inputCls = "h-9 w-full rounded-[9px] border border-white/10 bg-black/30 px-3 text-[13.5px] text-fg outline-none focus:border-brass";

export function Stat({ v, l, tone }: { v: ReactNode; l: string; tone?: string }) {
  return (
    <div className="rounded-[12px] bg-white/[0.03] px-3 py-2.5">
      <div className={clsx("font-headline text-[22px] font-semibold tabular-nums", tone ?? "text-fg")}>{v}</div>
      <div className="text-[11.5px] text-fg-dim">{l}</div>
    </div>
  );
}

/** Line chart of a numeric series, with an optional threshold line. */
export function Spark({ points, color = "#e0c27e", height = 64, threshold, label }: { points: { t: number; v: number }[]; color?: string; height?: number; threshold?: number; label?: string }) {
  if (points.length < 2) return <div className="grid place-items-center rounded-[10px] bg-black/20 text-[12px] text-fg-faint" style={{ height }}>{label ? `${label}: ` : ""}no data yet</div>;
  const W = 300;
  const t0 = points[0].t, t1 = points[points.length - 1].t;
  const vals = points.map((p) => p.v).concat(threshold ?? []);
  const lo = Math.min(...vals), hi = Math.max(...vals);
  const x = (t: number) => ((t - t0) / Math.max(1, t1 - t0)) * W;
  const y = (v: number) => height - 6 - ((v - lo) / Math.max(1e-9, hi - lo)) * (height - 14);
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join(" ");
  return (
    <div className="relative">
      {label && <div className="absolute left-2 top-1 font-mono text-[10px] text-fg-faint">{label}</div>}
      <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" className="w-full rounded-[10px] bg-black/20" style={{ height }}>
        {threshold !== undefined && <line x1={0} x2={W} y1={y(threshold)} y2={y(threshold)} stroke="#d99a2b" strokeDasharray="4 4" strokeWidth={1} />}
        <path d={d} fill="none" stroke={color} strokeWidth={1.6} vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="absolute bottom-1 right-2 font-mono text-[10px] text-fg-dim">{points[points.length - 1].v.toFixed(points[points.length - 1].v < 10 ? 2 : 0)}</div>
    </div>
  );
}

export const ago = (ts?: number) => {
  if (!ts) return "never";
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} d ago`;
};

export function Notice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warn" | "ok" }) {
  return <div className={clsx("rounded-[10px] border px-3 py-2 text-[13px] leading-snug", tone === "warn" ? "border-[#d99a2b]/40 bg-[#d99a2b]/10 text-fg" : tone === "ok" ? "border-[#2f8a57]/40 bg-[#2f8a57]/10 text-fg" : "border-white/10 bg-white/[0.03] text-fg-dim")}>{children}</div>;
}
