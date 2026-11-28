/*
  Data ingestion: parse, map, validate and normalise time-series files.
  Pure functions, used from a Web Worker (and directly as a fallback).
*/
import Papa from "papaparse";

export type Field = "timestamp" | "vibration_x" | "vibration_y" | "vibration_z" | "current" | "temperature" | "rpm" | "ignore";
export type Unit = "s" | "ms" | "iso" | "g" | "m/s2" | "mm/s" | "A" | "C" | "rpm" | "";

export type Mapping = { column: string; field: Field; unit: Unit };

export type Parsed = { columns: string[]; rows: (string | number | null)[][]; format: "csv" | "json"; error?: string };

export function parseText(text: string, name: string): Parsed {
  const isJson = name.toLowerCase().endsWith(".json") || text.trimStart().startsWith("[") || text.trimStart().startsWith("{");
  if (isJson) {
    try {
      const d = JSON.parse(text);
      const arr: Record<string, unknown>[] = Array.isArray(d) ? d : Array.isArray(d.data) ? d.data : Array.isArray(d.samples) ? d.samples.map((v: number) => ({ value: v })) : [];
      if (!arr.length) return { columns: [], rows: [], format: "json", error: "JSON must be an array of records, or an object with a data or samples array." };
      const columns = Object.keys(arr[0]);
      return { columns, rows: arr.map((r) => columns.map((c) => (r[c] === undefined || r[c] === "" ? null : (r[c] as string | number)))), format: "json" };
    } catch (e) {
      return { columns: [], rows: [], format: "json", error: `JSON could not be parsed: ${(e as Error).message}` };
    }
  }
  const res = Papa.parse<string[]>(text.trim(), { skipEmptyLines: true });
  if (!res.data.length) return { columns: [], rows: [], format: "csv", error: "The file is empty." };
  const [head, ...body] = res.data;
  return { columns: head.map((h) => h.trim()), rows: body.map((r) => r.map((c) => (c === "" ? null : c))), format: "csv", error: res.errors[0]?.message };
}

/** Guess a mapping from column names. */
export function guessMapping(columns: string[]): Mapping[] {
  return columns.map((c) => {
    const n = c.toLowerCase();
    if (/temp|_c$|deg/.test(n)) return { column: c, field: "temperature", unit: "C" };
    if (/^(t|ts|t_s|time|time_s|time_ms|timestamp|timestamp_ms|datetime|date)$/.test(n) || n.startsWith("timestamp")) return { column: c, field: "timestamp", unit: n.includes("ms") ? "ms" : /time_s|^t$|sec/.test(n) ? "s" : "iso" };
    if (/vib.*x|acc.*x|_x(_|$)|x_g/.test(n)) return { column: c, field: "vibration_x", unit: n.includes("ms2") || n.includes("m/s") ? "m/s2" : "g" };
    if (/vib.*y|acc.*y|_y(_|$)|y_g/.test(n)) return { column: c, field: "vibration_y", unit: "g" };
    if (/vib.*z|acc.*z|_z(_|$)|z_g/.test(n)) return { column: c, field: "vibration_z", unit: "g" };
    if (/amp|current|curr|_a$|irms/.test(n)) return { column: c, field: "current", unit: "A" };
    if (/temp|_c$|deg/.test(n)) return { column: c, field: "temperature", unit: "C" };
    if (/rpm|speed/.test(n)) return { column: c, field: "rpm", unit: "rpm" };
    if (/^value$|vib|acc/.test(n)) return { column: c, field: "vibration_x", unit: "g" };
    return { column: c, field: "ignore", unit: "" };
  });
}

export type Report = {
  ok: boolean;
  rows: number;
  fs: number | null;
  fsSource: string;
  jitterPct: number | null;
  duplicates: number;
  nonMonotonic: number;
  missing: Record<string, number>;
  clipped: Record<string, number>;
  unitWarnings: string[];
  errors: string[];
  notes: string[];
  verdict: "good" | "usable" | "poor";
  channels: { field: Field; name: string; unit: string; data: Float64Array }[];
  rpm: number | null;
};

const G = 9.80665;

function toSeconds(v: string | number | null, unit: Unit): number | null {
  if (v === null || v === undefined) return null;
  if (unit === "iso") {
    const t = Date.parse(String(v));
    return Number.isFinite(t) ? t / 1000 : null;
  }
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return unit === "ms" ? n / 1000 : n;
}

