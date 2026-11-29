"use client";

import { useSession } from "@/lib/session";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { Camera, ListBullets, PencilSimple, UploadSimple, Check, ArrowLeft, ArrowRight } from "@phosphor-icons/react";
import { extractNameplate, type Extracted } from "@/lib/nameplate";
import { useKarkhana } from "@/lib/store";
import { simulateAxis, simulateSpindle, DEGRADED } from "@/lib/engine/sim";
import { Plate, Engraved } from "@/components/world/Plate";
import { ProvenanceMark } from "@/components/world/Marks";
import { PanelHead, GhostButton } from "@/components/ui/controls";
import type { SensorPin } from "@/components/three/MachineScene";

const MachineScene = dynamic(() => import("@/components/three/MachineScene").then((m) => m.MachineScene), { ssr: false, loading: () => <div className="grid h-full place-items-center font-mono text-[12px] text-fg-faint">Loading the machine model</div> });

const STEPS = ["Add machine", "Identity", "Sensor tier", "Placement", "Data", "Profile"];

const TEMPLATES = {
  vmc: { type: "Vertical machining centre", model: "VMC 850 class", ratedKW: "11", rpm: "8000", faults: ["Spindle bearing wear", "Ball-screw backlash", "Tool-holder runout", "Coolant pump failure"] },
  lathe: { type: "CNC turning centre", model: "TC 200 class", ratedKW: "7.5", rpm: "4000", faults: ["Spindle bearing wear", "Chuck hydraulic leak", "Turret indexing error"] },
  compressor: { type: "Screw air compressor", model: "22 kW class", ratedKW: "22", rpm: "2950", faults: ["Air leaks", "Air-end bearing wear", "Overheating", "Unload valve fault"] },
  press: { type: "Mechanical power press", model: "63 t class", ratedKW: "7.5", rpm: "1440", faults: ["Clutch-brake wear", "Flywheel bearing wear", "Overload"] },
} as const;
type TemplateKey = keyof typeof TEMPLATES;

const TIERS = [
  { id: "T0", name: "No installation", needs: "Photos, nameplate, bills, the breakdown register", gives: "Machine profile, energy baseline from the bill, downtime history" },
  { id: "T1", name: "Current clamp", needs: "Split-core CT on the machine feeder, fitted by an electrician", gives: "Run, idle and off states, current RMS, energy per machine, electrical faults" },
  { id: "T2", name: "Vibration", needs: "Accelerometer on the bearing housing, magnet or stud mount", gives: "Bearing, imbalance, misalignment and looseness signatures; FFT and envelope analysis" },
  { id: "T3", name: "Controller data", needs: "Network access to the CNC or PLC (OPC UA, Modbus, MTConnect) where the controller supports it", gives: "Spindle load, axis position, alarms, cycle counts, job IDs" },
  { id: "T4", name: "Vision", needs: "Fixed camera and lighting at the inspection point", gives: "Surface defect screening on parts" },
];

const PINS: (SensorPin & { tier: string })[] = [
  { id: "cnc-04-vib-1", label: "Spindle housing", kind: "vibration", tier: "T2" },
  { id: "cnc-04-temp-1", label: "Bearing housing temp", kind: "temperature", tier: "T2" },
  { id: "cnc-04-ct-1", label: "Panel feeder clamp", kind: "current", tier: "T1" },
];

type Form = { name: string; type: string; maker: string; model: string; serial: string; year: string; location: string; ratedKW: string; rpm: string; schedule: string };

