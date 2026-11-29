"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { ArrowRight, CheckCircle, CheckSquare, Circle, Clock, Package, Play, Square, UserPlus, Wrench, Lightning, Gauge, Hourglass, Warning } from "@phosphor-icons/react";
import { api } from "@/lib/live";
import { useSession } from "@/lib/session";
import { inr } from "@/lib/engine/decision";
import { Btn, Field, inputCls, Notice, Pill, ago } from "@/components/ops/ui";
import type { WorkOrder } from "@/lib/store";
import { pokeSync } from "@/lib/sync";

type Part = { id: string; name: string; sku: string; stock: number; reorderLevel: number; unitCost: number; leadDays: number; supplier?: string; reorder: boolean };
type Rel = { machineId: string; name: string; failures: number; repairs: number; runHours: number; mtbfH: number | null; mttrH: number | null; availability: number | null };

const LANES: { key: string; title: string; hint: string; match: (w: WorkOrder) => boolean; tone: string }[] = [
  { key: "draft", title: "Awaiting approval", hint: "owner decides", match: (w) => w.status === "draft", tone: "#a8a69d" },
  { key: "approved", title: "Approved", hint: "ready to start", match: (w) => w.status === "approved", tone: "#7ddca3" },
  { key: "in-progress", title: "In progress", hint: "on the machine", match: (w) => w.status === "in-progress", tone: "#8fd3e2" },
  { key: "completed", title: "Done", hint: "last 90 days", match: (w) => w.status === "completed", tone: "#b99b70" },
];
const PRIORITY: Record<string, string> = { urgent: "#ff8a6b", high: "#ffab6b", normal: "#b99b70", low: "#7c7c75" };
const initials = (n?: string) => (n ? n.replace(/\(.*\)/, "").trim().split(/\s+/).map((x) => x[0]).join("").slice(0, 2).toUpperCase() : "?");
const progress = (w: WorkOrder) => (w.checklist?.length ? w.checklist.filter((c) => c.done).length / w.checklist.length : w.status === "completed" ? 1 : 0);
const fmtH = (h: number | null) => (h == null ? "–" : h >= 100 ? `${Math.round(h)} h` : `${h.toFixed(1)} h`);

