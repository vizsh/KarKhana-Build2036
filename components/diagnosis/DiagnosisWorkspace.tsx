"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import clsx from "clsx";
import { ArrowRight, Crosshair } from "@phosphor-icons/react";
import { useAnalysis, useDecision, useMachineTag } from "@/lib/useAnalysis";
import { useKarkhana } from "@/lib/store";
import { investigation } from "@/lib/engine/agents";
import { PARTS, QUOTES, inr } from "@/lib/engine/decision";
import { componentLabel } from "@/lib/components";
import type { EvidenceItem, HypothesisOut } from "@/lib/engine/analyze";
import { InspectionTag } from "@/components/world/Tag";
import { ProvenanceMark } from "@/components/world/Marks";
import { Plate } from "@/components/world/Plate";
import { AgentTimeline } from "./AgentTimeline";
import { PrognosisBand } from "./PrognosisBand";
import { Walkthrough } from "./Walkthrough";
import dynamic from "next/dynamic";

const Waterfall3D = dynamic(() => import("@/components/charts/Waterfall3D").then((m) => m.Waterfall3D), {
  ssr: false,
  loading: () => <div className="grid h-[360px] place-items-center rounded-[14px] border border-white/[0.07] font-mono text-[11px] uppercase tracking-[0.1em] text-fg-faint">Computing 30 days of spectra</div>,
});
import { plannedWindow } from "@/lib/approval";

function zText(z: number) {
  if (!Number.isFinite(z)) return "n/a";
  if (Math.abs(z) > 12) return z > 0 ? "above 12 sigma" : "below -12 sigma";
  return `${z >= 0 ? "+" : ""}${z.toFixed(1)} sigma`;
}

function Rivets({ n }: { n: number }) {
  return (
    <span className="inline-flex gap-1" aria-label={`${n} of 4`}>
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className={clsx("h-2.5 w-2.5 rounded-full", i < n ? "bg-[radial-gradient(circle_at_35%_30%,#f1efe7,#b9b6aa_45%,#6d6b63)]" : "border border-[var(--rule)]")} />
      ))}
    </span>
  );
}

