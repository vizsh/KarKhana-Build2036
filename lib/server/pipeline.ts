import "server-only";
import { plantStore, type Reading } from "./db";
import type { Alert, Baseline, Daily, FeatureStats, Machine, Plant, Tag, TagState } from "./domain";
import { audit } from "./security";
import { count, log, time } from "./log";
import { alertText, sendApproval, sendText, waConfig } from "./whatsapp";
import { decide, DEFAULT_DECISION } from "@/lib/engine/decision";
import type { TelemetrySummary } from "./contracts";

/*
  Server-side detection. Every analysed window from a real device passes through here:

    current window  → operating state (off / idle / cutting), kW and kVA, energy and time-in-state
                      for the day, and the plant's rolling 15-minute demand
    vibration window → per-machine, per-operating-state baseline (learned from the machine's first
                      windows), robust z-scores, bearing-fault strength, tag state machine with
                      debounce and hysteresis, prognosis fit on stored history
    temperature      → kept on the tag; STOP needs the bearing hotter than 60 °C

  An escalation to ATTENTION or STOP raises an alert, drafts a work order priced by the decision
  engine, and sends the owner a WhatsApp approval request when WhatsApp is configured.
*/

export const BASELINE_WINDOWS = Number(process.env.BASELINE_WINDOWS ?? 30);
const T = { inspect: 0.4, attention: 0.72, stop: 0.85 };
const HYST = 0.1;
const RANK: Record<TagState, number> = { learning: 0, offline: 0, ok: 1, inspect: 2, attention: 3, stop: 4 };
const FEATURES = ["envRatio", "kurtosis", "rms", "crest"] as const;

const median = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
export function robustStats(a: number[]): FeatureStats {
  const med = median(a);
  const mad = median(a.map((v) => Math.abs(v - med)));
  // floor the spread so a very quiet baseline does not turn noise into huge z-scores
  return { median: med, mad: Math.max(mad, Math.abs(med) * 0.03, 1e-6), n: a.length };
}
export const zScore = (x: number, s: FeatureStats) => (x - s.median) / (1.4826 * s.mad);
/** 0 below z = 3, rising to ~1 by z ≈ 15 */
export const squash = (z: number) => (z <= 3 ? 0 : 1 - Math.exp(-(z - 3) / 4));

export function bearingStrength(z: Partial<Record<(typeof FEATURES)[number], number>>) {
  return 0.55 * squash(z.envRatio ?? 0) + 0.25 * squash(z.kurtosis ?? 0) + 0.2 * squash(z.rms ?? 0);
}

/** Tag state machine: escalate when 3 of the last 5 windows agree; step down only when all 5 are clearly below. */
export function nextState(current: TagState, recent: number[], tempC?: number): TagState {
  const last = recent.slice(-5);
  const above = (t: number) => last.filter((s) => s > t).length;
  let target: TagState = "ok";
  if (above(T.stop) >= 3 && (tempC ?? 0) > 60) target = "stop";
  else if (above(T.attention) >= 3) target = "attention";
  else if (above(T.inspect) >= 3) target = "inspect";
  if (current === "learning" || current === "offline") return target;
  if (RANK[target] >= RANK[current]) return target;
  // de-escalate one level at a time, only when every recent window is below the lower threshold
  const floorFor: Record<string, number> = { stop: T.stop, attention: T.attention, inspect: T.inspect };
  const th = floorFor[current];
  if (th !== undefined && last.length >= 5 && last.every((s) => s < th - HYST)) {
    return current === "stop" ? "attention" : current === "attention" ? "inspect" : "ok";
  }
  return current;
}

export function readingFrom(summary: TelemetrySummary, deviceId?: string): Reading {
  return {
    machineId: summary.machineId, channel: summary.channel, ts: summary.receivedAt, fs: summary.fs, n: summary.samples, unit: summary.unit,
    source: summary.source, deviceId, features: summary.features, defect: summary.defect,
    quality: { verdict: summary.quality.verdict, clipped: summary.quality.clipped, flatline: summary.quality.flatline },
  };
}

