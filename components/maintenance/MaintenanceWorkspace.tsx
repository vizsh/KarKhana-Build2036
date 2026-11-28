"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { FloppyDisk, X, Clock, Wrench, CheckCircle } from "@phosphor-icons/react";
import { useKarkhana, type WorkOrder } from "@/lib/store";
import { useAnalysis, useDecision, useMachineTag } from "@/lib/useAnalysis";
import { PARTS, QUOTES, inr, type DecisionInputs } from "@/lib/engine/decision";
import { componentLabel } from "@/lib/components";
import { Slide, PanelHead, GhostButton } from "@/components/ui/controls";
import { ProvenanceMark } from "@/components/world/Marks";
import { Plate } from "@/components/world/Plate";
import { TearTag } from "./TearTag";

const FINDINGS: Record<string, string[]> = {
  bearing: ["Outer-race spall confirmed, bearing pair replaced", "Grease degraded, bearings cleaned and regreased, no spall", "No bearing defect found, tool-holder runout corrected"],
  screw: ["Nut preload lost, nut replaced and compensation re-set", "Support bearing worn, replaced", "Coupling slip found and re-torqued"],
};

/** wall clock, read only inside event handlers */
const clock = () => Date.now();

export function MaintenanceWorkspace() {
  const reduce = useReducedMotion();
  const { analysis } = useAnalysis();
  const result = useDecision();
  const inputs = useKarkhana((s) => s.decision);
  const setDecision = useKarkhana((s) => s.setDecision);
  const saved = useKarkhana((s) => s.saved);
  const saveScenario = useKarkhana((s) => s.saveScenario);
  const chosen = useKarkhana((s) => s.chosenSupplier);
  const chooseSupplier = useKarkhana((s) => s.chooseSupplier);
  const workOrders = useKarkhana((s) => s.workOrders);
  const upsert = useKarkhana((s) => s.upsertWorkOrder);
  const setWO = useKarkhana((s) => s.setWorkOrder);
  const log = useKarkhana((s) => s.log);
  const timeline = useKarkhana((s) => s.timeline);
  const completeRepair = useKarkhana((s) => s.completeRepair);
  const tag = useMachineTag("cnc-04", analysis.tag);
  const [purchase, setPurchase] = useState(true);
  const [finding, setFinding] = useState("");
  const [query, setQuery] = useState("");

  const top = analysis.hypotheses[0];
  const active = workOrders.find((w) => w.machineId === "cnc-04" && w.status !== "rejected" && w.status !== "completed" && w.status !== "deferred");
  const last = workOrders.find((w) => w.machineId === "cnc-04");
  const actionable = top.strength >= 0.4;

  const parts = useMemo(() => PARTS.filter((p) => p.fits.includes(top.componentId) && (!query || p.name.toLowerCase().includes(query.toLowerCase()) || p.partNo.toLowerCase().includes(query.toLowerCase()))), [top.componentId, query]);
  const allParts = useMemo(() => (query ? PARTS.filter((p) => p.name.toLowerCase().includes(query.toLowerCase()) || p.partNo.toLowerCase().includes(query.toLowerCase())) : parts), [query, parts]);

  const selectedParts = parts.map((p) => {
    const q = QUOTES[p.id]?.find((x) => x.supplierId === chosen[p.id]) ?? QUOTES[p.id]?.[0];
    return { partId: p.id, name: p.name, supplier: q ? `${q.supplier}, ${q.area}` : "No quote", price: q?.price ?? 0, leadDays: q?.leadDays ?? 0 };
  });
  const partsTotal = selectedParts.reduce((s, p) => s + p.price, 0);
  const lead = Math.max(0, ...selectedParts.map((p) => p.leadDays));
  const window = `Sunday shutdown, ${lead <= 5 ? "7 Dec" : lead <= 12 ? "14 Dec" : "21 Dec"} (part lead ${lead} days)`;

  const draft: WorkOrder = {
    id: active?.id ?? `WO-2026-${String(workOrders.length + 101)}`,
    machineId: "cnc-04",
    hypothesisId: top.id,
    fault: top.fault,
    componentId: top.componentId,
    action: top.nextCheck,
    parts: selectedParts,
    costPlanned: result.planned.total,
    downtimeH: inputs.plannedDowntimeH,
    window,
    status: active?.status ?? "draft",
    createdAt: active?.createdAt ?? 0,
    purchaseRequested: purchase,
  };

  const approve = () => {
    if (!actionable) return;
    const now = clock();
    const wo: WorkOrder = { ...draft, createdAt: draft.createdAt || now, status: "approved", approvedAt: now, purchaseRequested: purchase };
    upsert(wo); // state changes first
    log({ machineId: "cnc-04", kind: "approval", text: `Owner approved ${wo.id}: ${wo.fault}. Planned cost ${inr(wo.costPlanned)}, window ${wo.window}.`, simulated: true });
    if (purchase) log({ machineId: "cnc-04", kind: "procurement", text: `Purchase request drafted for ${wo.parts.map((p) => p.name).join(", ")}. Simulated: no order has been placed.`, simulated: true });
    useKarkhana.getState().setTagTorn(true);
  };
  const reject = () => {
    upsert({ ...draft, status: "rejected" });
    log({ machineId: "cnc-04", kind: "decision", text: `Owner rejected the plan for ${top.fault.toLowerCase()}. Monitoring continues.`, simulated: true });
  };
  const defer = () => {
    upsert({ ...draft, status: "deferred" });
    log({ machineId: "cnc-04", kind: "decision", text: "Owner deferred the decision by one week. Tag remains on the machine.", simulated: true });
  };

  const findingsFor = top.componentId.includes("brg") || top.componentId.includes("spindle") ? FINDINGS.bearing : FINDINGS.screw;
  const torn = !!active && (active.status === "approved" || active.status === "in-progress");

  const num = (k: keyof DecisionInputs) => (v: number) => setDecision({ [k]: v } as Partial<DecisionInputs>);

  return (
    <div className="mx-auto grid w-full max-w-[1560px] grid-cols-1 gap-x-10 gap-y-10 px-4 py-6 md:px-8 xl:grid-cols-[minmax(0,1fr)_300px]">
      <div className="flex min-w-0 flex-col gap-10">
        <header>
          <h1 className="font-display text-[34px] font-semibold leading-none text-fg md:text-[42px]">Repair now, or wait for it to break?</h1>
          <p className="mt-2 max-w-[72ch] text-[14.5px] leading-relaxed text-fg-dim">
            {actionable ? `${top.fault} on CNC-04. ` : "CNC-04 has no active fault hypothesis; the model below still works as a planning tool. "}
            Every figure is a hypothetical input you can change. The totals use the explicit formulas shown.
          </p>
        </header>

        {/* decision model */}
        <section className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]" aria-label="Decision model">
          <div className="flex flex-col gap-4">
            <PanelHead aside={<ProvenanceMark kind="simulated" />}>Assumptions</PanelHead>
            <Slide label="Machine contribution" value={inputs.contributionPerH} min={500} max={6000} step={100} unit="₹/h" onChange={num("contributionPerH")} format={(v) => v.toLocaleString("en-IN")} />
            <Slide label="Unplanned downtime" value={inputs.unplannedDowntimeH} min={2} max={96} step={1} unit="h" onChange={num("unplannedDowntimeH")} hint="Breakdown, diagnosis, waiting for the part, repair" />
            <Slide label="Planned downtime" value={inputs.plannedDowntimeH} min={1} max={24} step={0.5} unit="h" onChange={num("plannedDowntimeH")} />
            <Slide label="Planned window overlaps production" value={inputs.plannedOverlap} min={0} max={1} step={0.05} format={(v) => `${Math.round(v * 100)}%`} onChange={num("plannedOverlap")} />
            <Slide label="Part cost" value={inputs.partCost} min={0} max={60000} step={500} unit="₹" onChange={num("partCost")} format={(v) => v.toLocaleString("en-IN")} />
            <Slide label="Planned labour" value={inputs.labourPlanned} min={0} max={20000} step={500} unit="₹" onChange={num("labourPlanned")} format={(v) => v.toLocaleString("en-IN")} />
            <Slide label="Emergency labour factor" value={inputs.emergencyLabourFactor} min={1} max={3} step={0.1} unit="x" onChange={num("emergencyLabourFactor")} />
            <Slide label="Express part premium" value={inputs.expressPartPremium} min={1} max={2} step={0.05} unit="x" onChange={num("expressPartPremium")} />
            <Slide label="Secondary damage if it fails" value={inputs.secondaryDamage} min={0} max={120000} step={1000} unit="₹" onChange={num("secondaryDamage")} format={(v) => v.toLocaleString("en-IN")} hint="Spindle seat, tool, scrapped part" />
            <Slide label="Missed-delivery penalty" value={inputs.deliveryPenalty} min={0} max={100000} step={1000} unit="₹" onChange={num("deliveryPenalty")} format={(v) => v.toLocaleString("en-IN")} />
            <div className="flex flex-wrap gap-2 pt-1">
              <GhostButton
                onClick={() => {
                  const name = `Scenario ${saved.length + 1}: ${inputs.unplannedDowntimeH} h breakdown`;
                  saveScenario(name);
                }}
              >
                <FloppyDisk size={14} /> Save scenario
              </GhostButton>
              {saved.length > 0 && (
                <select
                  aria-label="Load a saved scenario"
                  className="h-8 rounded-[2px] border border-[var(--rule)] bg-graphite px-2 text-[13px] text-fg"
                  defaultValue=""
                  onChange={(e) => {
                    const s = saved.find((x) => x.id === e.target.value);
                    if (s) setDecision(s.inputs);
                  }}
                >
                  <option value="" disabled>
                    Load saved
                  </option>
                  {saved.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-5">
            <div className="grid grid-cols-2 gap-4">
              <CostPlate
                title="Plan the repair"
                total={result.planned.total}
                rows={[
                  ["Parts", result.planned.parts],
                  ["Labour", result.planned.labour],
                  ["Lost production", result.planned.downtime],
                ]}
                formula="parts + labour + planned h x overlap x contribution"
                win={result.recommendation === "plan"}
              />
              <CostPlate
                title="Wait for breakdown"
                total={result.breakdown.total}
                rows={[
                  ["Parts (express)", result.breakdown.parts],
                  ["Labour (call-out)", result.breakdown.labour],
                  ["Lost production", result.breakdown.downtime],
                  ["Secondary damage", result.breakdown.damage],
                  ["Delivery penalty", result.breakdown.penalty],
                ]}
                formula="parts x premium + labour x factor + unplanned h x contribution + damage + penalty"
                win={result.recommendation === "wait"}
              />
            </div>
            <div className="border-y border-[var(--rule)] py-4">
              <p className="font-display text-[24px] font-semibold leading-tight text-fg">
                {result.difference >= 0 ? (
                  <>
                    Planning saves <span className="text-ok">{inr(result.difference)}</span> and {result.downtimeSavedH.toFixed(0)} production hours in this scenario.
                  </>
                ) : (
                  <>
                    Waiting is cheaper by <span className="text-inspect">{inr(-result.difference)}</span> under these assumptions.
                  </>
                )}
              </p>
              <p className="mt-1 text-[12.5px] text-fg-faint">Hypothetical values, not a measured saving or a validated prediction.</p>
            </div>
            <Tornado rows={result.sensitivity} />
          </div>
        </section>

        {/* parts */}
        <section className="flex flex-col gap-3" aria-label="Parts and suppliers">
          <PanelHead aside={<ProvenanceMark kind="simulated" />}>Parts and suppliers</PanelHead>
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search parts by name or number"
              aria-label="Search parts"
              className="h-9 w-72 rounded-[2px] border border-[var(--rule)] bg-graphite-2 px-3 text-[13.5px] text-fg placeholder:text-fg-faint"
            />
            <span className="text-[12.5px] text-fg-faint">Demo catalogue. Suppliers are placeholders; nothing is ordered.</span>
          </div>
          <div className="flex flex-col divide-y divide-[var(--rule)] border-y border-[var(--rule)]">
            {(query ? allParts : parts).map((p) => (
              <div key={p.id} className="grid grid-cols-1 gap-3 py-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
                <div>
                  <div className="text-[14px] text-fg">{p.name}</div>
                  <div className="font-mono text-[11px] text-fg-faint">
                    {p.partNo} · fits {p.fits.map(componentLabel).join(", ").toLowerCase()}
                  </div>
                </div>
                <div role="radiogroup" aria-label={`Supplier for ${p.name}`} className="flex flex-wrap gap-2">
                  {(QUOTES[p.id] ?? []).map((q) => {
                    const on = (chosen[p.id] ?? QUOTES[p.id][0].supplierId) === q.supplierId;
                    return (
                      <button
                        key={q.supplierId}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => chooseSupplier(p.id, q.supplierId)}
                        className={clsx("flex min-w-[150px] flex-col rounded-[2px] border px-3 py-2 text-left", on ? "border-signal bg-graphite-3" : "border-[var(--rule)] hover:bg-graphite-2")}
                      >
                        <span className="text-[13px] text-fg">{q.supplier}</span>
                        <span className="font-mono text-[11.5px] text-fg-dim">
                          {inr(q.price)} · {q.leadDays} d · {q.area}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            {(query ? allParts : parts).length === 0 && <p className="py-4 text-[13.5px] text-fg-dim">No parts match. Clear the search to see parts that fit the suspected component.</p>}
          </div>
        </section>

        {/* timeline */}
        <section aria-label="Machine timeline">
          <PanelHead>CNC-04 timeline</PanelHead>
          <ol className="mt-3 flex flex-col">
            {[...timeline].reverse().slice(0, 12).map((e) => (
              <li key={e.id} className="grid grid-cols-[130px_1fr] gap-4 border-t border-[var(--rule)] py-2.5 text-[13.5px]">
                <span className="font-mono text-[11px] text-fg-faint">
                  {new Date(e.at).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                </span>
                <span className="text-fg">
                  <span className="mr-2 font-display text-[12px] font-semibold uppercase tracking-[0.06em] text-brass">{e.kind}</span>
                  {e.text}
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      {/* the work order and its tag */}
      <aside className="flex flex-col items-start gap-6 xl:sticky xl:top-6 xl:self-start" aria-label="Work order">
        <div className="pt-10">
          <TearTag
            state={tag.tag === "scheduled" ? "scheduled" : actionable ? analysis.tag : "ok"}
            machine="CNC-04"
            torn={torn}
            canTear={actionable && !torn}
            onTear={approve}
            woId={draft.id}
            lines={[
              actionable ? top.fault.replace("Possible ", "") : "No active fault",
              `Planned ${inr(result.planned.total)}`,
              draft.window,
            ]}
          />
        </div>

        <AnimatePresence mode="wait">
          <motion.div key={draft.status} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="w-full">
            {torn ? (
              <Plate inset={8} className="w-full px-5 py-4">
                <div className="engraved flex items-center gap-2 font-display text-[15px] font-semibold uppercase tracking-[0.06em]">
                  <CheckCircle size={18} weight="fill" /> Approved
                </div>
                <p className="engraved mt-1 text-[13px] leading-snug">
                  {draft.id} released. {active?.purchaseRequested ? "Purchase request drafted (simulated)." : "No purchase request."}
                </p>
              </Plate>
            ) : (
              <div className="flex w-full flex-col gap-3">
                <label className="flex items-center gap-2 text-[13px] text-fg-dim">
                  <input type="checkbox" checked={purchase} onChange={(e) => setPurchase(e.target.checked)} className="accent-[var(--signal)]" />
                  Draft a purchase request for the parts
                </label>
                <button
                  type="button"
                  disabled={!actionable}
                  onClick={approve}
                  className="mat-aluminium engraved h-11 w-full rounded-[2px] font-display text-[15px] font-semibold uppercase tracking-[0.08em] disabled:opacity-50"
                >
                  Approve plan
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <GhostButton onClick={defer} disabled={!actionable}>
                    <Clock size={14} /> Defer
                  </GhostButton>
                  <GhostButton onClick={reject} disabled={!actionable}>
                    <X size={14} /> Reject
                  </GhostButton>
                </div>
                {last && (last.status === "rejected" || last.status === "deferred") && (
                  <p className="text-[12.5px] text-fg-dim">Last decision: {last.status} ({last.id}).</p>
                )}
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        {/* work order sheet */}
        <div className="mat-paper w-full px-5 py-4 text-ink">
          <div className="flex items-baseline justify-between">
            <span className="font-display text-[15px] font-semibold uppercase tracking-[0.06em]">Work order</span>
            <span className="font-mono text-[10.5px] uppercase">{draft.status}</span>
          </div>
          <dl className="mt-2 flex flex-col gap-1.5 text-[12.5px] leading-snug">
            <Row k="Order" v={draft.id} />
            <Row k="Machine" v="CNC-04, VMC 850 class" />
            <Row k="Hypothesis" v={actionable ? draft.fault : "None active"} />
            <Row k="Component" v={componentLabel(draft.componentId)} />
            <Row k="Evidence" v="Diagnosis sheet, envelope spectrum at BPFO" />
            <Row k="Action" v={draft.action} />
            <Row k="Parts" v={draft.parts.length ? draft.parts.map((p) => `${p.name} (${inr(p.price)})`).join("; ") : "None"} />
            <Row k="Parts total" v={inr(partsTotal)} />
            <Row k="Downtime" v={`${draft.downtimeH} h planned`} />
            <Row k="Window" v={draft.window} />
          </dl>
        </div>

        {torn && active && (
          <div className="flex w-full flex-col gap-2">
            <PanelHead>Repair outcome</PanelHead>
            {active.status === "approved" && (
              <GhostButton
                onClick={() => {
                  setWO(active.id, { status: "in-progress" });
                  log({ machineId: "cnc-04", kind: "repair", text: `${active.id} started. Machine isolated for planned work.`, simulated: true });
                }}
              >
                <Wrench size={14} /> Start repair
              </GhostButton>
            )}
            <select value={finding} onChange={(e) => setFinding(e.target.value)} aria-label="What was found" className="h-9 rounded-[2px] border border-[var(--rule)] bg-graphite-2 px-2 text-[13px] text-fg">
              <option value="">What was found?</option>
              {findingsFor.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!finding}
              onClick={() => {
                completeRepair(active.id, finding);
                useKarkhana.getState().setTagTorn(false);
                setFinding("");
              }}
              className="h-9 rounded-[2px] bg-paper font-display text-[13px] font-semibold uppercase tracking-[0.06em] text-ink disabled:opacity-40"
            >
              Record outcome and close
            </button>
            <p className="text-[11.5px] leading-snug text-fg-faint">Closing updates the simulated machine condition and the timeline. The diagnostic model is not retrained automatically.</p>
          </div>
        )}
        {last?.status === "completed" && !active && (
          <p className="text-[13px] leading-snug text-fg-dim">
            Last repair: {last.outcome?.finding}.
          </p>
        )}
      </aside>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="grid grid-cols-[86px_1fr] gap-2">
      <dt className="font-display text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-soft">{k}</dt>
      <dd>{v}</dd>
    </div>
  );
}

function CostPlate({ title, total, rows, formula, win }: { title: string; total: number; rows: [string, number][]; formula: string; win: boolean }) {
  return (
    <div className={clsx("rounded-[2px] p-4", win ? "mat-aluminium" : "instrument")}>
      <div className={clsx("font-display text-[13px] font-semibold uppercase tracking-[0.08em]", win ? "engraved" : "text-fg-dim")}>{title}</div>
      <div className={clsx("mt-1 font-display text-[30px] font-bold leading-none tabular-nums", win ? "engraved" : "text-fg")}>{inr(total)}</div>
      <dl className={clsx("mt-3 flex flex-col gap-1 text-[12.5px]", win ? "engraved" : "text-fg-dim")}>
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-2">
            <dt>{k}</dt>
            <dd className="font-mono tabular-nums">{inr(v)}</dd>
          </div>
        ))}
      </dl>
      <p className={clsx("mt-3 font-mono text-[9.5px] leading-snug", win ? "text-ink-soft" : "text-fg-faint")}>{formula}</p>
    </div>
  );
}

function Tornado({ rows }: { rows: { label: string; low: number; high: number; base: number }[] }) {
  const W = 640;
  const L = 250; // label column
  const R = W - 70;
  const vals = rows.flatMap((r) => [r.low, r.high, r.base, 0]);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const sx = (v: number) => L + ((v - lo) / (hi - lo || 1)) * (R - L);
  const H = rows.length * 30 + 22;
  return (
    <figure>
      <figcaption className="mb-1 font-mono text-[10.5px] text-fg-dim">Sensitivity: saving from planning as each assumption swings (dashed line is the current case)</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
        <line x1={sx(0)} x2={sx(0)} y1={0} y2={H - 16} stroke="rgba(229,225,212,0.35)" />
        <line x1={sx(rows[0]?.base ?? 0)} x2={sx(rows[0]?.base ?? 0)} y1={0} y2={H - 16} stroke="#b99b70" strokeDasharray="3 3" />
        {rows.map((r, i) => {
          const a = sx(Math.min(r.low, r.high));
          const b = sx(Math.max(r.low, r.high));
          const y = i * 30 + 4;
          return (
            <g key={r.label}>
              <text x={0} y={y + 14} fill="#a8a69d" fontSize="12" fontFamily="var(--font-barlow)">
                {r.label}
              </text>
              <rect x={a} y={y + 5} width={Math.max(2, b - a)} height={12} fill={Math.min(r.low, r.high) < 0 ? "#db8d69" : "#9aae90"} opacity={0.85} />
              <text x={b + 5} y={y + 15} fill="#7c7c75" fontSize="10" fontFamily="var(--font-martian)">
                {inr(Math.max(r.low, r.high))}
              </text>
            </g>
          );
        })}
        <text x={sx(0)} y={H - 4} textAnchor="middle" fill="#7c7c75" fontSize="10" fontFamily="var(--font-martian)">
          ₹0
        </text>
        <text x={L} y={H - 4} fill="#7c7c75" fontSize="10" fontFamily="var(--font-martian)">
          {inr(lo)}
        </text>
      </svg>
    </figure>
  );
}
