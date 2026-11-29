"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { UploadSimple, FileCsv, Warning, CheckCircle, ArrowRight } from "@phosphor-icons/react";
import { guessMapping, parseText, validate, type Field, type Mapping, type Parsed, type Report, type Unit } from "@/lib/ingest";
import { useImported } from "@/lib/imported";
import { useKarkhana } from "@/lib/store";
import { PanelHead } from "@/components/ui/controls";
import { Waveform } from "@/components/charts/Waveform";
import { ProvenanceMark } from "@/components/world/Marks";

const FIELDS: { v: Field; l: string }[] = [
  { v: "timestamp", l: "Timestamp" },
  { v: "vibration_x", l: "Vibration X" },
  { v: "vibration_y", l: "Vibration Y" },
  { v: "vibration_z", l: "Vibration Z" },
  { v: "current", l: "Current" },
  { v: "temperature", l: "Temperature" },
  { v: "rpm", l: "Speed (rpm)" },
  { v: "ignore", l: "Ignore" },
];
const UNITS: Record<Field, Unit[]> = {
  timestamp: ["s", "ms", "iso"],
  vibration_x: ["g", "m/s2", "mm/s"],
  vibration_y: ["g", "m/s2", "mm/s"],
  vibration_z: ["g", "m/s2", "mm/s"],
  current: ["A"],
  temperature: ["C"],
  rpm: ["rpm"],
  ignore: [""],
};

/** Run a job in the ingest worker; fall back to the main thread if workers are unavailable. */
function useIngest() {
  const w = useRef<Worker | null>(null);
  useEffect(() => {
    try {
      w.current = new Worker(new URL("../../lib/ingest.worker.ts", import.meta.url), { type: "module" });
    } catch {
      w.current = null;
    }
    return () => w.current?.terminate();
  }, []);
  return {
    parse: (text: string, name: string) =>
      new Promise<{ parsed: Parsed; total: number }>((resolve) => {
        if (!w.current) {
          const p = parseText(text, name);
          return resolve({ parsed: { ...p, rows: p.rows.slice(0, 12) }, total: p.rows.length });
        }
        w.current.onmessage = (e) => resolve(e.data);
        w.current.postMessage({ kind: "parse", text, name });
      }),
    validate: (text: string, name: string, map: Mapping[], fs?: number) =>
      new Promise<Report>((resolve) => {
        if (!w.current) return resolve(validate(parseText(text, name), map, fs));
        w.current.onmessage = (e) => resolve(e.data.report);
        w.current.postMessage({ kind: "validate", text, name, map, fs });
      }),
    usingWorker: () => !!w.current,
  };
}

const SAMPLE_FILES = [
  { file: "cwru-outer-race-fault-1s.csv", title: "Real bearing fault", desc: "CWRU drive-end accelerometer, outer-race defect, 12 kHz. Expect a clear BPFO line in the envelope.", tag: "real data" },
  { file: "cwru-healthy-bearing-1s.csv", title: "Real healthy bearing", desc: "Same rig and speed, healthy bearing. Compare its envelope with the fault.", tag: "real data" },
  { file: "cnc04-triaxial-current-temp.csv", title: "CNC-04 multi-channel log", desc: "Vibration X and Y, motor current, bearing temperature and rpm at 12.8 kHz, with blanks and a duplicate.", tag: "simulated" },
  { file: "messy-logger-export.csv", title: "Messy logger export", desc: "m/s² units, millisecond timestamps, a 60-sample gap, a duplicate row, blanks and clipping.", tag: "tests the checks" },
  { file: "vmc-spindle-window.json", title: "JSON window", desc: "A JSON export with acceleration, spindle current, temperature and rpm per sample.", tag: "JSON format" },
];

