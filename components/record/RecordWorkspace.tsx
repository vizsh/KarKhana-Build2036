"use client";

import { useSession } from "@/lib/session";
import { useMemo, useState } from "react";
import clsx from "clsx";
import { DownloadSimple, SealCheck, SealWarning, UploadSimple, ShieldCheck } from "@phosphor-icons/react";
import { plant } from "@/lib/plant";
import { useKarkhana } from "@/lib/store";
import { useAnalysis, useMachineTag } from "@/lib/useAnalysis";
import { simulateShift } from "@/lib/engine/shift";
import { seal, verify, download, canonical } from "@/lib/fingerprint";
import { ProvenanceMark } from "@/components/world/Marks";

type Section = "identity" | "utilisation" | "condition" | "maintenance" | "energy";
const SECTIONS: { id: Section; label: string; desc: string }[] = [
  { id: "identity", label: "Machine identity", desc: "Model, year, rating, sensors fitted" },
  { id: "utilisation", label: "Utilisation and OEE", desc: "Availability, performance, quality, good parts" },
  { id: "condition", label: "Condition", desc: "Current tag, top hypothesis and evidence strength" },
  { id: "maintenance", label: "Maintenance history", desc: "Work orders and their outcomes" },
  { id: "energy", label: "Energy", desc: "kWh per day and per good part" },
];

/**
 * Machine health record: a consent-based, tamper-evident history the owner can share with a
 * lender, an insurer or a buyer. The owner picks the sections; the export carries a SHA-256
 * fingerprint anyone can recheck here. It is not a legal signature.
 */
