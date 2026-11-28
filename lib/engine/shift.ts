import { mulberry32 } from "./sim";
import { CONSUMERS } from "@/lib/energy";

/*
  Two-shift simulation of Demo Plant 01 (06:00 to 22:00) at 5-second resolution.

  The simulation knows the true state of every machine (cutting, loading, setup, micro-stop,
  breakdown, waiting for material, planned break). OEE is then computed the way it would be
  in the field: from the spindle-drive current alone, by thresholds and segment rules, with
  no access to the true states. Because the truth is known, the classifier's agreement is
  reported alongside the result. Everything here is synthetic and labelled as such.
*/

export const STEP_S = 5;
export const START_H = 6;
export const END_H = 22;
export const STEPS = ((END_H - START_H) * 3600) / STEP_S;

export type TrueState = "off" | "planned" | "setup" | "cutting" | "loading" | "microstop" | "breakdown" | "wait" | "warmup";
export type SeenState = "off" | "idle" | "cutting";

export type MachineCfg = { id: string; name: string; ratedKW: number; idealMin: number; slow: number; reject: number; microRate: number; setupMin: [number, number]; events: { at: number; min: number; kind: "breakdown" | "wait" }[] };

/** Breaks: [start hour, minutes]. Machines stay powered and idle. */
export const BREAKS: [number, number][] = [
  [10, 10],
  [12.5, 30],
  [14, 15],
  [18, 10],
  [20.5, 30],
];

export function machineConfigs(scenario: "normal" | "degraded"): MachineCfg[] {
  const kw = (id: string) => CONSUMERS.find((c) => c.id === id)?.ratedKW ?? 11;
  return [
    { id: "cnc-01", name: "CNC-01", ratedKW: kw("cnc-01"), idealMin: 4.2, slow: 1.08, reject: 0.015, microRate: 0.6, setupMin: [35, 20], events: [] },
    { id: "cnc-02", name: "CNC-02", ratedKW: kw("cnc-02"), idealMin: 2.7, slow: 1.12, reject: 0.02, microRate: 0.9, setupMin: [30, 20], events: [] },
    { id: "cnc-03", name: "CNC-03", ratedKW: kw("cnc-03"), idealMin: 5.0, slow: 1.05, reject: 0.01, microRate: 0.5, setupMin: [40, 25], events: [] },
    {
      id: "cnc-04",
      name: "CNC-04",
      ratedKW: kw("cnc-04"),
      idealMin: 3.5,
      // a degrading bearing: the operator slows the feed and stops to listen
      slow: scenario === "degraded" ? 1.22 : 1.06,
      reject: scenario === "degraded" ? 0.035 : 0.012,
      microRate: scenario === "degraded" ? 1.8 : 0.6,
      setupMin: [30, 20],
      events: scenario === "degraded" ? [{ at: 11.2, min: 48, kind: "breakdown" }, { at: 16.6, min: 22, kind: "breakdown" }] : [],
    },
    { id: "lathe-05", name: "LATHE-05", ratedKW: kw("lathe-05"), idealMin: 3.1, slow: 1.1, reject: 0.02, microRate: 0.7, setupMin: [25, 15], events: [{ at: 7.5, min: 180, kind: "wait" }] },
  ];
}

export type MachineRun = {
  id: string;
  name: string;
  ratedKW: number;
  idealMin: number;
  amps: Float32Array; // fraction of rated load, per step
  truth: Uint8Array; // index into TRUE_STATES
  seen: Uint8Array; // index into SEEN_STATES
  parts: number;
  rejects: number;
  oee: { availability: number; performance: number; quality: number; oee: number };
  losses: { label: string; min: number }[];
  plannedMin: number;
  runMin: number;
  kWh: number;
  agreement: number;
};

export const TRUE_STATES: TrueState[] = ["off", "planned", "setup", "cutting", "loading", "microstop", "breakdown", "wait", "warmup"];
export const SEEN_STATES: SeenState[] = ["off", "idle", "cutting"];

const hourOf = (k: number) => START_H + (k * STEP_S) / 3600;
const inBreak = (h: number) => BREAKS.some(([b, m]) => h >= b && h < b + m / 60);
const breakEnded = (h: number) => BREAKS.find(([b, m]) => Math.abs(h - (b + m / 60)) < STEP_S / 3600 / 2);