/** Work orders as a board: approval, assignment, checklists, completion with spares, and reliability. */
export function JobsWorkspace() {
  const session = useSession((s) => s.session);
  const manager = session?.role === "owner" || session?.role === "supervisor";
  const [wos, setWos] = useState<WorkOrder[]>([]);
  const [parts, setParts] = useState<Part[]>([]);
  const [rel, setRel] = useState<Rel[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [completing, setCompleting] = useState<WorkOrder | null>(null);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    const [a, b, c] = await Promise.all([api<{ workOrders: WorkOrder[] }>("/api/v1/workorders"), api<{ parts: Part[] }>("/api/v1/parts"), api<{ machines: Rel[] }>("/api/v1/reliability?days=90")]);
    if (a.ok) setWos(a.data.workOrders);
    if (b.ok) setParts(b.data.parts);
    if (c.ok) setRel(c.data.machines);
    setLoaded(true);
  }, []);
  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    const t = window.setInterval(() => void load(), 10000);
    return () => {
      window.clearTimeout(id);
      window.clearInterval(t);
    };
  }, [load]);

  const act = async (wo: WorkOrder, payload: Record<string, unknown>) => {
    setErr(null);
    const r = await api(`/api/v1/workorders/${wo.id}`, { method: "PATCH", json: payload });
    if (!r.ok) setErr(r.data.error ?? "That action was refused");
    pokeSync();
    void load();
  };

  const sorted = useMemo(() => [...wos].sort((a, b) => (b.completedAt ?? b.startedAt ?? b.approvedAt ?? b.createdAt) - (a.completedAt ?? a.startedAt ?? a.approvedAt ?? a.createdAt)), [wos]);
  const selected = sorted.find((w) => w.id === sel) ?? sorted.find((w) => w.status === "in-progress") ?? sorted.find((w) => w.status !== "completed") ?? sorted[0];
  const awaiting = wos.filter((w) => w.status === "draft");
  const active = wos.filter((w) => w.status === "approved" || w.status === "in-progress");
  const done = wos.filter((w) => w.status === "completed");
  const mttr = done.length ? done.reduce((s, w) => s + (w.timeSpentMin ?? 0), 0) / done.length / 60 : null;
  const reorder = parts.filter((p) => p.reorder);
  const demo = wos.some((w) => w.demo);

  return (
    <div className="mx-auto w-full max-w-[1500px] px-4 py-6 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-fg-faint">Jobs · work orders, spares and reliability</p>
          <h1 className="mt-1 font-headline text-[clamp(1.9rem,3.6vw,3rem)] font-semibold leading-[1.02] tracking-[-0.03em] text-fg">From approval to a closed job.</h1>
          <p className="mt-2 max-w-[72ch] text-[14px] text-fg-dim">Every job starts as evidence on a machine, waits for the owner&apos;s approval, and closes with what was found, the parts used and the time it took. Closing a job resets that machine&apos;s baseline.</p>
        </div>
        {demo && <span className="rounded-full border border-white/15 px-3 py-1 font-mono text-[10.5px] uppercase tracking-[0.1em] text-fg-faint">includes seeded demo history</span>}
      </div>

      {!session && <div className="mt-4"><Notice>You are viewing the board read-only. Sign in as the owner (approve), supervisor (assign) or mistri (work the checklist) to act on jobs.</Notice></div>}
      {err && <div className="mt-4"><Notice tone="warn">{err}</Notice></div>}

      {/* KPI strip */}
      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Kpi icon={<Hourglass size={18} />} v={awaiting.length} l="awaiting the owner" sub={awaiting.length ? inr(awaiting.reduce((s, w) => s + w.costPlanned, 0)) + " to approve" : "nothing pending"} tone={awaiting.length ? "#f0c46a" : undefined} />
        <Kpi icon={<Wrench size={18} />} v={active.length} l="approved or in progress" sub={`${active.filter((w) => w.status === "in-progress").length} on a machine now`} />
        <Kpi icon={<CheckCircle size={18} />} v={done.length} l="closed in 90 days" sub={done.length ? `${done.reduce((s, w) => s + (w.partsUsed?.length ?? 0), 0)} part lines used` : "none yet"} tone="#7ddca3" />
        <Kpi icon={<Clock size={18} />} v={mttr == null ? "–" : `${mttr.toFixed(1)} h`} l="mean time to repair" sub="start to completion" />
        <Kpi icon={<Warning size={18} />} v={reorder.length} l="spares to reorder" sub={reorder.length ? reorder.map((p) => p.sku).join(", ") : "shelf healthy"} tone={reorder.length ? "#ff8a6b" : undefined} />
      </div>

      {/* board */}
      <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        {LANES.map((lane) => {
          const items = sorted.filter(lane.match);
          return (
            <section key={lane.key} className="flex min-h-[220px] flex-col rounded-[16px] border border-white/[0.07] bg-white/[0.015] p-2.5">
              <header className="flex items-center gap-2 px-1.5 pb-2.5 pt-1">
                <span className="h-2 w-2 rounded-full" style={{ background: lane.tone }} />
                <span className="text-[13.5px] font-semibold text-fg">{lane.title}</span>
                <span className="rounded-full bg-white/[0.06] px-2 py-px font-mono text-[11px] text-fg-dim">{items.length}</span>
                <span className="ml-auto font-mono text-[10px] uppercase tracking-[0.08em] text-fg-faint">{lane.hint}</span>
              </header>
              <div className="flex flex-1 flex-col gap-2">
                {items.map((w) => (
                  <JobCard key={w.id} w={w} active={selected?.id === w.id} onClick={() => setSel(w.id)} />
                ))}
                {!items.length && <div className="grid flex-1 place-items-center rounded-[12px] border border-dashed border-white/[0.08] px-3 py-6 text-center text-[12px] text-fg-faint">{loaded ? "Nothing here" : "Loading…"}</div>}
              </div>
            </section>
          );
        })}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-5 xl:grid-cols-[1.35fr_1fr]">
        {selected ? (
          <JobDetail w={selected} session={!!session} owner={session?.role === "owner"} manager={manager} act={act} onComplete={() => setCompleting(selected)} />
        ) : (
          <Notice>No jobs yet. A job appears when a live machine reaches ATTENTION, or when a repair is planned on the Repair screen.</Notice>
        )}
        <div className="space-y-5">
          <SparesShelf parts={parts} />
          <Reliability rel={rel} />
        </div>
      </div>
      {completing && <CompleteDialog wo={completing} parts={parts} onClose={() => setCompleting(null)} onDone={(p) => { void act(completing, { action: "complete", ...p }); setCompleting(null); }} />}
    </div>
  );
}