export function OnboardWorkspace() {
  const reduce = useReducedMotion();
  const addMachine = useKarkhana((s) => s.addMachine);
  const onboarded = useKarkhana((s) => s.onboarded);
  const [step, setStep] = useState(0);
  const [method, setMethod] = useState<"photo" | "template" | "manual" | "upload" | null>(null);
  const [template, setTemplate] = useState<TemplateKey>("vmc");
  const [img, setImg] = useState<string | null>(null);
  const [ocr, setOcr] = useState<{ status: "idle" | "running" | "done" | "error"; progress: number; text: string; fields: Extracted; error?: string }>({ status: "idle", progress: 0, text: "", fields: [] });
  const [form, setForm] = useState<Form>({ name: "", type: "", maker: "", model: "", serial: "", year: "", location: "", ratedKW: "", rpm: "", schedule: "Two shifts, 6:00 to 22:00, Monday to Saturday" });
  const [tiers, setTiers] = useState<string[]>(["T0", "T1"]);
  const [pins, setPins] = useState<string[]>(["cnc-04-ct-1"]);
  const [source, setSource] = useState<"simulated" | "csv" | "json" | "controller">("simulated");
  const [saved, setSaved] = useState(false);

  const applyTemplate = (k: TemplateKey) => {
    const t = TEMPLATES[k];
    setTemplate(k);
    setForm((f) => ({ ...f, type: t.type, model: f.model || t.model, ratedKW: f.ratedKW || t.ratedKW, rpm: f.rpm || t.rpm }));
  };

  const runOcr = async (file: File) => {
    setImg(URL.createObjectURL(file));
    setOcr({ status: "running", progress: 0, text: "", fields: [] });
    try {
      const { createWorker } = await import("tesseract.js");
      const worker = await createWorker("eng", 1, {
        logger: (m: { status: string; progress: number }) => m.status === "recognizing text" && setOcr((o) => ({ ...o, progress: m.progress })),
      });
      const { data } = await worker.recognize(file);
      await worker.terminate();
      const fields = extractNameplate(data.text);
      setOcr({ status: "done", progress: 1, text: data.text, fields });
      setForm((f) => {
        const g = (k: string) => fields.find((x) => x.field === k)?.value;
        return { ...f, model: g("model") ?? f.model, serial: g("serial") ?? f.serial, year: g("year") ?? f.year, ratedKW: g("ratedKW") ?? f.ratedKW, rpm: g("rpm") ?? f.rpm };
      });
    } catch (e) {
      setOcr({ status: "error", progress: 0, text: "", fields: [], error: (e as Error).message || "OCR failed" });
    }
  };

  const canNext = [method !== null, form.name.trim().length > 0 && form.type.trim().length > 0, tiers.length > 0, true, true, true][step];
  const tpl = TEMPLATES[template];

  const [serverNote, setServerNote] = useState<string | null>(null);
  const save = () => {
    addMachine({
      id: `m-${Date.now().toString(36)}`,
      ...form,
      tier: tiers,
      sensors: pins.map((p) => PINS.find((x) => x.id === p)?.label ?? p),
      dataSource: source === "simulated" ? "simulated stream" : source === "controller" ? "simulated controller tags" : `${source.toUpperCase()} import`,
      createdAt: Date.now(),
    });
    setSaved(true);
    // owners and supervisors also register the machine on the server, so a device can be bound to it
    const role = useSession.getState().session?.role;
    if (role === "owner" || role === "supervisor") {
      void fetch("/api/v1/machines", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: form.name, type: form.type || "other", maker: form.maker || undefined, model: form.model || undefined, serial: form.serial || undefined, ratedKW: Number(form.ratedKW) || 1, rpm: Number(form.rpm) || 1500 }),
      }).then((r) => setServerNote(r.ok ? "Registered on the server: add a device key in Machines & devices." : "Saved in this browser; the server did not accept it."));
    } else setServerNote("Saved in this browser. Sign in as the owner or supervisor to register it on the server.");
  };

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 py-6 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-headline text-[34px] font-semibold leading-[1.02] tracking-[-0.03em] text-fg md:text-[42px]">Add a machine</h1>
          <p className="mt-2 max-w-[66ch] text-[14.5px] text-fg-dim">An inspection walk-round, not a form. Start from a nameplate photo, a template or what you already know; add sensors only where they pay back.</p>
        </div>
        {onboarded.length > 0 && <span className="font-mono text-[12px] text-fg-dim">{onboarded.length} machine{onboarded.length > 1 ? "s" : ""} registered in this browser</span>}
      </header>

      <ol className="no-scrollbar mt-6 flex overflow-x-auto border-y border-[var(--rule)]" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s} className="flex-1">
            <button
              type="button"
              onClick={() => i <= step && setStep(i)}
              disabled={i > step}
              aria-current={i === step ? "step" : undefined}
              className={clsx("flex w-full min-w-[120px] items-center gap-2 px-3 py-2.5 text-left font-display text-[13px] font-semibold uppercase tracking-[0.06em]", i === step ? "bg-graphite-3 text-fg" : i < step ? "text-ok hover:bg-graphite-2" : "text-fg-faint")}
            >
              {i < step ? <Check size={14} weight="bold" /> : <span className="font-mono text-[11px]">{i + 1}</span>}
              {s}
            </button>
          </li>
        ))}
      </ol>

      <AnimatePresence mode="wait">
        <motion.div key={step} initial={reduce ? false : { opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} exit={reduce ? undefined : { opacity: 0, x: -12 }} transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }} className="mt-8 min-h-[420px]">
          {step === 0 && (
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {(
                  [
                    ["photo", Camera, "Scan the nameplate", "Photograph the rating plate. Text is read in your browser with Tesseract OCR, then you confirm every field."],
                    ["template", ListBullets, "Start from a template", "Machining centre, turning centre, compressor or press, with known failure modes."],
                    ["manual", PencilSimple, "Enter specifications", "Type what you know. Everything except a name and type is optional."],
                    ["upload", UploadSimple, "Upload existing data", "Logger or PLC exports in CSV or JSON go through the import workbench."],
                  ] as const
                ).map(([k, Icon, t, d]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setMethod(k)}
                    aria-pressed={method === k}
                    className={clsx("flex flex-col gap-2 border px-4 py-4 text-left transition-colors", method === k ? "border-signal bg-graphite-3" : "border-[var(--rule)] hover:bg-graphite-2")}
                  >
                    <Icon size={22} className="text-signal" aria-hidden />
                    <span className="font-display text-[16px] font-semibold uppercase tracking-[0.04em] text-fg">{t}</span>
                    <span className="text-[13px] leading-snug text-fg-dim">{d}</span>
                  </button>
                ))}
              </div>
              <div>
                {method === "photo" && (
                  <div className="flex flex-col gap-3">
                    <label className="flex cursor-pointer items-center gap-2 border border-dashed border-[var(--rule)] px-4 py-4 text-[14px] text-fg hover:bg-graphite-2">
                      <Camera size={18} /> Choose or take a photo of the nameplate
                      <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => e.target.files?.[0] && runOcr(e.target.files[0])} />
                    </label>
                    {img && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={img} alt="Nameplate photo" className="max-h-56 w-auto self-start object-contain" />
                    )}
                    {ocr.status === "running" && <p className="font-mono text-[12px] text-fg-dim">Reading text {Math.round(ocr.progress * 100)}%. The first run downloads the English model (about 10 MB).</p>}
                    {ocr.status === "error" && <p className="text-[13px] text-stop">OCR did not run: {ocr.error}. Enter the details by hand on the next step.</p>}
                    {ocr.status === "done" && (
                      <div className="mat-paper px-4 py-3 text-ink">
                        <div className="flex items-center justify-between">
                          <span className="font-display text-[14px] font-semibold uppercase tracking-[0.06em]">What the camera read</span>
                          <span className="font-mono text-[10px] uppercase">Tesseract OCR</span>
                        </div>
                        {ocr.fields.length ? (
                          <ul className="mt-2 flex flex-col gap-1 text-[13px]">
                            {ocr.fields.map((f) => (
                              <li key={f.field}>
                                <b>{f.field}</b>: {f.value} <span className="font-mono text-[10.5px] text-ink-soft">from &quot;{f.evidence}&quot;</span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="mt-2 text-[13px]">No rating fields were recognised. Retake the photo straight on and well lit, or enter the details by hand.</p>
                        )}
                        <details className="mt-2">
                          <summary className="cursor-pointer text-[12px] text-ink-soft">Raw text</summary>
                          <pre className="mt-1 max-h-32 overflow-auto whitespace-pre-wrap font-mono text-[10.5px]">{ocr.text || "(empty)"}</pre>
                        </details>
                      </div>
                    )}
                  </div>
                )}
                {method === "template" && (
                  <div className="flex flex-col gap-2">
                    {(Object.keys(TEMPLATES) as TemplateKey[]).map((k) => (
                      <button key={k} type="button" onClick={() => applyTemplate(k)} aria-pressed={template === k && form.type === TEMPLATES[k].type} className={clsx("flex items-baseline justify-between border px-4 py-3 text-left", template === k && form.type === TEMPLATES[k].type ? "border-signal bg-graphite-3" : "border-[var(--rule)] hover:bg-graphite-2")}>
                        <span className="text-[14px] text-fg">{TEMPLATES[k].type}</span>
                        <span className="font-mono text-[11px] text-fg-faint">
                          {TEMPLATES[k].ratedKW} kW, {TEMPLATES[k].rpm} rpm
                        </span>
                      </button>
                    ))}
                  </div>
                )}
                {method === "upload" && (
                  <p className="text-[14px] leading-relaxed text-fg-dim">
                    Register the machine here, then bring its data through the <Link href="/data" className="text-signal underline">import workbench</Link>, which checks timestamps, sampling rate, gaps and units before anything is analysed.
                  </p>
                )}
                {method === "manual" && <p className="text-[14px] text-fg-dim">Continue to fill in the machine&apos;s identity.</p>}
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2 xl:grid-cols-3">
              {(
                [
                  ["name", "Machine name", "CNC-07", true],
                  ["type", "Machine type", "Vertical machining centre", true],
                  ["maker", "Manufacturer", "As on the nameplate", false],
                  ["model", "Model", "", false],
                  ["serial", "Serial number", "If available", false],
                  ["year", "Year", "", false],
                  ["location", "Location in the shed", "Bay 2, near the north door", false],
                  ["ratedKW", "Rated power (kW)", "", false],
                  ["rpm", "Rated speed (rpm)", "", false],
                ] as const
              ).map(([k, label, ph, req]) => (
                <label key={k} className="flex flex-col gap-1.5">
                  <span className="text-[13px] text-fg-dim">
                    {label}
                    {req && <span className="text-inspect"> *</span>}
                  </span>
                  <input value={form[k]} placeholder={ph} onChange={(e) => setForm({ ...form, [k]: e.target.value })} className="h-10 rounded-[2px] border border-[var(--rule)] bg-graphite-2 px-3 text-[14px] text-fg placeholder:text-fg-faint" />
                  {ocr.fields.some((f) => f.field === k) && <span className="font-mono text-[10.5px] text-signal">From OCR, please check</span>}
                </label>
              ))}
              <label className="flex flex-col gap-1.5 md:col-span-2 xl:col-span-3">
                <span className="text-[13px] text-fg-dim">Operating schedule</span>
                <input value={form.schedule} onChange={(e) => setForm({ ...form, schedule: e.target.value })} className="h-10 rounded-[2px] border border-[var(--rule)] bg-graphite-2 px-3 text-[14px] text-fg" />
              </label>
            </div>
          )}

          {step === 2 && (
            <div className="flex flex-col divide-y divide-[var(--rule)] border-y border-[var(--rule)]">
              {TIERS.map((t) => {
                const on = tiers.includes(t.id);
                return (
                  <label key={t.id} className={clsx("grid cursor-pointer grid-cols-[28px_70px_minmax(0,1fr)] items-start gap-3 py-3.5 md:grid-cols-[28px_70px_220px_minmax(0,1fr)_minmax(0,1fr)]", on && "bg-graphite-2")}>
                    <input type="checkbox" checked={on} onChange={() => setTiers((xs) => (on ? xs.filter((x) => x !== t.id) : [...xs, t.id]))} className="mt-1 accent-[var(--signal)]" />
                    <span className="font-mono text-[13px] text-signal">{t.id}</span>
                    <span className="font-display text-[15px] font-semibold uppercase tracking-[0.04em] text-fg">{t.name}</span>
                    <span className="col-span-2 text-[13px] leading-snug text-fg-dim md:col-span-1">
                      <span className="text-fg-faint">Needs: </span>
                      {t.needs}
                    </span>
                    <span className="col-span-2 text-[13px] leading-snug text-fg md:col-span-1">
                      <span className="text-fg-faint">Gives: </span>
                      {t.gives}
                    </span>
                  </label>
                );
              })}
            </div>
          )}

          {step === 3 && <Placement form={form} tiers={tiers} pins={pins} setPins={setPins} reduce={!!reduce} template={template} />}

          {step === 4 && <DataStep source={source} setSource={setSource} />}

          {step === 5 && (
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <Plate inset={10} className="px-7 py-6">
                <Engraved as="h2" className="text-[40px] font-bold leading-none tracking-[0.06em]">
                  {form.name || "Unnamed"}
                </Engraved>
                <p className="engraved mt-1 text-[14px]">{[form.type, form.maker, form.model].filter(Boolean).join(", ")}</p>
                <dl className="engraved mt-4 grid grid-cols-2 gap-x-6 gap-y-1.5 border-t border-ink/20 pt-3 text-[13px]">
                  {(
                    [
                      ["Serial", form.serial],
                      ["Year", form.year],
                      ["Rated power", form.ratedKW && `${form.ratedKW} kW`],
                      ["Speed", form.rpm && `${form.rpm} rpm`],
                      ["Location", form.location],
                      ["Schedule", form.schedule],
                    ] as const
                  ).map(([k, v]) => (
                    <div key={k} className="contents">
                      <dt className="font-display text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-soft">{k}</dt>
                      <dd className="font-mono">{v || "not given"}</dd>
                    </div>
                  ))}
                </dl>
              </Plate>
              <div className="flex flex-col gap-4">
                <div>
                  <PanelHead>Monitoring configuration</PanelHead>
                  <ul className="mt-2 flex flex-col gap-1 text-[13.5px] text-fg">
                    <li>Tiers: {tiers.join(", ")}</li>
                    <li>Sensors: {pins.length ? pins.map((p) => PINS.find((x) => x.id === p)?.label).join(", ") : "none"}</li>
                    <li>Data: {source === "simulated" ? "simulated stream (demo)" : source === "controller" ? "simulated controller tags" : `${source.toUpperCase()} import`}</li>
                    <li>Baseline: first 7 to 14 running days, per operating state</li>
                    <li>Alerts: at most 3 a day, ranked by cost of delay</li>
                  </ul>
                </div>
                <div>
                  <PanelHead>Known failure modes ({tpl.type})</PanelHead>
                  <ul className="mt-2 flex flex-col gap-1 text-[13.5px] text-fg-dim">
                    {tpl.faults.map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <PanelHead>Expected data quality</PanelHead>
                  <p className="mt-2 text-[13.5px] text-fg-dim">
                    {tiers.includes("T2") ? "Vibration supports bearing and imbalance diagnosis." : "Without vibration, diagnosis is limited to running state, load and electrical behaviour."}{" "}
                    {tiers.includes("T3") ? "Controller tags add context for operating-state matching." : "Operating state will be inferred from current."}
                  </p>
                </div>
                {saved ? (
                  <p className="flex items-center gap-2 text-[14px] text-ok">
                    <Check size={16} weight="bold" /> {form.name} registered. It appears in the timeline; sensors start once hardware or data is connected.
                  </p>
                ) : null}
                {saved ? (
                  serverNote && <p className="text-[13px] text-fg-dim">{serverNote}</p>
                ) : (
                  <button type="button" onClick={save} className="mat-aluminium engraved h-11 self-start rounded-[2px] px-6 font-display text-[15px] font-semibold uppercase tracking-[0.08em]">
                    Create machine profile
                  </button>
                )}
              </div>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      <div className="mt-8 flex items-center justify-between border-t border-[var(--rule)] pt-4">
        <GhostButton onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
          <ArrowLeft size={14} /> Back
        </GhostButton>
        {step < STEPS.length - 1 && (
          <button
            type="button"
            disabled={!canNext}
            onClick={() => {
              if (step === 0 && method === "template" && !form.type) applyTemplate(template);
              setStep((s) => s + 1);
            }}
            className="inline-flex h-10 items-center gap-2 rounded-[2px] bg-paper px-5 font-display text-[14px] font-semibold uppercase tracking-[0.08em] text-ink disabled:opacity-40"
          >
            Continue <ArrowRight size={15} weight="bold" />
          </button>
        )}
      </div>
    </div>
  );
}

function Placement({ form, tiers, pins, setPins, reduce, template }: { form: Form; tiers: string[]; pins: string[]; setPins: (f: (x: string[]) => string[]) => void; reduce: boolean; template: TemplateKey }) {
  const axis = useMemo(() => simulateAxis(DEGRADED), []);
  const isVmc = template === "vmc" || /machining|vmc/i.test(form.type);
  const allowed = PINS.filter((p) => tiers.includes(p.tier));
  const toggle = (id: string) => setPins((xs) => (xs.includes(id) ? xs.filter((x) => x !== id) : [...xs, id]));
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div className="relative h-[460px] overflow-hidden bg-[#171a1b]">
        {isVmc ? (
          <MachineScene
            mode="sensors"
            highlight={null}
            hover={null}
            setHover={() => undefined}
            pick={(id) => allowed.some((p) => p.id === id) && toggle(id)}
            thermal={{}}
            axis={axis}
            vibration={0}
            status="ok"
            sensors={allowed}
            selectedSensor={pins[pins.length - 1] ?? null}
            onSensor={toggle}
            componentLabel={(id) => PINS.find((p) => p.id === id)?.label ?? id}
            reduceMotion={reduce}
          />
        ) : (
          <div className="grid h-full place-items-center px-8 text-center text-[14px] text-fg-dim">The 3D placement guide is available for machining centres in this prototype. For other machines, choose positions from the list.</div>
        )}
      </div>
      <div className="flex flex-col gap-3">
        <PanelHead>Sensor positions</PanelHead>
        <p className="text-[13px] text-fg-dim">Select a pin on the machine or a row below. Positions follow the tiers you chose.</p>
        {allowed.length === 0 && <p className="text-[13px] text-inspect">T0 needs no sensors. Add T1 or T2 on the previous step to place hardware.</p>}
        {allowed.map((p) => (
          <label key={p.id} className="flex cursor-pointer items-center gap-3 border-b border-[var(--rule)] py-2">
            <input type="checkbox" checked={pins.includes(p.id)} onChange={() => toggle(p.id)} className="accent-[var(--signal)]" />
            <span className="text-[14px] text-fg">{p.label}</span>
            <span className="ml-auto font-mono text-[11px] text-fg-faint">
              {p.tier}, {p.kind}
            </span>
          </label>
        ))}
        <p className="text-[12px] leading-snug text-fg-faint">Installing a current clamp requires an electrician and suitable rated hardware. This step plans positions; it does not connect anything.</p>
      </div>
    </div>
  );
}