/** Validate and normalise. If there is no timestamp column, `assumedFs` must be given. */
export function validate(p: Parsed, map: Mapping[], assumedFs?: number): Report {
  const errors: string[] = [];
  const notes: string[] = [];
  const unitWarnings: string[] = [];
  const idx = (f: Field) => map.findIndex((m) => m.field === f);
  const tIdx = idx("timestamp");
  const rows = p.rows;
  let duplicates = 0;
  let nonMonotonic = 0;
  let fs: number | null = null;
  let fsSource = "";
  let jitter: number | null = null;
  const keep: number[] = [];

  if (tIdx >= 0) {
    const unit = map[tIdx].unit;
    const ts = rows.map((r) => toSeconds(r[tIdx], unit));
    const badT = ts.filter((t) => t === null).length;
    if (badT) errors.push(`${badT} timestamps could not be parsed as ${unit === "iso" ? "ISO dates" : unit === "ms" ? "milliseconds" : "seconds"}.`);
    let prev = -Infinity;
    const dts: number[] = [];
    ts.forEach((t, i) => {
      if (t === null) return;
      if (t === prev) {
        duplicates++;
        return;
      }
      if (t < prev) {
        nonMonotonic++;
        return;
      }
      if (prev !== -Infinity) dts.push(t - prev);
      prev = t;
      keep.push(i);
    });
    if (dts.length > 2) {
      const s = [...dts].sort((a, b) => a - b);
      const med = s[Math.floor(s.length / 2)];
      fs = med > 0 ? 1 / med : null;
      fsSource = "estimated from the median timestamp step";
      const dev = dts.map((d) => Math.abs(d - med) / med);
      dev.sort((a, b) => a - b);
      jitter = dev[Math.floor(dev.length * 0.95)] * 100;
      if (jitter > 5) notes.push(`Sampling is irregular: 95th-percentile step deviation ${jitter.toFixed(1)}%. Spectra assume uniform sampling.`);
      const gaps = dts.filter((d) => d > med * 3).length;
      if (gaps) notes.push(`${gaps} gaps longer than three sample periods.`);
    }
    if (duplicates) notes.push(`${duplicates} duplicate timestamps dropped (first occurrence kept).`);
    if (nonMonotonic) notes.push(`${nonMonotonic} rows out of time order dropped.`);
  } else {
    rows.forEach((_, i) => keep.push(i));
    if (assumedFs && assumedFs > 0) {
      fs = assumedFs;
      fsSource = "entered by you (no timestamp column)";
    } else errors.push("No timestamp column is mapped. Map one, or enter the sampling rate.");
  }

  const missing: Record<string, number> = {};
  const clipped: Record<string, number> = {};
  const channels: Report["channels"] = [];
  let rpm: number | null = null;
  for (const m of map) {
    if (m.field === "ignore" || m.field === "timestamp") continue;
    const ci = map.indexOf(m);
    const raw = keep.map((i) => {
      const v = rows[i][ci];
      const n = v === null ? NaN : Number(v);
      return Number.isFinite(n) ? n : NaN;
    });
    const miss = raw.filter((v) => Number.isNaN(v)).length;
    missing[m.column] = miss;
    // forward-fill single missing values so FFTs stay defined; report them regardless
    let last = 0;
    const filled = raw.map((v) => (Number.isNaN(v) ? last : (last = v)));
    let data = Float64Array.from(filled);
    if (m.field.startsWith("vibration") && m.unit === "m/s2") data = data.map((v) => v / G);
    if (m.field.startsWith("vibration") && m.unit === "mm/s") unitWarnings.push(`${m.column} is velocity (mm/s). Envelope analysis expects acceleration; features will be computed but bearing-fault frequencies are less visible.`);
    if (m.field === "temperature" && data.some((v) => v > 200)) unitWarnings.push(`${m.column}: values above 200 look like Kelvin or Fahrenheit, not °C.`);
    if (m.field.startsWith("vibration") && Math.max(...data.slice(0, 5000).map(Math.abs)) > 200) unitWarnings.push(`${m.column}: values above 200 g are unusual; check the unit.`);
    // clipping only makes sense for oscillating signals
    let atMax = 0;
    if (m.field.startsWith("vibration") || m.field === "current") {
      let mx = -Infinity;
      for (const v of data) mx = Math.max(mx, Math.abs(v));
      for (const v of data) if (Math.abs(v) >= mx * 0.999 && mx > 0) atMax++;
    }
    clipped[m.column] = atMax > 5 ? atMax : 0;
    if (clipped[m.column]) notes.push(`${m.column}: ${atMax} samples sit at the same maximum value; possible clipping.`);
    if (m.field === "rpm") {
      const s = [...data].sort((a, b) => a - b);
      rpm = s[Math.floor(s.length / 2)];
      continue;
    }
    if (m.field === "temperature") continue;
    channels.push({ field: m.field, name: m.column, unit: m.field === "current" ? "A" : "g", data });
  }
  const totalMissing = Object.values(missing).reduce((a, b) => a + b, 0);
  if (totalMissing) notes.push(`${totalMissing} missing values forward-filled for analysis.`);
  if (!channels.length) errors.push("Map at least one vibration or current column.");
  if (keep.length < 1024) errors.push(`Only ${keep.length} usable rows; at least 1024 are needed for a spectrum.`);
  const verdict = errors.length ? "poor" : notes.length || unitWarnings.length ? "usable" : "good";
  return { ok: errors.length === 0, rows: keep.length, fs, fsSource, jitterPct: jitter, duplicates, nonMonotonic, missing, clipped, unitWarnings, errors, notes, verdict, channels, rpm };
}