function Kpi({ icon, v, l, sub, tone }: { icon: React.ReactNode; v: React.ReactNode; l: string; sub: string; tone?: string }) {
  return (
    <div className="relative overflow-hidden rounded-[14px] border border-white/[0.07] bg-[linear-gradient(180deg,rgba(255,255,255,0.035),rgba(255,255,255,0.01))] px-4 py-3">
      <div className="flex items-center gap-2 text-fg-faint">{icon}<span className="text-[12px]">{l}</span></div>
      <div className="mt-1.5 font-headline text-[26px] font-semibold leading-none tracking-[-0.02em]" style={{ color: tone ?? "var(--color-fg)" }}>{v}</div>
      <div className="mt-1.5 truncate font-mono text-[10.5px] text-fg-faint">{sub}</div>
    </div>
  );
}

function JobCard({ w, active, onClick }: { w: WorkOrder; active: boolean; onClick: () => void }) {
  const pr = progress(w);
  const pc = PRIORITY[w.priority ?? "normal"];
  return (
    <button type="button" onClick={onClick} className={clsx("group relative w-full overflow-hidden rounded-[12px] border bg-[#1d2122] p-3 pl-4 text-left transition", active ? "border-[#b99b70]/70 shadow-[0_0_0_1px_rgba(185,155,112,0.35)]" : "border-white/[0.07] hover:border-white/20")}>
      <span className="absolute inset-y-0 left-0 w-[3px]" style={{ background: pc }} />
      <div className="flex items-center gap-2">
        <span className="rounded-[6px] bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-fg">{w.machineId.toUpperCase()}</span>
        {w.priority && w.priority !== "normal" && <span className="font-mono text-[10px] uppercase" style={{ color: pc }}>{w.priority}</span>}
        {w.demo && <span className="font-mono text-[9.5px] uppercase text-fg-faint">demo</span>}
        <span className="ml-auto text-[11px] text-fg-faint">{ago(w.completedAt ?? w.startedAt ?? w.createdAt)}</span>
      </div>
      <div className="mt-1.5 line-clamp-2 text-[13px] font-semibold leading-snug text-fg">{w.fault}</div>
      {w.status === "completed" && w.outcome ? (
        <div className="mt-1 line-clamp-1 text-[11.5px] text-fg-dim">{w.outcome.finding}</div>
      ) : (
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/[0.07]"><div className="h-full rounded-full bg-[#7ddca3]" style={{ width: `${pr * 100}%` }} /></div>
      )}
      <div className="mt-2 flex items-center gap-2 text-[11.5px] text-fg-dim">
        <span className="grid h-5 w-5 place-items-center rounded-full bg-[#b99b70]/20 font-mono text-[9px] font-bold text-[#e0c27e]" title={w.assignee ?? "unassigned"}>{initials(w.assignee)}</span>
        <span className="truncate">{w.assignee ?? "unassigned"}</span>
        <span className="ml-auto font-mono text-fg">{inr(w.costPlanned)}</span>
      </div>
    </button>
  );
}

function JobDetail({ w, session, owner, manager, act, onComplete }: { w: WorkOrder; session: boolean; owner: boolean; manager: boolean; act: (w: WorkOrder, p: Record<string, unknown>) => Promise<void>; onComplete: () => void }) {
  const steps = [
    { label: "Raised", at: w.createdAt, done: true },
    { label: "Approved", at: w.approvedAt, done: ["approved", "in-progress", "completed"].includes(w.status) },
    { label: "Started", at: w.startedAt, done: ["in-progress", "completed"].includes(w.status) },
    { label: "Closed", at: w.completedAt, done: w.status === "completed" },
  ];
  const doneCount = w.checklist?.filter((c) => c.done).length ?? 0;
  return (
    <div className="rounded-[18px] border border-white/[0.08] bg-[linear-gradient(180deg,#202526,#1b1f20)] p-5">
      <div className="flex flex-wrap items-center gap-2">
        <Pill v={w.status} />
        <span className="font-mono text-[12px] text-fg-dim">{w.id}</span>
        <span className="rounded-[6px] bg-white/[0.06] px-1.5 py-0.5 font-mono text-[11px] text-fg">{w.machineId.toUpperCase()}</span>
        {w.demo && <span className="font-mono text-[10px] uppercase text-fg-faint">seeded demo record</span>}
        <Link href="/diagnosis" className="ml-auto inline-flex items-center gap-1 text-[12.5px] text-brass hover:underline">Open the evidence <ArrowRight size={13} /></Link>
      </div>
      <h2 className="mt-3 font-headline text-[22px] font-semibold leading-tight tracking-[-0.01em] text-fg">{w.fault}</h2>
      <p className="mt-1 text-[14px] text-fg-dim">{w.action}</p>

      {/* stage tracker */}
      <ol className="mt-5 grid grid-cols-4">
        {steps.map((s, i) => (
          <li key={s.label} className="relative flex flex-col items-start">
            <div className="flex w-full items-center">
              {s.done ? <CheckCircle size={20} weight="fill" className="shrink-0 text-[#7ddca3]" /> : <Circle size={20} className="shrink-0 text-fg-faint" />}
              {i < steps.length - 1 && <div className={clsx("mx-1.5 h-[2px] flex-1 rounded-full", steps[i + 1].done ? "bg-[#7ddca3]/70" : "bg-white/[0.08]")} />}
            </div>
            <span className={clsx("mt-1.5 text-[12.5px] font-semibold", s.done ? "text-fg" : "text-fg-faint")}>{s.label}</span>
            <span className="font-mono text-[10.5px] text-fg-faint">{s.at ? ago(s.at) : "–"}</span>
          </li>
        ))}
      </ol>

      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Fact icon={<Lightning size={15} />} k="Planned cost" v={inr(w.costPlanned)} />
        <Fact icon={<Gauge size={15} />} k="Window" v={w.window} />
        <Fact icon={<UserPlus size={15} />} k="Assignee" v={w.assignee ?? "unassigned"} />
        <Fact icon={<Clock size={15} />} k={w.status === "completed" ? "Time on job" : "Planned downtime"} v={w.status === "completed" ? `${w.timeSpentMin ?? "?"} min` : `${w.downtimeH} h`} />
      </div>

      {w.status === "completed" && w.outcome ? (
        <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="rounded-[12px] border border-white/[0.07] bg-black/20 p-3"><div className="font-mono text-[10px] uppercase tracking-[0.1em] text-brass">Found</div><div className="mt-1 text-[13.5px] text-fg">{w.outcome.finding}</div></div>
          <div className="rounded-[12px] border border-white/[0.07] bg-black/20 p-3"><div className="font-mono text-[10px] uppercase tracking-[0.1em] text-brass">Done and result</div><div className="mt-1 text-[13.5px] text-fg">{w.outcome.result}</div></div>
        </div>
      ) : w.checklist?.length ? (
        <div className="mt-5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-brass">Checklist</span>
            <span className="font-mono text-[11px] text-fg-dim">{doneCount} / {w.checklist.length}</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.07]"><div className="h-full rounded-full bg-[#7ddca3] transition-all" style={{ width: `${(doneCount / w.checklist.length) * 100}%` }} /></div>
          <ul className="mt-2 grid grid-cols-1 gap-1 md:grid-cols-2">
            {w.checklist.map((c, i) => (
              <li key={i}>
                <button type="button" disabled={!session || w.status === "draft"} onClick={() => void act(w, { action: "check", index: i, done: !c.done })} className="flex w-full items-start gap-2 rounded-[8px] px-2 py-1.5 text-left text-[13px] hover:bg-white/[0.04] disabled:cursor-default disabled:hover:bg-transparent">
                  {c.done ? <CheckSquare size={16} weight="fill" className="mt-px shrink-0 text-[#7ddca3]" /> : <Square size={16} className="mt-px shrink-0 text-fg-faint" />}
                  <span className={clsx(c.done ? "text-fg-dim line-through" : "text-fg")}>{c.text}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {w.parts?.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {w.parts.map((p) => (
            <span key={p.partId} className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-2.5 py-1 text-[12px] text-fg-dim"><Package size={13} className="text-brass" />{p.name} · {inr(p.price)} · {p.leadDays} d</span>
          ))}
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-4">
        {manager && !w.assignee && w.status !== "completed" && <AssignButton onAssign={(name, priority) => void act(w, { action: "assign", assignee: name, priority })} />}
        {owner && w.status === "draft" && <Btn tone="primary" onClick={() => void act(w, { action: "approve" })}>Approve · {inr(w.costPlanned)}</Btn>}
        {owner && w.status === "draft" && <Btn onClick={() => void act(w, { action: "defer" })}>Defer</Btn>}
        {session && w.status === "approved" && <Btn tone="primary" onClick={() => void act(w, { action: "start" })}><Play size={13} weight="fill" /> Start job</Btn>}
        {session && (w.status === "in-progress" || w.status === "approved") && <Btn onClick={onComplete}><Wrench size={13} /> Complete</Btn>}
        {w.status === "draft" && !owner && <span className="text-[12.5px] text-fg-faint">Waiting for the owner&apos;s approval (in the app or on WhatsApp)</span>}
        {w.status === "completed" && <span className="text-[12.5px] text-fg-faint">Closed. The machine&apos;s baseline was reset after this repair.</span>}
        {!session && w.status !== "completed" && <span className="text-[12.5px] text-fg-faint">Sign in to act on this job.</span>}
      </div>
    </div>
  );
}

function Fact({ icon, k, v }: { icon: React.ReactNode; k: string; v: string }) {
  return (
    <div className="rounded-[12px] border border-white/[0.06] bg-black/20 px-3 py-2">
      <div className="flex items-center gap-1.5 text-[11px] text-fg-faint">{icon}{k}</div>
      <div className="mt-0.5 truncate text-[13.5px] font-semibold text-fg">{v}</div>
    </div>
  );
}

function SparesShelf({ parts }: { parts: Part[] }) {
  return (
    <div className="rounded-[18px] border border-white/[0.08] bg-white/[0.015] p-4">
      <div className="flex items-center justify-between"><div><div className="font-mono text-[10px] uppercase tracking-[0.12em] text-brass">Spares shelf</div><div className="text-[16px] font-semibold text-fg">Stock against reorder level</div></div><Package size={22} className="text-brass" /></div>
      <ul className="mt-3 space-y-2.5">
        {parts.map((p) => {
          const max = Math.max(p.stock, p.reorderLevel * 3, 1);
          return (
            <li key={p.id}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="truncate text-[13px] text-fg">{p.name}</span>
                <span className={clsx("shrink-0 font-mono text-[12px]", p.reorder ? "text-[#ff8a6b]" : "text-fg")}>{p.stock} <span className="text-fg-faint">/ min {p.reorderLevel}</span></span>
              </div>
              <div className="relative mt-1 h-1.5 rounded-full bg-white/[0.07]">
                <div className="h-full rounded-full" style={{ width: `${(p.stock / max) * 100}%`, background: p.reorder ? "#e0573b" : "#7ddca3" }} />
                <div className="absolute -top-0.5 h-2.5 w-[2px] bg-[#f0c46a]" style={{ left: `${(p.reorderLevel / max) * 100}%` }} title="reorder level" />
              </div>
              <div className="mt-0.5 flex justify-between font-mono text-[10.5px] text-fg-faint"><span>{p.sku}</span><span>{inr(p.unitCost)} · {p.leadDays} d lead{p.reorder ? " · reorder now" : ""}</span></div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Reliability({ rel }: { rel: Rel[] }) {
  return (
    <div className="rounded-[18px] border border-white/[0.08] bg-white/[0.015] p-4">
      <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-brass">Last 90 days</div>
      <div className="text-[16px] font-semibold text-fg">Reliability per machine</div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {rel.map((r) => (
          <div key={r.machineId} className="rounded-[12px] border border-white/[0.06] bg-black/20 px-3 py-2">
            <div className="flex items-baseline justify-between"><span className="text-[13px] font-semibold text-fg">{r.name}</span><span className="font-mono text-[10.5px] text-fg-faint">{r.failures} failure{r.failures === 1 ? "" : "s"}</span></div>
            <div className="mt-1 grid grid-cols-2 font-mono text-[11px]"><span className="text-fg-dim">MTBF <b className="text-fg">{fmtH(r.mtbfH)}</b></span><span className="text-fg-dim">MTTR <b className="text-fg">{fmtH(r.mttrH)}</b></span></div>
            <div className="mt-1.5 h-1 rounded-full bg-white/[0.07]"><div className="h-full rounded-full bg-[#b99b70]" style={{ width: `${(r.availability ?? (r.runHours ? 1 : 0)) * 100}%` }} /></div>
            <div className="mt-0.5 font-mono text-[10px] text-fg-faint">{r.runHours ? `${Math.round(r.runHours)} run h` : "no metered hours"}{r.availability != null ? ` · ${(r.availability * 100).toFixed(2)} % avail.` : ""}</div>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-fg-faint">MTBF = metered run hours ÷ failures · MTTR = mean start-to-completion time · availability = MTBF ÷ (MTBF + MTTR)</p>
    </div>
  );
}

function AssignButton({ onAssign }: { onAssign: (name: string, priority: string) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("Ramesh (mistri)");
  const [priority, setPriority] = useState("normal");
  if (!open) return <Btn onClick={() => setOpen(true)}><UserPlus size={13} /> Assign</Btn>;
  return (
    <div className="flex items-center gap-2">
      <input value={name} onChange={(e) => setName(e.target.value)} className={clsx(inputCls, "w-40")} />
      <select value={priority} onChange={(e) => setPriority(e.target.value)} className={clsx(inputCls, "w-28")}>
        {["low", "normal", "high", "urgent"].map((p) => <option key={p}>{p}</option>)}
      </select>
      <Btn tone="primary" onClick={() => { onAssign(name, priority); setOpen(false); }}>Assign</Btn>
    </div>
  );
}

function CompleteDialog({ wo, parts, onClose, onDone }: { wo: WorkOrder; parts: Part[]; onClose: () => void; onDone: (p: { finding: string; result: string; timeSpentMin: number; partsUsed: { partId: string; qty: number }[] }) => void }) {
  const [finding, setFinding] = useState("Outer race spalled on the front bearing; grease darkened");
  const [result, setResult] = useState("Bearing pair replaced, run in for 20 min, temperature 41 °C");
  const [minutes, setMinutes] = useState("240");
  const [used, setUsed] = useState<Record<string, number>>({});
  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-black/60 p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-[560px] rounded-[18px] border border-white/10 bg-[#101415] p-5">
        <div className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-brass">{wo.id}</div>
        <div className="mb-3 text-[18px] font-semibold text-fg">Complete the job</div>
        <div className="space-y-3">
          <Field label="What you found"><input value={finding} onChange={(e) => setFinding(e.target.value)} className={inputCls} /></Field>
          <Field label="What you did and the result"><input value={result} onChange={(e) => setResult(e.target.value)} className={inputCls} /></Field>
          <Field label="Time spent (minutes)"><input type="number" value={minutes} onChange={(e) => setMinutes(e.target.value)} className={inputCls} /></Field>
          <div>
            <div className="text-[12px] text-fg-dim">Parts used</div>
            <div className="mt-1 space-y-1">
              {parts.map((p) => (
                <div key={p.id} className="flex items-center justify-between text-[12.5px]">
                  <span className="text-fg">{p.name} <span className="text-fg-faint">({p.stock} in stock)</span></span>
                  <input type="number" min={0} max={p.stock} value={used[p.id] ?? 0} onChange={(e) => setUsed({ ...used, [p.id]: Number(e.target.value) })} className={clsx(inputCls, "w-20")} />
                </div>
              ))}
            </div>
          </div>
          <Notice>Completing starts a fresh baseline for {wo.machineId.toUpperCase()}: a repaired machine sounds different from the one before it.</Notice>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn tone="primary" onClick={() => onDone({ finding, result, timeSpentMin: Number(minutes) || 0, partsUsed: Object.entries(used).filter(([, q]) => q > 0).map(([partId, qty]) => ({ partId, qty })) })}>Complete job</Btn>
        </div>
      </div>
    </div>
  );
}