export function DiagnosisWorkspace() {
  const router = useRouter();
  const [walk, setWalk] = useState(false);
  const { analysis, params } = useAnalysis();
  const decision = useDecision();
  const tag = useMachineTag("cnc-04", analysis.tag);
  const select = useKarkhana((s) => s.select);
  const workOrders = useKarkhana((s) => s.workOrders);
  const chosen = useKarkhana((s) => s.chosenSupplier);
  const approved = workOrders.some((w) => w.machineId === "cnc-04" && (w.status === "approved" || w.status === "in-progress" || w.status === "completed"));
  const top = analysis.hypotheses[0];

  const leadDays = useMemo(() => {
    const ps = PARTS.filter((p) => p.fits.includes(top.componentId));
    return Math.max(0, ...ps.map((p) => (QUOTES[p.id]?.find((x) => x.supplierId === chosen[p.id]) ?? QUOTES[p.id]?.[0])?.leadDays ?? 0));
  }, [top.componentId, chosen]);
  const slot = plannedWindow(leadDays);

  const steps = useMemo(() => {
    const part = PARTS.find((p) => p.fits.includes(top.componentId));
    const q = part ? QUOTES[part.id]?.find((x) => x.supplierId === chosen[part.id]) ?? QUOTES[part.id]?.[0] : undefined;
    return investigation(analysis, decision, {
      approved,
      partLabel: part ? `${part.name} (${part.partNo})` : "No catalogue part for this component",
      supplierLine: q ? `${q.supplier}, ${q.area}: ${inr(q.price)}, about ${q.leadDays} days.` : "No quote.",
    });
  }, [analysis, decision, approved, chosen, top.componentId]);

  const showEvidence = (e: EvidenceItem) => {
    select({ component: e.componentId, evidence: e.id, markerHz: e.markerHz ?? null, sensor: "cnc-04-vib-1" });
    router.push("/inspect");
  };

  const pipeline = [
    ["Validate", analysis.quality.verdict],
    ["Operating state", analysis.state],
    ["Features", "11 + 4 axis"],
    ["Baseline", `${analysis.baseline.samples} windows`],
    ["Score", "rules, robust z"],
    ["Hypotheses", String(analysis.hypotheses.filter((h) => h.strength >= 0.4).length)],
    ["Evidence", `${top.evidence.filter((e) => e.supports).length} supporting`],
    ["Risk", top.strength >= 0.4 ? "needs inspection" : "low"],
    ["Recommend", top.strength >= 0.4 ? "planned repair" : "none"],
    ["Feedback", workOrders.some((w) => w.status === "completed") ? "outcome logged" : "pending"],
  ];

  return (
    <div className="mx-auto w-full max-w-[1500px] px-4 py-6 md:px-8">
      <ol className="no-scrollbar mb-8 flex overflow-x-auto border-y border-[var(--rule)]" aria-label="Analysis pipeline">
        {pipeline.map(([k, v], i) => (
          <li key={k} className="flex min-w-[118px] flex-1 flex-col border-r border-[var(--rule)] px-3 py-2 last:border-r-0">
            <span className="font-mono text-[10px] text-fg-faint">{String(i + 1).padStart(2, "0")}</span>
            <span className="font-display text-[13px] font-semibold uppercase tracking-[0.05em] text-fg">{k}</span>
            <span className="font-mono text-[11px] text-signal">{v}</span>
          </li>
        ))}
      </ol>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-10">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
            <InspectionTag state={tag.tag} machine="CNC-04" note={tag.note || (top.strength >= 0.4 ? top.nextCheck : "Running within monitored conditions.")} size="lg" className="mt-8 shrink-0" />
            <div className="min-w-0">
              <h1 className="font-headline text-[34px] font-semibold leading-[1.02] tracking-[-0.03em] text-fg md:text-[42px]">
                {top.strength < 0.4 ? "No fault hypothesis passes the evidence threshold." : top.fault}
              </h1>
              <p className="mt-3 max-w-[62ch] text-[15px] leading-relaxed text-fg-dim">
                {top.strength < 0.4
                  ? "Features sit inside the machine's own baseline at matched speed, load and feed. Monitoring continues."
                  : `The evidence is consistent with this fault but does not prove it. ${top.nextCheck}`}
              </p>
              {top.strength >= 0.4 && (
                <div className="mt-5 flex flex-wrap gap-3">
                  <button type="button" onClick={() => setWalk(true)} className="inline-flex h-10 items-center gap-2 rounded-full bg-paper px-5 text-[14px] font-semibold text-ink transition-transform hover:scale-[1.02]">
                    Walk me through it <ArrowRight size={15} weight="bold" />
                  </button>
                  <Link href="/maintenance" className="mat-aluminium engraved inline-flex h-10 items-center gap-2 rounded-[2px] px-4 font-display text-[14px] font-semibold uppercase tracking-[0.08em]">
                    Plan the repair <ArrowRight size={16} weight="bold" />
                  </Link>
                  <Link href="/inspect" className="inline-flex h-10 items-center gap-2 rounded-[2px] border border-[var(--rule)] px-4 font-display text-[14px] font-semibold uppercase tracking-[0.08em] text-fg hover:bg-graphite-3">
                    Inspect the machine
                  </Link>
                </div>
              )}
            </div>
          </div>

          <PrognosisBand params={params} slot={top.strength >= 0.4 ? slot : undefined} />

          <section aria-labelledby="wf-h" className="flex flex-col gap-3">
            <h2 id="wf-h" className="font-headline text-[22px] font-semibold tracking-[-0.02em] text-fg">How the fault grew, day by day</h2>
            <Waterfall3D params={params} />
          </section>

          {analysis.hypotheses
            .filter((h) => h.id !== "h-sensor" || h.strength >= 0.3)
            .map((h, i) => (
              <HypothesisSheet key={h.id} h={h} rank={i} onEvidence={showEvidence} wear={params.bearingWear} />
            ))}
        </div>

        <aside className="flex flex-col gap-8 lg:sticky lg:top-6 lg:self-start">
          <AgentTimeline
            steps={steps}
            onFocus={(s) => {
              if (s.componentId) select({ component: s.componentId });
              router.push("/inspect");
            }}
          />
          <div className="border-t border-[var(--rule)] pt-5 text-[12.5px] leading-relaxed text-fg-faint">
            <p>
              Evidence strength is a weighted, saturating score of robust deviations from this machine&apos;s baseline. It is not a probability of failure, and the scoring has not been validated on field data.
            </p>
          </div>
        </aside>
      </div>
      <Walkthrough open={walk} onClose={() => setWalk(false)} analysis={analysis} decision={decision} params={params} slot={slot} />
    </div>
  );
}

