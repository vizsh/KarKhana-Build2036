import { spindleFeatures, axisFeatures } from "@/lib/engine/analyze";
import { DEGRADED, NORMAL, simulateAxis, simulateSpindle } from "@/lib/engine/sim";
import { degradation, noise, ramp, stageAt, stateFor, type ScenarioDef, type StageMark, type TwinDef, type TwinFrame } from "./types";

/* CNC-04 scenarios. Bearing and ball-screw channels are computed by the real engine. */

const STAGES = (d: number, f: number, r: number): StageMark[] => [
  { stage: "normal", at: 0, label: "Normal" },
  { stage: "degrading", at: d, label: "Degrading" },
  { stage: "fault", at: f, label: "Fault" },
  { stage: "recovery", at: r, label: "Repaired" },
];

/* --- engine samples, computed once on first use --- */
let brg: { w: number; rms: number; env: number; kurt: number; temp: number }[] | null = null;
function bearingTable() {
  if (brg) return brg;
  brg = Array.from({ length: 11 }, (_, i) => {
    const w = i / 10;
    const v = simulateSpindle({ ...DEGRADED, backlashUm: NORMAL.backlashUm, bearingWear: w, seed: 900 + i }, 8192);
    const { f } = spindleFeatures(v);
    return { w, rms: f.rms, env: f.bpfoEnv, kurt: f.kurtosis, temp: f.tempC };
  });
  return brg;
}
let ax: { b: number; lost: number; knock: number; load: number; err: number }[] | null = null;
function axisTable() {
  if (ax) return ax;
  ax = [6, 15, 30, 48, 70, 95, 120].map((b) => {
    const a = axisFeatures(simulateAxis({ ...NORMAL, backlashUm: b, seed: 31 }));
    return { b, lost: a.lostMotionUm, knock: a.reversalVibG, load: a.loadMeanPct, err: a.cruiseErrUm };
  });
  return ax;
}
function lerpTable<T extends Record<string, number>>(tab: T[], key: keyof T, x: number): T {
  let i = 0;
  while (i < tab.length - 2 && (tab[i + 1][key] as number) < x) i++;
  const a = tab[i];
  const b = tab[i + 1];
  const f = Math.max(0, Math.min(1, (x - (a[key] as number)) / ((b[key] as number) - (a[key] as number))));
  const out = {} as Record<string, number>;
  for (const k of Object.keys(a)) out[k] = (a[k] as number) + ((b[k] as number) - (a[k] as number)) * f;
  return out as T;
}

const baseTemps = (spindle: number, load: number) => ({
  "cnc-04-brg-front": spindle,
  "cnc-04-spindle": spindle - 5,
  "cnc-04-spindle-motor": 38 + 14 * load,
  "cnc-04-x-nut": 30,
  "cnc-04-x-screw": 28,
  "cnc-04-x-motor": 33,
  "cnc-04-cabinet": 35,
  "cnc-04-column": 28,
  "cnc-04-table": 27,
  "cnc-04-saddle": 27,
  "cnc-04-coolant": 26,
});

function frameBase(u: number, durationH: number, stages: StageMark[]): Pick<TwinFrame, "u" | "hours" | "stage"> {
  return { u, hours: u * durationH, stage: stageAt(stages, u) };
}