const dayOf = (ts: number) => new Date(ts + 5.5 * 3600_000).toISOString().slice(0, 10); // IST date

function emptyTag(machineId: string, now: number): Tag {
  return { machineId, state: "learning", since: now, updatedAt: now, strength: 0, evidence: [], recent: [], baseline: { status: "learning", windows: 0, needed: BASELINE_WINDOWS } };
}

/** Exponential trend of the envelope ratio over stored history → days until it crosses the alarm level. */
export function prognosis(points: { ts: number; v: number }[], alarm: number) {
  const pts = points.filter((p) => p.v > 0);
  if (pts.length < 8) return null;
  const t0 = pts[0].ts;
  const xs = pts.map((p) => (p.ts - t0) / 86_400_000), ys = pts.map((p) => Math.log(p.v));
  const n = xs.length, mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
  if (sxx === 0 || syy === 0) return null;
  const b = sxy / sxx, a = my - b * mx, r2 = (sxy * sxy) / (sxx * syy);
  if (b <= 0 || r2 < 0.5) return null;
  const now = xs[xs.length - 1];
  const crossing = (Math.log(alarm) - a) / b;
  const days = crossing - now;
  if (days <= 0) return { daysToAlarm: 0, lo: 0, hi: 0, r2 };
  const spread = days * (1 - r2) * 2;
  return { daysToAlarm: +days.toFixed(1), lo: +Math.max(0, days - spread).toFixed(1), hi: +(days + spread).toFixed(1), r2: +r2.toFixed(2) };
}

export async function processReading(machine: Machine, plant: Plant, r: Reading) {
  const t0 = performance.now();
  const store = plantStore();
  const now = r.ts;

  if (r.unit === "A" || r.channel.startsWith("current")) {
    await processCurrent(machine, plant, r);
    await store.addReading(r);
  } else if (r.unit === "C" || r.channel.startsWith("temp")) {
    await store.addReading(r);
    const tag = (await store.get<Tag>("tag", machine.id)) ?? emptyTag(machine.id, now);
    tag.tempC = +r.features.peak.toFixed(1);
    tag.updatedAt = now;
    await store.put([{ kind: "tag", id: machine.id, body: tag }]);
  } else {
    await processVibration(machine, plant, r);
  }
  count("pipeline.windows");
  time("pipeline.ms", performance.now() - t0);
}