export function RecordWorkspace() {
  const { analysis } = useAnalysis();
  const hero = useMachineTag("cnc-04", analysis.tag);
  const wear = useKarkhana((s) => s.sim.bearingWear);
  const workOrders = useKarkhana((s) => s.workOrders);
  const timeline = useKarkhana((s) => s.timeline);
  const shift = useMemo(() => simulateShift(wear > 0.3 ? "degraded" : "normal", 0), [wear]);
  const [machineId, setMachineId] = useState("cnc-04");
  const [on, setOn] = useState<Record<Section, boolean>>({ identity: true, utilisation: true, condition: true, maintenance: true, energy: true });
  const [issued, setIssued] = useState<{ value: string; name: string } | null>(null);
  const [check, setCheck] = useState<{ ok: boolean; value: string; name: string } | null>(null);

  const m = plant.machines.find((x) => x.id === machineId)!;
  const run = shift.machines.find((x) => x.id === machineId);

  const body = useMemo(() => {
    const b: Record<string, unknown> = { record: "Machine health record", plant: "Demo Plant 01", machine: m.name, data: "simulated demo plant" };
    if (on.identity) b.identity = { model: m.model, year: m.year, ratedKW: m.ratedKW, sensors: m.sensors.map((s) => `${s.kind}: ${s.placement}`) };
    if (on.utilisation && run) b.utilisation = { day: "representative two-shift day", availability: +run.oee.availability.toFixed(3), performance: +run.oee.performance.toFixed(3), quality: +run.oee.quality.toFixed(3), oee: +run.oee.oee.toFixed(3), goodParts: run.parts - run.rejects, classifierAgreementWithTruth: +run.agreement.toFixed(3) };
    if (on.condition)
      b.condition =
        machineId === "cnc-04"
          ? { tag: hero.tag, hypothesis: analysis.hypotheses[0].fault, evidenceStrength: +analysis.hypotheses[0].strength.toFixed(2), note: "Evidence strength is a score, not a probability." }
          : { tag: m.state, note: m.stateNote };
    if (on.maintenance) b.maintenance = workOrders.filter((w) => w.machineId === machineId).map((w) => ({ id: w.id, fault: w.fault, status: w.status, window: w.window, costPlanned: w.costPlanned, outcome: w.outcome?.finding ?? null }));
    if (on.energy && run) b.energy = { kWhPerDay: +run.kWh.toFixed(1), kWhPerGoodPart: +(run.kWh / Math.max(1, run.parts - run.rejects)).toFixed(3) };
    b.events = timeline.filter((e) => e.machineId === machineId).length;
    return b;
  }, [m, run, on, machineId, hero.tag, analysis, workOrders, timeline]);

  const issue = async () => {
    const doc: Awaited<ReturnType<typeof seal>> & { serverRecord?: unknown } = await seal({ ...body, issued: new Date().toISOString() });
    // the owner's records are also signed by the server's Ed25519 key, which a lender can check
    if (useSession.getState().session?.role === "owner") {
      const r = await fetch("/api/v1/records", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ body: doc.body }) });
      if (r.ok) doc.serverRecord = (await r.json()).record;
    }
    const name = `karkhana-health-record-${m.id}.json`;
    download(name, JSON.stringify(doc, null, 2));
    setIssued({ value: doc.fingerprint.value, name });
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const doc = JSON.parse(await f.text());
      const r = await verify(doc);
      if (doc.serverRecord?.signature) {
        const v = await fetch("/api/v1/records/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ body: doc.serverRecord.body, signature: doc.serverRecord.signature, keyId: doc.serverRecord.keyId }) }).then((x) => x.json()).catch(() => ({ valid: false }));
        setCheck({ ok: r.ok && v.valid, value: `${r.value} · server signature ${v.valid ? "valid" : "INVALID"}`, name: f.name });
      } else setCheck({ ...r, name: f.name });
    } catch {
      setCheck({ ok: false, value: "not a valid record", name: f.name });
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 py-6 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-fg-faint">Machine health record · consent-based · tamper-evident</p>
          <h1 className="mt-1 font-headline text-[34px] font-semibold leading-[1.02] tracking-[-0.03em] text-fg md:text-[44px]">Turn uptime into credit.</h1>
          <p className="mt-2 max-w-[74ch] text-[14.5px] leading-relaxed text-fg-dim">
            Lenders, insurers and buyers trust operating data more than promises. Choose what to share; Karkhana seals it with a fingerprint so anyone can check it has not been edited since it was issued.
          </p>
        </div>
        <div className="flex gap-2">
          <ProvenanceMark kind="simulated" />
          <ProvenanceMark kind="calculated" />
        </div>
      </header>

      <div className="mt-8 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <section className="flex flex-col gap-5 rounded-[16px] border border-white/[0.07] bg-[#101415] p-5">
          <div>
            <h2 className="font-headline text-[18px] font-semibold text-fg">Machine</h2>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {plant.machines.map((x) => (
                <button key={x.id} type="button" aria-pressed={machineId === x.id} onClick={() => setMachineId(x.id)} className={clsx("h-8 rounded-full px-3 text-[12.5px]", machineId === x.id ? "bg-paper text-ink" : "border border-white/12 text-fg-dim hover:text-fg")}>
                  {x.name}
                </button>
              ))}
            </div>
          </div>
          <div>
            <h2 className="font-headline text-[18px] font-semibold text-fg">What to share</h2>
            <ul className="mt-2 flex flex-col gap-1">
              {SECTIONS.map((s) => (
                <li key={s.id}>
                  <label className="flex cursor-pointer items-start gap-3 rounded-[10px] px-2 py-2 hover:bg-white/[0.04]">
                    <input type="checkbox" checked={on[s.id]} onChange={(e) => setOn((o) => ({ ...o, [s.id]: e.target.checked }))} className="mt-1 accent-[var(--signal)]" />
                    <span>
                      <span className="block text-[14px] text-fg">{s.label}</span>
                      <span className="block text-[12px] text-fg-faint">{s.desc}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
          <button type="button" onClick={issue} className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-paper px-5 text-[14px] font-semibold text-ink">
            <DownloadSimple size={16} /> Issue and download the record
          </button>
          {issued && (
            <div className="rounded-[12px] border border-[#43c47a]/30 bg-[#0f1f16] p-3">
              <div className="flex items-center gap-2 text-[13px] text-[#6fe39f]">
                <ShieldCheck size={15} /> Issued {issued.name}
              </div>
              <div className="mt-1 break-all font-mono text-[10.5px] text-fg-dim">SHA-256 {issued.value}</div>
            </div>
          )}
        </section>

        <section className="flex flex-col gap-4">
          <div className="rounded-[16px] border border-white/[0.07] bg-[#101415] p-5">
            <h2 className="font-headline text-[18px] font-semibold text-fg">Preview</h2>
            <pre className="mt-3 max-h-[340px] overflow-auto rounded-[10px] bg-black/30 p-3 font-mono text-[11px] leading-relaxed text-signal">{JSON.stringify(body, null, 2)}</pre>
            <p className="mt-2 font-mono text-[10.5px] text-fg-faint">{canonical(body).length.toLocaleString("en-IN")} bytes of canonical JSON are fingerprinted, plus the issue time.</p>
          </div>
          <div className="rounded-[16px] border border-white/[0.07] bg-[#101415] p-5">
            <h2 className="font-headline text-[18px] font-semibold text-fg">Check a record</h2>
            <p className="mt-1 text-[13px] text-fg-dim">A lender can drop a record here. Any edit to the content, even one digit, changes the fingerprint.</p>
            <label className="mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-[12px] border border-dashed border-white/15 px-4 py-6 text-[13.5px] text-fg-dim hover:border-white/30 hover:text-fg">
              <UploadSimple size={16} /> Choose a record file
              <input type="file" accept="application/json,.json" className="sr-only" aria-label="Record file to check" onChange={(e) => void onFile(e.target.files?.[0])} />
            </label>
            {check && (
              <div className={clsx("mt-3 flex items-start gap-2 rounded-[12px] p-3 text-[13px]", check.ok ? "bg-[#0f1f16] text-[#6fe39f]" : "bg-[#2a110d] text-[#ff8a6b]")} role="status">
                {check.ok ? <SealCheck size={16} className="mt-0.5" /> : <SealWarning size={16} className="mt-0.5" />}
                <span>
                  {check.ok ? `${check.name} is intact: its content matches its fingerprint.` : `${check.name} does not match its fingerprint: it was edited after issue, or it is not a Karkhana record.`}
                </span>
              </div>
            )}
            <p className="mt-3 text-[11.5px] leading-snug text-fg-faint">A fingerprint shows the file is unchanged since issue. It does not prove who issued it; a production version would add a signature from the plant&apos;s key.</p>
          </div>
        </section>
      </div>
    </div>
  );
}