const bearing: ScenarioDef = (() => {
  const stages = STAGES(0.18, 0.66, 0.8);
  return {
    id: "bearing-spall",
    name: "Front bearing spall",
    failureMode: "Outer-race spall on the front spindle bearing (7014-class)",
    componentId: "cnc-04-brg-front",
    durationH: 30 * 16,
    stages,
    frame(u) {
      const d = degradation(u, 0.18, 0.66, 0.8, 0.95);
      const s = lerpTable(bearingTable(), "w", Math.min(1, d));
      const n = noise(1, u);
      const stage = stageAt(stages, u);
      const stopped = stage === "fault" && d > 0.9;
      return {
        ...frameBase(u, this.durationH, stages),
        channels: { vib: s.rms * (1 + 0.05 * n), bpfo: s.env * (1 + 0.08 * noise(2, u)), kurt: s.kurt + 0.15 * noise(3, u), brgTemp: s.temp + 0.6 * noise(4, u), load: 42 + 18 * d + 2 * noise(5, u) },
        temps: baseTemps(s.temp, 0.5),
        health: { "cnc-04-brg-front": 1 - d, "cnc-04-spindle": 1 - d * 0.3 },
        faults: d > 0.08 ? [{ componentId: "cnc-04-brg-front", severity: d }] : [],
        state: stateFor(stage, d, 0.8, u),
        running: !stopped,
        speed: stopped ? 0 : 6000,
        alarm: stage === "fault" ? (stopped ? "SPINDLE STOPPED: VIBRATION TRIP" : "SPINDLE VIBRATION HIGH") : null,
        vis: { wear: d },
      };
    },
    story: {
      normal: { what: "The spindle runs at 6,000 rpm inside its own baseline.", why: "Envelope energy at the outer-race frequency sits at the noise floor; kurtosis near 3 means no impacts.", todo: "Nothing. Monitoring continues against the baseline." },
      degrading: { what: "Impacts appear at the outer-race defect frequency.", why: "A spall on the outer race rings the housing each time a ball crosses it; the envelope spectrum shows a line at BPFO and its harmonics, and kurtosis rises.", todo: "Hang an inspection tag. Plan a bearing change at the next Sunday shutdown and order the pair now." },
      fault: { what: "The spall has grown: vibration and bearing temperature climb fast.", why: "Broadband vibration rises as the damage spreads; friction heats the front housing.", todo: "Stop the spindle before the bearing seizes and damages the spindle seat. Replace the bearing pair." },
      recovery: { what: "Bearing pair replaced. Signals are back inside the baseline.", why: "The defect line at BPFO is gone; temperature settles.", todo: "Collect a fresh baseline over the first shifts and close the work order." },
    },
  };
})();

const backlash: ScenarioDef = (() => {
  const stages = STAGES(0.2, 0.7, 0.84);
  return {
    id: "ballscrew-backlash",
    name: "Ball-screw nut wear",
    failureMode: "Preload loss in the X-axis ball-screw nut",
    componentId: "cnc-04-x-nut",
    durationH: 60 * 16,
    stages,
    frame(u) {
      const d = degradation(u, 0.2, 0.7, 0.84, 0.9);
      const b = 6 + d * 110;
      const a = lerpTable(axisTable(), "b", b);
      const stage = stageAt(stages, u);
      return {
        ...frameBase(u, this.durationH, stages),
        channels: { lost: a.lost * (1 + 0.04 * noise(11, u)), knock: a.knock * (1 + 0.06 * noise(12, u)), axLoad: a.load + noise(13, u), dim: 4 + a.lost * 0.5 + noise(14, u) },
        temps: { ...baseTemps(38, 0.5), "cnc-04-x-nut": 30 + 22 * d, "cnc-04-x-screw": 28 + 10 * d },
        health: { "cnc-04-x-nut": 1 - d, "cnc-04-x-screw": 1 - d * 0.4 },
        faults: d > 0.08 ? [{ componentId: "cnc-04-x-nut", severity: d }] : [],
        state: stateFor(stage, d, 0.84, u),
        running: true,
        speed: 6000,
        alarm: stage === "fault" ? "X AXIS FOLLOWING ERROR" : null,
        vis: { backlash: b },
      };
    },
    story: {
      normal: { what: "X reverses cleanly: lost motion is a few micrometres.", why: "The nut is preloaded; command and position agree within the servo lag.", todo: "Nothing." },
      degrading: { what: "Lost motion at each reversal is growing.", why: "Wear in the nut takes up preload, so the table hesitates when the screw changes direction. A knock shows up in axis vibration.", todo: "Measure backlash with a dial gauge. Raise backlash compensation as a stopgap and quote a nut." },
      fault: { what: "Parts are drifting out of tolerance on circular features.", why: "Backlash beyond compensation produces quadrant glitches and a following-error alarm.", todo: "Replace the nut (or the screw and nut) and re-set compensation." },
      recovery: { what: "Nut replaced; reversal is clean again.", why: "Lost motion is back to single micrometres.", todo: "Run a circularity test part and record it with the work order." },
    },
  };
})();

