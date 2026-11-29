"use client";

import { useCallback, useEffect, useState } from "react";
import clsx from "clsx";
import { Play, CheckSquare, Square, Wrench, Package, UserPlus } from "@phosphor-icons/react";
import { api } from "@/lib/live";
import { useSession } from "@/lib/session";
import { inr } from "@/lib/engine/decision";
import { Btn, Card, Field, H, inputCls, Notice, Pill, Stat, ago } from "@/components/ops/ui";
import type { WorkOrder } from "@/lib/store";
import { pokeSync } from "@/lib/sync";

type Part = { id: string; name: string; sku: string; stock: number; reorderLevel: number; unitCost: number; leadDays: number; supplier?: string; reorder: boolean };
type Rel = { machineId: string; name: string; failures: number; repairs: number; runHours: number; mtbfH: number | null; mttrH: number | null; availability: number | null };

/** The technician's day: approved jobs, checklists, parts used, and the plant's reliability numbers. */
export function JobsWorkspace() {
  const session = useSession((s) => s.session);
  const manager = session?.role === "owner" || session?.role === "supervisor";
  const [wos, setWos] = useState<WorkOrder[]>([]);
  const [parts, setParts] = useState<Part[]>([]);
  const [rel, setRel] = useState<Rel[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [completing, setCompleting] = useState<WorkOrder | null>(null);

  const load = useCallback(async () => {
    const [a, b, c] = await Promise.all([api<{ workOrders: WorkOrder[] }>("/api/v1/workorders"), api<{ parts: Part[] }>("/api/v1/parts"), api<{ machines: Rel[] }>("/api/v1/reliability?days=90")]);
    if (a.ok) setWos(a.data.workOrders);
    if (b.ok) setParts(b.data.parts);
    if (c.ok) setRel(c.data.machines);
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
    if (!r.ok) setErr(r.data.error ?? "Failed");
    pokeSync();
    void load();
  };

  const open = wos.filter((w) => ["draft", "approved", "in-progress"].includes(w.status));
  const done = wos.filter((w) => w.status === "completed").slice(0, 8);
  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 py-6 md:px-8">
      <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-fg-faint">Jobs · work orders, spares and reliability</p>
      <h1 className="mt-1 font-headline text-[clamp(1.9rem,3.6vw,3rem)] font-semibold leading-[1.02] tracking-[-0.03em] text-fg">From approval to a closed job.</h1>
      {!session && <div className="mt-4"><Notice>Sign in as the mistri, supervisor or owner to work on jobs.</Notice></div>}
      {err && <div className="mt-4"><Notice tone="warn">{err}</Notice></div>}

      <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-[1.4fr_1fr]">
        <div className="space-y-3">
          <H k="Open" title={`${open.length} job${open.length === 1 ? "" : "s"}`} />
          {open.map((w) => (
            <Card key={w.id}>
              <div className="flex flex-wrap items-center gap-2">
                <Pill v={w.status} />
                {w.priority && w.priority !== "normal" && <Pill v={w.priority === "urgent" ? "critical" : "warning"}>{w.priority}</Pill>}
                <span className="font-mono text-[12px] text-fg-dim">{w.id}</span>
                <span className="ml-auto text-[12px] text-fg-faint">{w.machineId.toUpperCase()} · {ago(w.createdAt)}</span>
              </div>
              <div className="mt-2 font-headline text-[16px] font-semibold text-fg">{w.fault}</div>
              <div className="mt-1 text-[13px] text-fg-dim">{w.action}</div>
              <div className="mt-2 flex flex-wrap gap-4 text-[12.5px] text-fg-dim">
                <span>Window: <b className="text-fg">{w.window}</b></span>
                <span>Planned cost: <b className="text-fg">{inr(w.costPlanned)}</b></span>
                <span>Assignee: <b className="text-fg">{w.assignee ?? "unassigned"}</b></span>
              </div>
              {w.checklist && (
                <ul className="mt-3 space-y-1">
                  {w.checklist.map((c, i) => (
                    <li key={i}>
                      <button type="button" disabled={!session || w.status === "draft"} onClick={() => void act(w, { action: "check", index: i, done: !c.done })} className="flex w-full items-start gap-2 rounded-[8px] px-2 py-1 text-left text-[13px] hover:bg-white/[0.04] disabled:opacity-60">
                        {c.done ? <CheckSquare size={16} className="mt-px text-[#7ddca3]" /> : <Square size={16} className="mt-px text-fg-faint" />}
                        <span className={clsx(c.done ? "text-fg-dim line-through" : "text-fg")}>{c.text}</span>
                        {c.by && <span className="ml-auto shrink-0 text-[11px] text-fg-faint">{c.by}</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                {manager && !w.assignee && <AssignButton onAssign={(name, priority) => void act(w, { action: "assign", assignee: name, priority })} />}
                {session?.role === "owner" && w.status === "draft" && <Btn tone="primary" onClick={() => void act(w, { action: "approve" })}>Approve · {inr(w.costPlanned)}</Btn>}
                {session && w.status === "approved" && <Btn tone="primary" onClick={() => void act(w, { action: "start" })}><Play size={13} weight="fill" /> Start job</Btn>}
                {session && (w.status === "in-progress" || w.status === "approved") && <Btn onClick={() => setCompleting(w)}><Wrench size={13} /> Complete</Btn>}
                {w.status === "draft" && session?.role !== "owner" && <span className="self-center text-[12px] text-fg-faint">Waiting for the owner&apos;s approval</span>}
              </div>
            </Card>
          ))}
          {!open.length && <Notice>No open jobs. A job appears when a live machine reaches ATTENTION, or when a repair is planned on the Repair screen.</Notice>}
          {done.length > 0 && (
            <>
              <H k="Closed" title="Recently completed" />
              {done.map((w) => (
                <div key={w.id} className="rounded-[12px] bg-white/[0.03] px-3 py-2 text-[13px]">
                  <span className="font-mono text-fg-dim">{w.id}</span> · {w.outcome?.finding} <span className="text-fg-faint">· {w.timeSpentMin ?? "?"} min{w.partsUsed?.length ? ` · ${w.partsUsed.length} part line(s)` : ""}</span>
                </div>
              ))}
            </>
          )}
        </div>

        <div className="space-y-5">
          <Card>
            <H k="Spares shelf" title="Stock and reorder" right={<Package size={20} className="text-brass" />} />
            <table className="w-full text-[12.5px]">
              <thead><tr className="text-left text-fg-faint"><th className="py-1 font-normal">Part</th><th className="font-normal">Stock</th><th className="font-normal">Lead</th><th className="font-normal">Cost</th></tr></thead>
              <tbody>
                {parts.map((p) => (
                  <tr key={p.id} className="border-t border-white/[0.06]">
                    <td className="py-1.5 pr-2 text-fg">{p.name}<div className="font-mono text-[10.5px] text-fg-faint">{p.sku}</div></td>
                    <td className={clsx("font-mono", p.reorder ? "text-[#ff8a6b]" : "text-fg")}>{p.stock}{p.reorder ? " ⚠" : ""}</td>
                    <td className="font-mono text-fg-dim">{p.leadDays} d</td>
                    <td className="font-mono text-fg-dim">{inr(p.unitCost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-[11.5px] text-fg-faint">⚠ at or below the reorder level. Completing a job takes its parts out of stock.</p>
          </Card>
          <Card>
            <H k="Last 90 days" title="Reliability per machine" />
            <table className="w-full text-[12.5px]">
              <thead><tr className="text-left text-fg-faint"><th className="py-1 font-normal">Machine</th><th className="font-normal">Failures</th><th className="font-normal">Run h</th><th className="font-normal">MTBF</th><th className="font-normal">MTTR</th></tr></thead>
              <tbody>
                {rel.map((r) => (
                  <tr key={r.machineId} className="border-t border-white/[0.06]">
                    <td className="py-1.5 text-fg">{r.name}</td>
                    <td className="font-mono text-fg-dim">{r.failures}</td>
                    <td className="font-mono text-fg-dim">{r.runHours}</td>
                    <td className="font-mono text-fg">{r.mtbfH ?? "–"}{r.mtbfH ? " h" : ""}</td>
                    <td className="font-mono text-fg">{r.mttrH ?? "–"}{r.mttrH ? " h" : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-[11.5px] text-fg-faint">MTBF = metered run hours ÷ failures; MTTR = mean time from start to completion of repairs.</p>
          </Card>
          <div className="grid grid-cols-2 gap-3">
            <Stat v={open.filter((w) => w.status === "in-progress").length} l="in progress" />
            <Stat v={parts.filter((p) => p.reorder).length} l="parts to reorder" tone={parts.some((p) => p.reorder) ? "text-[#ffab6b]" : undefined} />
          </div>
        </div>
      </div>
      {completing && <CompleteDialog wo={completing} parts={parts} onClose={() => setCompleting(null)} onDone={(p) => { void act(completing, { action: "complete", ...p }); setCompleting(null); }} />}
    </div>
  );
}

function AssignButton({ onAssign }: { onAssign: (name: string, priority: string) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("Mistri");
  const [priority, setPriority] = useState("normal");
  if (!open) return <Btn onClick={() => setOpen(true)}><UserPlus size={13} /> Assign</Btn>;
  return (
    <div className="flex items-center gap-2">
      <input value={name} onChange={(e) => setName(e.target.value)} className={clsx(inputCls, "w-36")} />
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
        <H k={wo.id} title="Complete the job" />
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