/** Simulate one machine's true states and current. `stagger` delays its restarts after breaks (minutes). */
function simulateMachine(cfg: MachineCfg, seed: number, stagger: number) {
  const rnd = mulberry32(seed);
  const truth = new Uint8Array(STEPS);
  const amps = new Float32Array(STEPS);
  const idx = (s: TrueState) => TRUE_STATES.indexOf(s);
  let k = 0;
  let parts = 0;
  let pendingWarm = 0; // steps of warm-up after a restart
  let held = 0; // steps to hold a non-production state (setup, event, micro-stop, stagger)
  let heldState: TrueState = "setup";
  let cycleLeft = 0;
  let loadLeft = 0;
  let secondShiftSetupDone = false;

  // first-shift setup, after the stagger
  held = Math.round(((stagger + cfg.setupMin[0]) * 60) / STEP_S);
  heldState = "setup";
  const staggerSteps = Math.round((stagger * 60) / STEP_S);

  while (k < STEPS) {
    const h = hourOf(k);
    let st: TrueState;
    if (inBreak(h)) {
      st = "planned";
      cycleLeft = 0;
    } else {
      if (breakEnded(h)) {
        // restart after a break: optional stagger, then a short warm-up at high spindle load
        held = Math.round((stagger * 60) / STEP_S);
        heldState = "planned";
        pendingWarm = Math.round((6 * 60) / STEP_S);
        if (Math.abs(h - 14.25) < 0.01 && !secondShiftSetupDone) {
          held += Math.round((cfg.setupMin[1] * 60) / STEP_S);
          heldState = "setup";
          secondShiftSetupDone = true;
        }
      }
      const ev = cfg.events.find((e) => h >= e.at && h < e.at + e.min / 60);
      if (ev) {
        st = ev.kind;
        cycleLeft = 0;
      } else if (held > 0) {
        st = k < staggerSteps && heldState === "setup" ? "off" : heldState;
        held--;
      } else if (pendingWarm > 0) {
        st = "warmup";
        pendingWarm--;
      } else if (cycleLeft > 0) {
        st = "cutting";
        cycleLeft--;
        if (cycleLeft === 0) {
          parts++;
          loadLeft = Math.round((18 + rnd() * 22) / STEP_S);
        }
      } else if (loadLeft > 0) {
        st = "loading";
        loadLeft--;
      } else if (rnd() < (cfg.microRate * cfg.idealMin * cfg.slow) / 60) {
        // a micro-stop: chip clearing, gauge check, tool touch-off
        held = Math.round(((1 + rnd() * 4) * 60) / STEP_S);
        heldState = "microstop";
        st = "microstop";
      } else {
        cycleLeft = Math.max(4, Math.round((cfg.idealMin * cfg.slow * (0.95 + rnd() * 0.1) * 60) / STEP_S));
        st = "cutting";
      }
    }
    truth[k] = idx(st);
    // spindle-drive current as a fraction of rated load
    const n = (rnd() - 0.5) * 0.04;
    let a: number;
    switch (st) {
      case "off":
      case "breakdown":
        a = 0.004 + Math.abs(n) * 0.1;
        break;
      case "cutting": {
        // roughing then finishing within each cycle
        const phase = cycleLeft / Math.max(1, (cfg.idealMin * cfg.slow * 60) / STEP_S);
        // finishing passes are light: some read close to the idle threshold, as on a real clamp
        a = phase > 0.35 ? 0.6 + n * 2 : 0.34 + n * 2.6 + (rnd() < 0.08 ? -0.08 : 0);
        break;
      }
      case "warmup":
        a = 0.72 + n;
        break;
      default:
        // spindle stopped: drives, coolant, hydraulics and control on; the chip conveyor kicks in now and then
        a = 0.14 + n + (rnd() < 0.04 ? 0.17 : 0);
    }
    amps[k] = Math.max(0, a);
    k++;
  }
  return { truth, amps, parts };
}