function DataStep({ source, setSource }: { source: "simulated" | "csv" | "json" | "controller"; setSource: (s: "simulated" | "csv" | "json" | "controller") => void }) {
  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <div className="flex flex-col gap-2">
        {(
          [
            ["simulated", "Simulated data", "Use the demo stream to explore the workflow."],
            ["csv", "CSV upload", "Spreadsheet or logger export, validated in the import workbench."],
            ["json", "JSON upload", "Records or a samples array."],
            ["controller", "Controller simulation", "Tags as they would arrive from a CNC or PLC."],
          ] as const
        ).map(([k, t, d]) => (
          <button key={k} type="button" onClick={() => setSource(k)} aria-pressed={source === k} className={clsx("flex flex-col border px-4 py-3 text-left", source === k ? "border-signal bg-graphite-3" : "border-[var(--rule)] hover:bg-graphite-2")}>
            <span className="text-[14.5px] text-fg">{t}</span>
            <span className="text-[12.5px] text-fg-dim">{d}</span>
          </button>
        ))}
      </div>
      <div>
        {source === "controller" ? (
          <ControllerSim />
        ) : source === "simulated" ? (
          <p className="text-[14px] leading-relaxed text-fg-dim">The machine will use the deterministic simulation stream, labelled simulated everywhere it appears.</p>
        ) : (
          <p className="text-[14px] leading-relaxed text-fg-dim">
            Files are mapped and checked in the <Link href="/data" className="text-signal underline">import workbench</Link>. You can finish the profile now and import afterwards.
          </p>
        )}
      </div>
    </div>
  );
}