async function processCurrent(machine: Machine, plant: Plant, r: Reading) {
  const store = plantStore();
  const amps = r.features.rms;
  const rated = machine.ratedAmps ?? (machine.ratedKW * 1000) / (Math.sqrt(3) * plant.voltage * plant.powerFactor);
  const frac = amps / Math.max(rated, 0.1);
  const th = machine.thresholds ?? { idle: 0.08, cutting: 0.25 };
  r.state = frac < th.idle ? "off" : frac < th.cutting ? "idle" : "cutting";
  r.kva = (Math.sqrt(3) * plant.voltage * amps) / 1000;
  r.kw = r.kva * plant.powerFactor;

  // time and energy since the previous current window (capped so a gap is not counted as running)
  const prev = (await store.readings({ machineId: machine.id, channel: r.channel, limit: 1 }))[0];
  const dt = prev ? Math.min(60, Math.max(0, (r.ts - prev.ts) / 1000)) : 10;
  const id = `${machine.id}:${dayOf(r.ts)}`;
  const d = (await store.get<Daily>("daily", id)) ?? { id, machineId: machine.id, date: dayOf(r.ts), seconds: { off: 0, idle: 0, cutting: 0 }, kWh: 0, peakKVA: 0, windows: 0 };
  d.seconds[r.state as "off" | "idle" | "cutting"] += dt;
  d.kWh += (r.kw * dt) / 3600;
  d.peakKVA = Math.max(d.peakKVA, r.kva);
  d.windows += 1;

  // plant demand: latest kVA per machine, rolling 15-minute average of the total
  const dem = (await store.get<{ machines: Record<string, { kva: number; ts: number }>; history: { ts: number; total: number }[]; lastAlertAt?: number }>("kv", `demand:${plant.id}`)) ?? { machines: {}, history: [] };
  dem.machines[machine.id] = { kva: r.kva, ts: r.ts };
  const total = Object.values(dem.machines).filter((m) => r.ts - m.ts < 120_000).reduce((s, m) => s + m.kva, 0);
  dem.history = [...dem.history.filter((h) => r.ts - h.ts < 15 * 60_000), { ts: r.ts, total }];
  const avg15 = dem.history.reduce((s, h) => s + h.total, 0) / dem.history.length;
  const docs: { kind: "daily" | "kv" | "alert"; id: string; body: unknown }[] = [{ kind: "daily", id, body: d }];
  if (avg15 > plant.contractKVA * 0.9 && (!dem.lastAlertAt || r.ts - dem.lastAlertAt > 30 * 60_000)) {
    dem.lastAlertAt = r.ts;
    const a: Alert = { id: `al-demand-${r.ts}`, plantId: plant.id, machineId: "plant", kind: "demand", severity: avg15 > plant.contractKVA ? "critical" : "warning", title: "Demand nearing contract limit", text: `Rolling 15-minute demand is ${avg15.toFixed(1)} kVA against a contract of ${plant.contractKVA} kVA. Stagger restarts or delay a non-urgent machine.`, createdAt: r.ts };
    docs.push({ kind: "alert", id: a.id, body: a });
    if (waConfig().live) await sendText(waConfig().owner!, `⚡ Karkhana: ${a.text}`).catch(() => undefined);
  }
  docs.push({ kind: "kv", id: `demand:${plant.id}`, body: { ...dem, avg15: +avg15.toFixed(2), total: +total.toFixed(2) } });
  await store.put(docs);
}