/** Classify from current alone, then compute OEE and the six big losses. */
function classify(cfg: MachineCfg, amps: Float32Array, truth: Uint8Array, parts: number, rnd: () => number): Omit<MachineRun, "id" | "name" | "ratedKW" | "idealMin" | "amps" | "truth"> {
  const seen = new Uint8Array(STEPS);
  for (let k = 0; k < STEPS; k++) seen[k] = amps[k] < 0.03 ? 0 : amps[k] < 0.3 ? 1 : 2;
  // debounce, as a field classifier must: cuts shorter than 20 s are idle bursts (chip
  // conveyor, coolant pump), idle blips shorter than 10 s inside a cut are light passes
  const runs = (val: number, maxSteps: number, to: number) => {
    let i = 0;
    while (i < STEPS) {
      if (seen[i] !== val) {
        i++;
        continue;
      }
      let j = i;
      while (j < STEPS && seen[j] === val) j++;
      if (j - i <= maxSteps) for (let q = i; q < j; q++) seen[q] = to;
      i = j;
    }
  };
  runs(2, Math.floor(20 / STEP_S), 1);
  runs(1, Math.floor(10 / STEP_S), 2);

  // segment rules: idle gaps between cuts
  let plannedSteps = 0;
  let setupSteps = 0;
  let longStop = 0;
  let small = 0;
  let offSteps = 0;
  let k = 0;
  let firstCutShift1 = -1;
  let firstCutShift2 = -1;
  const shift2 = Math.round(((14.25 - START_H) * 3600) / STEP_S);
  while (k < STEPS) {
    const h = hourOf(k);
    if (inBreak(h)) {
      k++;
      continue;
    }
    plannedSteps++;
    if (seen[k] === 2) {
      if (k < shift2 && firstCutShift1 < 0) firstCutShift1 = k;
      if (k >= shift2 && firstCutShift2 < 0) firstCutShift2 = k;
    }
    k++;
  }
  // walk non-cutting runs inside planned time
  k = 0;
  while (k < STEPS) {
    if (inBreak(hourOf(k)) || seen[k] === 2) {
      k++;
      continue;
    }
    let j = k;
    let offInRun = 0;
    while (j < STEPS && !inBreak(hourOf(j)) && seen[j] !== 2) {
      if (seen[j] === 0) offInRun++;
      j++;
    }
    const len = j - k;
    const sec = len * STEP_S;
    const startsShift = k === 0 || (k >= shift2 - 2 && k <= shift2 + 2);
    if (startsShift && (k < firstCutShift1 || (k >= shift2 && k < firstCutShift2))) setupSteps += len;
    else if (offInRun > len * 0.5 && sec > 300) offSteps += len;
    else if (sec > 600) longStop += len;
    else if (sec > 90) small += len;
    k = j;
  }
  const plannedMin = (plannedSteps * STEP_S) / 60;
  const lostAvail = setupSteps + longStop + offSteps;
  const runSteps = Math.max(1, plannedSteps - lostAvail);
  const runMin = (runSteps * STEP_S) / 60;
  // parts are counted from cutting segments long enough to be a cycle
  let counted = 0;
  k = 0;
  while (k < STEPS) {
    if (seen[k] !== 2) {
      k++;
      continue;
    }
    let j = k;
    while (j < STEPS && seen[j] === 2) j++;
    if ((j - k) * STEP_S >= cfg.idealMin * 60 * 0.5) counted++;
    k = j;
  }
  // warm-up runs look like cutting but are short; segment rule drops most of them
  const availability = runMin / Math.max(1, plannedMin);
  const performance = Math.min(1, (counted * cfg.idealMin) / Math.max(1, runMin));
  let rejects = 0;
  for (let p = 0; p < counted; p++) if (rnd() < cfg.reject) rejects++;
  const quality = counted ? (counted - rejects) / counted : 1;
  const idealGood = (counted - rejects) * cfg.idealMin;
  const speedLoss = runMin - (small * STEP_S) / 60 - counted * cfg.idealMin;
  const losses = [
    { label: "Setup and changeover", min: (setupSteps * STEP_S) / 60 },
    { label: "Breakdowns and long stops", min: ((longStop + offSteps) * STEP_S) / 60 },
    { label: "Small stops", min: (small * STEP_S) / 60 },
    { label: "Reduced speed", min: Math.max(0, speedLoss) },
    { label: "Rejects", min: rejects * cfg.idealMin },
    { label: "Good output", min: idealGood },
  ];
  // agreement with the hidden truth at the coarse level (off / idle / cutting)
  let agree = 0;
  let n = 0;
  for (let i = 0; i < STEPS; i++) {
    const t = TRUE_STATES[truth[i]];
    const coarse = t === "off" || t === "breakdown" ? 0 : t === "cutting" || t === "warmup" ? 2 : 1;
    if (coarse === seen[i]) agree++;
    n++;
  }
  let kWh = 0;
  for (let i = 0; i < STEPS; i++) kWh += amps[i] * cfg.ratedKW * (STEP_S / 3600);
  return { seen, parts: counted, rejects, oee: { availability, performance, quality, oee: availability * performance * quality }, losses, plannedMin, runMin, kWh, agreement: agree / n };
  void parts;
}