/** Simulated controller tags derived from the CNC-04 simulation, refreshed once a second. */
function ControllerSim() {
  const sim = useMemo(() => ({ axis: simulateAxis(DEGRADED), vib: simulateSpindle(DEGRADED, 2048) }), []);
  const [t, setT] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setT((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const i = (t * 173) % sim.axis.t.length;
  const tags = [
    ["Spindle speed", `${DEGRADED.rpm}`, "rpm"],
    ["X axis position", sim.axis.act[i].toFixed(3), "mm"],
    ["Feed rate", `${DEGRADED.feed}`, "mm/min"],
    ["Machine state", "RUNNING", "enum"],
    ["Cycle counter", String(4810 + Math.floor(t / 7)), "count"],
    ["Alarm state", "NONE", "enum"],
    ["Job ID", "FLG-2211-B", "id"],
  ];
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <PanelHead>Controller tags</PanelHead>
        <ProvenanceMark kind="simulated" />
      </div>
      <table className="w-full text-left text-[13px]">
        <tbody>
          {tags.map(([k, v, u]) => (
            <tr key={k} className="border-t border-[var(--rule)]">
              <td className="py-2 text-fg-dim">{k}</td>
              <td className="py-2 text-right font-mono tabular-nums text-fg">{v}</td>
              <td className="py-2 pl-3 font-mono text-[11px] text-fg-faint">{u}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[12px] text-fg-faint">Simulated connection. Real integration depends on the controller&apos;s capabilities, network access and permissions.</p>
    </div>
  );
}