async function processVibration(machine: Machine, plant: Plant, r: Reading) {
  const store = plantStore();
  const now = r.ts;
  // operating state from the latest current window within two minutes
  const cur = (await store.readings({ machineId: machine.id, channel: "current", since: now - 120_000, limit: 1 }))[0];
  r.state = cur?.state ?? "any";
  const stateKey = r.state === "cutting" || r.state === "idle" ? r.state : "any";
  await store.addReading(r);

  if (r.quality.verdict === "poor" || r.quality.flatline) {
    log("pipeline.skip", { machine: machine.id, reason: r.quality.flatline ? "flatline" : "bad quality" });
    return;
  }
  const f: Record<(typeof FEATURES)[number], number> = {
    envRatio: r.defect ? r.defect.bpfoEnv / Math.max(r.defect.floor, 1e-9) : 0,
    kurtosis: r.features.kurtosis,
    rms: r.features.rms,
    crest: r.features.crest,
  };

  const bid = `${machine.id}:${r.channel}:${stateKey}`;
  const bl = (await store.get<Baseline>("baseline", bid)) ?? { id: bid, machineId: machine.id, channel: r.channel, stateKey, status: "learning", windows: 0, needed: BASELINE_WINDOWS, samples: {}, startedAt: now };
  const tag = (await store.get<Tag>("tag", machine.id)) ?? emptyTag(machine.id, now);
  const docs: { kind: "baseline" | "tag" | "alert" | "event" | "workorder"; id: string; body: unknown }[] = [];

  // a baseline for another operating state that is already learned, to score against while this one learns
  let ref: Baseline | null = bl.status === "ready" ? bl : null;
  if (!ref) {
    for (const k of ["cutting", "any", "idle"]) {
      const o = k === stateKey ? null : await store.get<Baseline>("baseline", `${machine.id}:${r.channel}:${k}`);
      if (o?.status === "ready") { ref = o; break; }
    }
  }
  if (bl.status === "learning") {
    // never learn a damaged bearing as normal: learning pauses while the machine is flagged
    const flagged = RANK[tag.state] >= RANK.inspect;
    if (!flagged) {
      for (const k of FEATURES) (bl.samples[k] ??= []).push(f[k]);
      bl.windows += 1;
    }
    if (bl.windows >= bl.needed) {
      bl.status = "ready";
      bl.readyAt = now;
      bl.stats = Object.fromEntries(FEATURES.map((k) => [k, robustStats(bl.samples[k])]));
      bl.samples = {};
      ref = bl;
      docs.push({ kind: "event", id: `ev-bl-${bid}-${now}`, body: { id: `ev-bl-${bid}-${now}`, at: now, machineId: machine.id, kind: "detection", text: `${machine.name}: baseline learned from ${bl.windows} windows (${stateKey}). Alerts are now active.`, simulated: false } });
    }
    docs.push({ kind: "baseline", id: bid, body: bl });
    if (!ref) {
      tag.baseline = { status: "learning", windows: bl.windows, needed: bl.needed };
      tag.state = "learning";
      tag.updatedAt = now;
      await store.put([{ kind: "tag", id: machine.id, body: tag }, ...docs]);
      return;
    }
  }
  const base = ref!;

  const z = Object.fromEntries(FEATURES.map((k) => [k, zScore(f[k], base.stats![k])])) as Record<(typeof FEATURES)[number], number>;
  const strength = bearingStrength(z);
  tag.recent = [...tag.recent, +strength.toFixed(3)].slice(-10);
  tag.strength = +strength.toFixed(3);
  tag.evidence = [
    { label: "Envelope at BPFO over noise floor", value: +f.envRatio.toFixed(2), baseline: +base.stats!.envRatio.median.toFixed(2), z: +z.envRatio.toFixed(1) },
    { label: "Kurtosis (impulsiveness)", value: +f.kurtosis.toFixed(2), baseline: +base.stats!.kurtosis.median.toFixed(2), z: +z.kurtosis.toFixed(1) },
    { label: "Overall vibration RMS", value: +f.rms.toFixed(4), baseline: +base.stats!.rms.median.toFixed(4), z: +z.rms.toFixed(1) },
  ];
  tag.fault = strength >= T.inspect ? `Possible spindle-bearing degradation (outer race)${machine.bearing ? "" : " (bearing geometry not set: BPFO assumed)"}` : undefined;
  tag.baseline = { status: "ready", windows: base.windows, needed: base.needed };

  // prognosis on the last 14 days of envelope ratio
  const hist = await store.readings({ machineId: machine.id, channel: r.channel, since: now - 14 * 86_400_000, limit: 2000 });
  const alarm = base.stats!.envRatio.median + 1.4826 * base.stats!.envRatio.mad * 12;
  tag.prognosis = prognosis(hist.filter((h) => h.defect).map((h) => ({ ts: h.ts, v: h.defect!.bpfoEnv / Math.max(h.defect!.floor, 1e-9) })), alarm);

  const prevState = tag.state;
  const state = nextState(prevState, tag.recent, tag.tempC);
  if (state !== prevState) {
    tag.state = state;
    tag.since = now;
    const up = RANK[state] > RANK[prevState];
    docs.push({ kind: "event", id: `ev-tag-${machine.id}-${now}`, body: { id: `ev-tag-${machine.id}-${now}`, at: now, machineId: machine.id, kind: "detection", text: `${machine.name} tag ${prevState.toUpperCase()} → ${state.toUpperCase()} (strength ${strength.toFixed(2)}, envelope z ${z.envRatio.toFixed(1)}).`, simulated: false } });
    if (up && (state === "inspect" || state === "attention" || state === "stop")) {
      const sev = state === "stop" ? "critical" : state === "attention" ? "warning" : "info";
      const alert: Alert = { id: `al-${machine.id}-${now}`, plantId: plant.id, machineId: machine.id, kind: "tag", severity: sev, title: `${machine.name}: ${state.toUpperCase()}`, text: `${tag.fault ?? "Abnormal vibration"}. Envelope at BPFO is ${f.envRatio.toFixed(1)}× the floor (z ${z.envRatio.toFixed(1)}), kurtosis ${f.kurtosis.toFixed(2)}.${tag.prognosis ? (tag.prognosis.hi < 1 ? " Already at the alarm level." : ` Estimated ${tag.prognosis.lo}–${tag.prognosis.hi} days to the alarm level.`) : ""}`, createdAt: now, notified: [] };
      if (state !== "inspect") {
        const d = decide(DEFAULT_DECISION);
        const woId = `WO-${machine.id.toUpperCase()}-${new Date(now).toISOString().slice(2, 10).replace(/-/g, "")}`;
        const wo = { id: woId, machineId: machine.id, hypothesisId: "h-bearing", fault: tag.fault ?? "Possible spindle-bearing degradation", componentId: `${machine.id}-brg-front`, action: "Inspect the front spindle bearing in a planned window: listen with a stethoscope, check play and grease condition.", parts: [], costPlanned: d.planned.total, downtimeH: DEFAULT_DECISION.plannedDowntimeH, window: "Next Sunday shutdown", status: "draft", createdAt: now, purchaseRequested: false };
        docs.push({ kind: "workorder", id: woId, body: wo });
        if (waConfig().live) {
          try {
            await sendApproval({ id: woId, machineId: machine.id, fault: wo.fault, window: wo.window, costPlanned: wo.costPlanned, breakdown: d.breakdown.total });
            alert.notified!.push({ channel: "whatsapp", ok: true });
          } catch (e) {
            alert.notified!.push({ channel: "whatsapp", ok: false, detail: (e as Error).message });
          }
        } else alert.notified!.push({ channel: "whatsapp", ok: false, detail: "WhatsApp not configured" });
      }
      docs.push({ kind: "alert", id: alert.id, body: alert });
      count(`alerts.${state}`);
    }
    await audit({ actor: "engine", role: "system", action: "tag.change", entity: "machine", entityId: machine.id, data: { from: prevState, to: state, strength: tag.strength, z } });
    log("tag.change", { machine: machine.id, from: prevState, to: state, strength: tag.strength });
  }
  tag.updatedAt = now;
  docs.push({ kind: "tag", id: machine.id, body: tag });
  await store.put(docs);
}

/** Devices silent for longer than three intervals (at least two minutes) raise one offline alert. */
export async function checkOffline(now = Date.now()) {
  const store = plantStore();
  const devices = await store.list<import("./domain").Device>("device");
  const alerts = await store.list<Alert>("alert");
  const out: string[] = [];
  for (const d of devices) {
    if (d.revokedAt || !d.lastSeenAt) continue;
    const limit = Math.max(120_000, (d.intervalS ?? 10) * 3000);
    if (now - d.lastSeenAt < limit) continue;
    const recent = alerts.find((a) => a.kind === "offline" && a.machineId === d.machineId && now - a.createdAt < 6 * 3600_000);
    if (recent) continue;
    const a: Alert = { id: `al-off-${d.id}-${now}`, plantId: d.plantId, machineId: d.machineId, kind: "offline", severity: "warning", title: `Sensor offline: ${d.name}`, text: `No data from ${d.name} on ${d.machineId.toUpperCase()} for ${Math.round((now - d.lastSeenAt) / 60000)} minutes. Check power and Wi-Fi.`, createdAt: now };
    await store.put([{ kind: "alert", id: a.id, body: a }]);
    out.push(a.id);
  }
  return out;
}

export { alertText };