export function DataWorkspace() {
  const router = useRouter();
  const ingest = useIngest();
  const setImported = useImported((s) => s.set);
  const log = useKarkhana((s) => s.log);
  const [file, setFile] = useState<{ name: string; text: string; size: number } | null>(null);
  const [preview, setPreview] = useState<{ parsed: Parsed; total: number } | null>(null);
  const [map, setMap] = useState<Mapping[]>([]);
  const [fsIn, setFsIn] = useState<number | "">("");
  const [report, setReport] = useState<Report | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);

  const load = async (name: string, text: string, size: number) => {
    setErr(null);
    setReport(null);
    if (size > 25 * 1024 * 1024) return setErr("Files over 25 MB are not supported in the browser demo. Split the file or downsample it.");
    setFile({ name, text, size });
    setBusy(true);
    const p = await ingest.parse(text, name);
    setBusy(false);
    if (p.parsed.error && !p.parsed.columns.length) return setErr(p.parsed.error);
    setPreview(p);
    setMap(guessMapping(p.parsed.columns));
  };

  const run = async () => {
    if (!file) return;
    setBusy(true);
    const r = await ingest.validate(file.text, file.name, map, fsIn === "" ? undefined : fsIn);
    setBusy(false);
    setReport(r);
  };

  const confirm = () => {
    if (!report?.ok || !file || !report.fs) return;
    setImported({
      name: file.name,
      fs: report.fs,
      rpm: report.rpm ?? undefined,
      channels: report.channels.map((c) => ({ name: c.name, unit: c.unit, data: c.data })),
      importedAt: Date.now(),
      rows: report.rows,
      quality: [...report.notes, ...report.unitWarnings],
    });
    log({ machineId: "cnc-04", kind: "note", text: `Imported ${file.name}: ${report.rows.toLocaleString("en-IN")} rows at ${report.fs.toFixed(0)} Hz, quality ${report.verdict}.`, simulated: false });
    router.push("/signals");
  };

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 py-6 md:px-8">
      <header className="max-w-[78ch]">
        <h1 className="font-headline text-[34px] font-semibold leading-[1.02] tracking-[-0.03em] text-fg md:text-[42px]">Import machine data</h1>
        <p className="mt-2 text-[14.5px] leading-relaxed text-fg-dim">
          Bring vibration, current, temperature or speed logs from a data logger, PLC export or spreadsheet. Nothing is accepted silently: timestamps, sampling rate, gaps, duplicates, units and clipping are checked before analysis. Files stay in this browser.
        </p>
      </header>

      <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-8">
          {/* step 1 */}
          <section className="flex flex-col gap-3">
            <PanelHead>1. Choose a file</PanelHead>
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={async (e) => {
                e.preventDefault();
                setDrag(false);
                const f = e.dataTransfer.files[0];
                if (f) await load(f.name, await f.text(), f.size);
              }}
              className={clsx("flex cursor-pointer flex-col items-start gap-2 border border-dashed px-6 py-6 transition-colors", drag ? "border-signal bg-graphite-3" : "border-[var(--rule)] hover:bg-graphite-2")}
            >
              <UploadSimple size={26} className="text-signal" aria-hidden />
              <span className="text-[15px] text-fg">Drop a CSV or JSON file here, or select one</span>
              <span className="text-[12.5px] text-fg-faint">One column per signal, one row per sample, with a timestamp column (seconds, milliseconds or ISO dates).</span>
              <input
                type="file"
                accept=".csv,.json,text/csv,application/json"
                className="sr-only"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) await load(f.name, await f.text(), f.size);
                }}
              />
            </label>
            <div>
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-fg-faint">Or try a sample file from the repository</span>
                <a href="https://github.com/vizsh/KarKhana-Build2036/tree/main/public/samples" target="_blank" rel="noreferrer" className="text-[12px] text-signal hover:underline">browse public/samples</a>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {SAMPLE_FILES.map((s) => (
                  <button
                    key={s.file}
                    type="button"
                    onClick={async () => {
                      const r = await fetch(`/samples/data/${s.file}`);
                      const t = await r.text();
                      await load(s.file, t, t.length);
                    }}
                    className={clsx("flex flex-col items-start gap-1 border px-3 py-2.5 text-left transition-colors hover:bg-graphite-2", file?.name === s.file ? "border-signal" : "border-[var(--rule)]")}
                  >
                    <span className="flex items-center gap-1.5 text-[13.5px] font-semibold text-fg"><FileCsv size={14} className="text-signal" />{s.title}</span>
                    <span className="text-[12px] leading-snug text-fg-dim">{s.desc}</span>
                    <span className="font-mono text-[10.5px] text-fg-faint">{s.file} · {s.tag}</span>
                  </button>
                ))}
              </div>
            </div>
            {err && <p className="text-[13px] text-stop">{err}</p>}
            {file && (
              <p className="font-mono text-[11px] text-fg-faint">
                {file.name}, {(file.size / 1024).toFixed(0)} kB{preview ? `, ${preview.total.toLocaleString("en-IN")} rows, ${preview.parsed.format.toUpperCase()}` : ""}
              </p>
            )}
          </section>

          {/* step 2 */}
          {preview && (
            <section className="flex flex-col gap-3">
              <PanelHead>2. Preview</PanelHead>
              <div className="overflow-x-auto border-y border-[var(--rule)]">
                <table className="w-full text-left font-mono text-[11.5px]">
                  <thead className="text-fg-dim">
                    <tr>
                      {preview.parsed.columns.map((c) => (
                        <th key={c} className="whitespace-nowrap px-2 py-1.5 font-normal">
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="text-fg">
                    {preview.parsed.rows.slice(0, 8).map((r, i) => (
                      <tr key={i} className="border-t border-[var(--rule)]">
                        {r.map((v, j) => (
                          <td key={j} className={clsx("whitespace-nowrap px-2 py-1", v === null && "text-stop")}>
                            {v === null ? "empty" : String(v)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* step 3 */}
          {preview && (
            <section className="flex flex-col gap-3">
              <PanelHead>3. Map columns and units</PanelHead>
              <div className="flex flex-col divide-y divide-[var(--rule)] border-y border-[var(--rule)]">
                {map.map((m, i) => (
                  <div key={m.column} className="grid grid-cols-[minmax(0,1fr)_170px_110px] items-center gap-3 py-2">
                    <span className="truncate font-mono text-[12.5px] text-fg">{m.column}</span>
                    <select
                      aria-label={`Field for ${m.column}`}
                      value={m.field}
                      onChange={(e) => {
                        const f = e.target.value as Field;
                        setMap((xs) => xs.map((x, k) => (k === i ? { ...x, field: f, unit: UNITS[f][0] } : x)));
                        setReport(null);
                      }}
                      className="h-8 rounded-[2px] border border-[var(--rule)] bg-graphite-2 px-2 text-[13px] text-fg"
                    >
                      {FIELDS.map((f) => (
                        <option key={f.v} value={f.v}>
                          {f.l}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label={`Unit for ${m.column}`}
                      value={m.unit}
                      disabled={m.field === "ignore"}
                      onChange={(e) => {
                        setMap((xs) => xs.map((x, k) => (k === i ? { ...x, unit: e.target.value as Unit } : x)));
                        setReport(null);
                      }}
                      className="h-8 rounded-[2px] border border-[var(--rule)] bg-graphite-2 px-2 text-[13px] text-fg disabled:opacity-40"
                    >
                      {UNITS[m.field].map((u) => (
                        <option key={u} value={u}>
                          {u || "none"}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
              {!map.some((m) => m.field === "timestamp") && (
                <label className="flex items-center gap-3 text-[13px] text-fg-dim">
                  Sampling rate (no timestamp column)
                  <input type="number" min={1} value={fsIn} onChange={(e) => setFsIn(e.target.value === "" ? "" : Number(e.target.value))} className="h-8 w-28 rounded-[2px] border border-[var(--rule)] bg-graphite-2 px-2 font-mono text-[13px] text-fg" /> Hz
                </label>
              )}
              <div>
                <button type="button" onClick={run} disabled={busy} className="mat-aluminium engraved h-10 rounded-[2px] px-5 font-display text-[14px] font-semibold uppercase tracking-[0.08em] disabled:opacity-50">
                  {busy ? "Checking" : "Validate"}
                </button>
              </div>
            </section>
          )}

          {/* step 4 */}
          {report && report.channels[0] && report.fs && (
            <section className="flex flex-col gap-3">
              <PanelHead aside={<ProvenanceMark kind="observed" />}>4. Signal preview</PanelHead>
              <Waveform data={report.channels[0].data} fs={report.fs} unit={report.channels[0].unit} height={170} initialSpan={Math.min(0.2, report.rows / report.fs)} label={`${report.channels[0].name}, normalised`} />
            </section>
          )}
        </div>

        <aside className="flex flex-col gap-6 lg:sticky lg:top-6 lg:self-start">
          <section className="instrument rounded-[2px] p-4">
            <PanelHead aside={report && <span className={clsx("font-mono text-[11px] uppercase", report.verdict === "good" ? "text-ok" : report.verdict === "usable" ? "text-inspect" : "text-stop")}>{report.verdict}</span>}>Validation</PanelHead>
            {!report ? (
              <p className="mt-2 text-[13px] text-fg-dim">Run validation after mapping the columns.</p>
            ) : (
              <>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 font-mono text-[12.5px] text-fg">
                  <Kv k="Usable rows" v={report.rows.toLocaleString("en-IN")} />
                  <Kv k="Sampling rate" v={report.fs ? `${report.fs.toFixed(1)} Hz` : "unknown"} />
                  <Kv k="Duplicates" v={String(report.duplicates)} />
                  <Kv k="Out of order" v={String(report.nonMonotonic)} />
                  <Kv k="Timing jitter" v={report.jitterPct != null ? `${report.jitterPct.toFixed(2)}%` : "n/a"} />
                  <Kv k="Missing" v={String(Object.values(report.missing).reduce((a, b) => a + b, 0))} />
                </dl>
                {report.fsSource && <p className="mt-2 text-[11.5px] text-fg-faint">Sampling rate {report.fsSource}.</p>}
                <ul className="mt-3 flex flex-col gap-1.5 text-[12.5px] leading-snug">
                  {report.errors.map((e) => (
                    <li key={e} className="flex gap-2 text-stop">
                      <Warning size={15} className="mt-0.5 shrink-0" /> {e}
                    </li>
                  ))}
                  {[...report.unitWarnings, ...report.notes].map((e) => (
                    <li key={e} className="flex gap-2 text-inspect">
                      <Warning size={15} className="mt-0.5 shrink-0" /> {e}
                    </li>
                  ))}
                  {report.ok && !report.notes.length && !report.unitWarnings.length && (
                    <li className="flex gap-2 text-ok">
                      <CheckCircle size={15} className="mt-0.5 shrink-0" /> All checks passed.
                    </li>
                  )}
                </ul>
                <button type="button" onClick={confirm} disabled={!report.ok} className="mt-4 flex h-10 w-full items-center justify-center gap-2 rounded-[2px] bg-paper font-display text-[14px] font-semibold uppercase tracking-[0.06em] text-ink disabled:opacity-40">
                  Import and analyse <ArrowRight size={15} weight="bold" />
                </button>
              </>
            )}
          </section>
          <p className="text-[12px] leading-relaxed text-fg-faint">
            Parsing and validation run in a Web Worker{ingest.usingWorker() ? "" : " (unavailable here, so on the main thread)"}. Imported data is kept for this session only and is labelled observed in the workbench.
          </p>
        </aside>
      </div>
    </div>
  );
}

function Kv({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex flex-col">
      <dt className="font-sans text-[11.5px] text-fg-faint">{k}</dt>
      <dd className="tabular-nums">{v}</dd>
    </div>
  );
}