const thermal: ScenarioDef = (() => {
  const stages = STAGES(0.25, 0.62, 0.8);
  return {
    id: "thermal-growth",
    name: "Spindle chiller failure",
    failureMode: "Spindle oil chiller stops; thermal growth of the spindle",
    componentId: "cnc-04-spindle",
    durationH: 24,
    stages,
    frame(u) {
      const d = degradation(u, 0.25, 0.62, 0.8, 0.9);
      const stage = stageAt(stages, u);
      const sp = 34 + 34 * d + 0.4 * noise(21, u);
      return {
        ...frameBase(u, this.durationH, stages),
        channels: { spTemp: sp, zDrift: 3 + 38 * d + noise(22, u), chiller: 22 + 16 * ramp(u, 0.25, 0.4) * (stage === "recovery" ? 0 : 1) + 0.3 * noise(23, u), load: 44 + 6 * d },
        temps: { ...baseTemps(sp, 0.6), "cnc-04-spindle": sp + 4, "cnc-04-column": 28 + 8 * d, "cnc-04-cabinet": 36 + 6 * d },
        health: { "cnc-04-spindle": 1 - d },
        faults: d > 0.1 ? [{ componentId: "cnc-04-spindle", severity: d * 0.8 }] : [],
        state: stateFor(stage, d, 0.8, u),
        running: !(stage === "fault" && d > 0.82),
        speed: 8000,
        alarm: stage === "fault" ? "SPINDLE TEMPERATURE HIGH" : null,
        vis: {},
      };
    },
    story: {
      normal: { what: "Spindle oil is held near ambient by the chiller.", why: "Thermal growth of the spindle is a few micrometres.", todo: "Nothing." },
      degrading: { what: "The chiller has stopped cooling; spindle temperature climbs.", why: "Heat from the bearings and motor is no longer removed, so the spindle grows along Z.", todo: "Check the chiller fan and refrigerant; slow the spindle; probe Z offsets more often." },
      fault: { what: "Z has drifted tens of micrometres; depths are out of tolerance.", why: "Unchecked thermal growth moves the tool tip relative to the part.", todo: "Stop production on tight-tolerance work until the chiller is repaired." },
      recovery: { what: "Chiller repaired; temperature and Z drift settle.", why: "Heat is removed again.", todo: "Warm the spindle up and re-measure tool offsets." },
    },
  };
})();

const coolant: ScenarioDef = (() => {
  const stages = STAGES(0.22, 0.6, 0.78);
  return {
    id: "coolant-pump",
    name: "Coolant pump wear",
    failureMode: "Impeller wear and clogged suction strainer on the coolant pump",
    componentId: "cnc-04-coolant",
    durationH: 20 * 16,
    stages,
    frame(u) {
      const d = degradation(u, 0.22, 0.6, 0.78, 0.9);
      const stage = stageAt(stages, u);
      return {
        ...frameBase(u, this.durationH, stages),
        channels: { flow: 24 - 19 * d + 0.4 * noise(31, u), pumpA: 3.1 - 1.2 * d + 0.05 * noise(32, u), toolTemp: 42 + 60 * d + noise(33, u), load: 44 + 12 * d },
        temps: { ...baseTemps(39, 0.6), "cnc-04-coolant": 26 + 10 * d },
        health: { "cnc-04-coolant": 1 - d },
        faults: d > 0.1 ? [{ componentId: "cnc-04-coolant", severity: d }] : [],
        state: stateFor(stage, d, 0.78, u),
        running: !(stage === "fault" && d > 0.85),
        speed: 6000,
        alarm: stage === "fault" ? "COOLANT FLOW LOW" : null,
        vis: { coolant: 1 - d },
      };
    },
    story: {
      normal: { what: "Coolant flows at about 24 litres a minute to the cut.", why: "The pump draws steady current; the tool runs cool.", todo: "Nothing." },
      degrading: { what: "Flow and pump current are both falling.", why: "A worn impeller and a strainer clogged with chips move less fluid, so the motor works less.", todo: "Clean the strainer at the shift change; check the impeller; top up concentrate." },
      fault: { what: "Tools run hot and wear out within the shift.", why: "Without flood coolant the cutting zone overheats and chips re-cut.", todo: "Stop heavy cuts; replace the pump or impeller." },
      recovery: { what: "Pump serviced; flow restored.", why: "Current and flow are back at baseline.", todo: "Inspect tools that ran dry and change worn inserts." },
    },
  };
})();