export type PlantShift = {
  machines: MachineRun[];
  demandKVA: Float32Array; // 15-minute rolling average, per step
  instKVA: Float32Array;
  peakKVA: number;
  peakAt: number; // hour
  totalKWh: number;
};

const PF = 0.85;
const cache = new Map<string, PlantShift>();

/** Simulate the plant for one day. `stagger` minutes between machine restarts after breaks. */
export function simulateShift(scenario: "normal" | "degraded", stagger = 0, seed = 11): PlantShift {
  const key = `${scenario}|${stagger}|${seed}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const cfgs = machineConfigs(scenario);
  const rnd = mulberry32(seed * 7 + 3);
  const machines: MachineRun[] = cfgs.map((c, i) => {
    const s = simulateMachine(c, seed * 100 + i * 17, stagger * i);
    const cls = classify(c, s.amps, s.truth, s.parts, rnd);
    return { id: c.id, name: c.name, ratedKW: c.ratedKW, idealMin: c.idealMin, amps: s.amps, truth: s.truth, ...cls };
  });
  // utilities: compressor refills after every restart, otherwise load/unload; pumps, lights, fans
  const comp = CONSUMERS.find((c) => c.id === "comp-06")!;
  const base = (CONSUMERS.find((c) => c.id === "pump")!.ratedKW * 0.7 + CONSUMERS.find((c) => c.id === "lights")!.ratedKW + CONSUMERS.find((c) => c.id === "hvac")!.ratedKW * 0.6);
  const inst = new Float32Array(STEPS);
  const crnd = mulberry32(seed + 99);
  let loaded = false;
  let left = 0;
  for (let k = 0; k < STEPS; k++) {
    const h = hourOf(k);
    let kw = base;
    for (const m of machines) kw += m.amps[k] * m.ratedKW;
    const sinceRestart = Math.min(...[START_H, ...BREAKS.map(([b, mm]) => b + mm / 60)].map((r) => (h >= r ? h - r : 99)));
    let compLoad: number;
    if (sinceRestart < 10 / 60) compLoad = 1; // refilling the receiver after a break
    else if (inBreak(h)) compLoad = 0.3;
    else {
      if (left <= 0) {
        loaded = !loaded;
        left = Math.round(((loaded ? 70 : 50) + crnd() * 40) / STEP_S);
      }
      left--;
      compLoad = loaded ? 1 : 0.3;
    }
    kw += comp.ratedKW * compLoad;
    inst[k] = kw / PF;
  }
  // 15-minute block-average maximum demand, as on an Indian industrial bill
  const w = (15 * 60) / STEP_S;
  const dem = new Float32Array(STEPS);
  let acc = 0;
  for (let k = 0; k < STEPS; k++) {
    acc += inst[k];
    if (k >= w) acc -= inst[k - w];
    dem[k] = acc / Math.min(k + 1, w);
  }
  let peak = 0;
  let peakK = 0;
  for (let k = w; k < STEPS; k++)
    if (dem[k] > peak) {
      peak = dem[k];
      peakK = k;
    }
  let totalKWh = 0;
  for (let k = 0; k < STEPS; k++) totalKWh += inst[k] * PF * (STEP_S / 3600);
  const out = { machines, demandKVA: dem, instKVA: inst, peakKVA: peak, peakAt: hourOf(peakK), totalKWh };
  cache.set(key, out);
  return out;
}

export const fmtHour = (h: number) => `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.round((h % 1) * 60) % 60).padStart(2, "0")}`;