function HypothesisSheet({ h, rank, onEvidence }: { h: HypothesisOut; rank: number; onEvidence: (e: EvidenceItem) => void; wear: number }) {
  const n = h.strength > 0.85 ? 4 : h.strength > 0.6 ? 3 : h.strength > 0.4 ? 2 : h.strength > 0.15 ? 1 : 0;
  const quiet = h.strength < 0.4;
  return (
    <section className={clsx("relative", quiet && "opacity-80")} aria-labelledby={h.id}>
      <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[var(--rule)] pb-2">
        <h2 id={h.id} className={clsx("font-display font-semibold text-fg", rank === 0 ? "text-[22px]" : "text-[18px]")}>
          {h.fault}
        </h2>
        <span className="flex items-center gap-3 font-mono text-[11px] uppercase text-fg-dim">
          <Rivets n={n} /> {h.confidence} evidence
          <ProvenanceMark kind="inferred" />
        </span>
      </div>
      <p className="mt-2 text-[13px] text-fg-dim">Component: {componentLabel(h.componentId)}</p>

      {h.evidence.length > 0 && (
        <Plate rivets={false} className="mt-4 overflow-x-auto px-0 py-0">
          <table className="w-full min-w-[560px] text-left">
            <thead>
              <tr className="engraved font-display text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-soft">
                <th className="px-4 pb-1.5 pt-3 font-semibold">Evidence</th>
                <th className="px-2 pb-1.5 pt-3 text-right font-semibold">Now</th>
                <th className="px-2 pb-1.5 pt-3 text-right font-semibold">Baseline</th>
                <th className="px-2 pb-1.5 pt-3 text-right font-semibold">Deviation</th>
                <th className="px-4 pb-1.5 pt-3 font-semibold">Source</th>
              </tr>
            </thead>
            <tbody className="engraved text-[13px]">
              {h.evidence.map((e) => (
                <tr key={e.id} className="border-t border-ink/15">
                  <td className="px-4 py-2">
                    <span className={clsx(e.supports ? "font-medium" : "text-ink-soft")}>{e.label}</span>
                  </td>
                  <td className="px-2 py-2 text-right font-mono tabular-nums">
                    {e.value.toFixed(e.value > 10 ? 1 : 3)} {e.unit}
                  </td>
                  <td className="px-2 py-2 text-right font-mono tabular-nums text-ink-soft">
                    {e.baseline.toFixed(e.baseline > 10 ? 1 : 3)} {e.unit}
                  </td>
                  <td className={clsx("px-2 py-2 text-right font-mono tabular-nums", e.supports ? "text-[#8a3f2f]" : "text-ink-soft")}>{zText(e.z)}</td>
                  <td className="px-4 py-2">
                    <span className="flex items-center gap-2">
                      <ProvenanceMark kind={e.provenance} onPlate />
                      <button type="button" onClick={() => onEvidence(e)} className="text-ink-soft hover:text-ink" title="Show this evidence on the machine">
                        <Crosshair size={15} aria-label="Show on machine" />
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Plate>
      )}

      {!quiet && (
        <div className="mt-4 grid grid-cols-1 gap-6 text-[13.5px] leading-snug md:grid-cols-3">
          <div>
            <h3 className="font-display text-[12px] font-semibold uppercase tracking-[0.08em] text-fg-dim">Alternative explanations</h3>
            <ul className="mt-1.5 flex flex-col gap-1 text-fg">
              {h.alternatives.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="font-display text-[12px] font-semibold uppercase tracking-[0.08em] text-fg-dim">Data limitations</h3>
            <ul className="mt-1.5 flex flex-col gap-1 text-fg-dim">
              {h.limitations.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="font-display text-[12px] font-semibold uppercase tracking-[0.08em] text-fg-dim">Recommended inspection</h3>
            <p className="mt-1.5 text-fg">{h.nextCheck}</p>
          </div>
        </div>
      )}
    </section>
  );
}