export const VMC_TWIN: TwinDef = {
  id: "cnc-04",
  name: "CNC-04",
  kind: "vmc",
  model: "Vertical machining centre, 850-class, 2014",
  summary: "The hero machine: bearing, ball-screw, thermal and coolant scenarios. Bearing and ball-screw channels come from the DSP and diagnosis engine.",
  components: [
    { id: "cnc-04-brg-front", label: "Front spindle bearing", channels: ["vib", "bpfo", "kurt", "brgTemp"] },
    { id: "cnc-04-spindle", label: "Spindle cartridge", channels: ["spTemp", "zDrift", "load"] },
    { id: "cnc-04-spindle-motor", label: "Spindle motor", channels: ["load"] },
    { id: "cnc-04-x-nut", label: "X ball-screw nut", channels: ["lost", "knock", "axLoad"] },
    { id: "cnc-04-x-screw", label: "X ball screw", channels: ["lost", "dim"] },
    { id: "cnc-04-x-motor", label: "X servo motor", channels: ["axLoad"] },
    { id: "cnc-04-coolant", label: "Coolant tank and pump", channels: ["flow", "pumpA", "toolTemp"] },
    { id: "cnc-04-cabinet", label: "Electrical cabinet", channels: [] },
    { id: "cnc-04-column", label: "Column", channels: ["zDrift"] },
    { id: "cnc-04-table", label: "Table", channels: [] },
  ],
  channels: [
    { id: "vib", label: "Spindle vibration RMS", unit: "g", dp: 3, warn: 0.12, alarm: 0.25, source: "engine" },
    { id: "bpfo", label: "Envelope at BPFO", unit: "g", dp: 3, warn: 0.03, alarm: 0.15, source: "engine" },
    { id: "kurt", label: "Kurtosis", unit: "", dp: 2, warn: 4, alarm: 6, source: "engine" },
    { id: "brgTemp", label: "Front bearing temperature", unit: "°C", dp: 1, warn: 50, alarm: 62, source: "engine" },
    { id: "load", label: "Spindle load", unit: "%", dp: 0, warn: 70, alarm: 85, source: "model" },
    { id: "lost", label: "Lost motion at reversal", unit: "µm", dp: 1, warn: 25, alarm: 60, source: "engine" },
    { id: "knock", label: "Reversal knock", unit: "g", dp: 3, source: "engine" },
    { id: "axLoad", label: "X servo load", unit: "%", dp: 0, source: "engine" },
    { id: "dim", label: "Circularity error", unit: "µm", dp: 1, warn: 15, alarm: 30, source: "model" },
    { id: "spTemp", label: "Spindle oil temperature", unit: "°C", dp: 1, warn: 45, alarm: 58, source: "model" },
    { id: "zDrift", label: "Z thermal growth", unit: "µm", dp: 0, warn: 15, alarm: 30, source: "model" },
    { id: "chiller", label: "Chiller outlet", unit: "°C", dp: 1, warn: 28, alarm: 34, source: "model" },
    { id: "flow", label: "Coolant flow", unit: "L/min", dp: 1, warn: 15, alarm: 9, lowIsBad: true, source: "model" },
    { id: "pumpA", label: "Pump current", unit: "A", dp: 2, lowIsBad: true, source: "model" },
    { id: "toolTemp", label: "Cutting-zone temperature", unit: "°C", dp: 0, warn: 70, alarm: 90, source: "model" },
  ],
  scenarios: [bearing, backlash, thermal, coolant],
};
