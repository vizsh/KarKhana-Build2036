import { sunPosition, istToUtc } from "@/lib/solar";
import { degradation, noise, ramp, stageAt, stateFor, type ScenarioDef, type StageMark, type TwinDef } from "./types";

/* LATHE-05, COMP-06 and the rooftop PV array. Model-based channels with stated physics. */

const STAGES = (d: number, f: number, r: number): StageMark[] => [
  { stage: "normal", at: 0, label: "Normal" },
  { stage: "degrading", at: d, label: "Degrading" },
  { stage: "fault", at: f, label: "Fault" },
  { stage: "recovery", at: r, label: "Repaired" },
];

const base = (u: number, h: number, st: StageMark[]) => ({ u, hours: u * h, stage: stageAt(st, u) });

/* =========================== LATHE-05 =========================== */

const latheTemps = (spindle: number, turret: number, hyd: number) => ({
  "lathe-05-headstock": spindle,
  "lathe-05-chuck": spindle - 4,
  "lathe-05-turret": turret,
  "lathe-05-hydraulic": hyd,
  "lathe-05-bed": 27,
  "lathe-05-tailstock": 27,
  "lathe-05-motor": spindle + 6,
});

const chuck: ScenarioDef = (() => {
  const st = STAGES(0.2, 0.66, 0.82);
  return {
    id: "chuck-imbalance",
    name: "Chuck imbalance",
    failureMode: "Uneven jaw wear and an off-centre bar: imbalance at running speed (1x)",
    componentId: "lathe-05-chuck",
    durationH: 25 * 16,
    stages: st,
    frame(u) {
      const d = degradation(u, 0.2, 0.66, 0.82, 0.9);
      const s = stageAt(st, u);
      const rpm = 2400;
      return {
        ...base(u, this.durationH, st),
        channels: { v1x: 0.05 + 0.42 * d + 0.01 * noise(41, u), vrms: 0.09 + 0.3 * d + 0.01 * noise(42, u), runout: 8 + 70 * d + noise(43, u), spTemp: 36 + 9 * d },
        temps: latheTemps(36 + 9 * d, 31, 40),
        health: { "lathe-05-chuck": 1 - d, "lathe-05-headstock": 1 - 0.3 * d },
        faults: d > 0.08 ? [{ componentId: "lathe-05-chuck", severity: d }] : [],
        state: stateFor(s, d, 0.82, u),
        running: !(s === "fault" && d > 0.85),
        speed: rpm,
        alarm: s === "fault" ? "SPINDLE VIBRATION 1X HIGH" : null,
        vis: { wobble: d },
      };
    },
    story: {
      normal: { what: "The chuck turns at 2,400 rpm with low 1x vibration.", why: "Jaws grip concentrically; the bar runs true.", todo: "Nothing." },
      degrading: { what: "Vibration at running speed (1x) is growing.", why: "Worn jaws and a bent bar put mass off-centre, which shows as a single strong line at shaft speed rather than impacts.", todo: "Bore soft jaws, check bar straightness, and balance the chuck." },
      fault: { what: "Runout ruins surface finish and loads the headstock bearings.", why: "Imbalance force rises with the square of speed.", todo: "Stop, re-bore or replace the jaws, and reduce speed on long bars." },
      recovery: { what: "Jaws re-bored; the bar runs true.", why: "The 1x line has dropped back to baseline.", todo: "Record runout on the first part." },
    },
  };
})();

const toolWear: ScenarioDef = (() => {
  const st = STAGES(0.15, 0.7, 0.8);
  return {
    id: "tool-wear",
    name: "Insert flank wear",
    failureMode: "Flank wear on the roughing insert in turret station 3",
    componentId: "lathe-05-turret",
    durationH: 12,
    stages: st,
    frame(u) {
      const d = degradation(u, 0.15, 0.7, 0.8, 0.95);
      const s = stageAt(st, u);
      return {
        ...base(u, this.durationH, st),
        channels: { spLoad: 48 + 40 * d + 2 * noise(51, u), ra: 1.2 + 4.6 * d + 0.1 * noise(52, u), vb: 0.04 + 0.42 * d, cutTemp: 380 + 320 * d + 6 * noise(53, u) },
        temps: latheTemps(38, 31 + 30 * d, 40),
        health: { "lathe-05-turret": 1 - d },
        faults: d > 0.1 ? [{ componentId: "lathe-05-turret", severity: d }] : [],
        state: stateFor(s, d, 0.8, u),
        running: true,
        speed: 1800,
        alarm: s === "fault" ? "TOOL LOAD LIMIT T03" : null,
        vis: { chips: d },
      };
    },
    story: {
      normal: { what: "Insert T03 is cutting with a clean edge.", why: "Spindle load and surface roughness sit at their usual levels.", todo: "Nothing." },
      degrading: { what: "Spindle load and surface roughness are rising together.", why: "Flank wear increases the cutting force and rubs the finished surface.", todo: "Index the insert at the next part change rather than mid-cycle." },
      fault: { what: "The worn edge risks chipping and scrapping the part.", why: "Past about 0.3 mm flank wear, temperature and force rise sharply.", todo: "Change the insert now; inspect the last parts for finish." },
      recovery: { what: "Insert indexed; load and finish back to normal.", why: "A sharp edge needs less force.", todo: "Log the tool life so the next change is planned by part count." },
    },
  };
})();

const hydraulic: ScenarioDef = (() => {
  const st = STAGES(0.25, 0.68, 0.82);
  return {
    id: "hydraulic-pressure",
    name: "Chuck clamp pressure loss",
    failureMode: "Internal leak in the chuck cylinder: clamping pressure falls",
    componentId: "lathe-05-hydraulic",
    durationH: 30 * 16,
    stages: st,
    frame(u) {
      const d = degradation(u, 0.25, 0.68, 0.82, 0.9);
      const s = stageAt(st, u);
      return {
        ...base(u, this.durationH, st),
        channels: { clampBar: 28 - 14 * d + 0.3 * noise(61, u), pumpDuty: 22 + 60 * d + noise(62, u), oilTemp: 40 + 18 * d + 0.3 * noise(63, u), spLoad: 50 },
        temps: latheTemps(37, 31, 40 + 18 * d),
        health: { "lathe-05-hydraulic": 1 - d, "lathe-05-chuck": 1 - 0.4 * d },
        faults: d > 0.08 ? [{ componentId: "lathe-05-hydraulic", severity: d }] : [],
        state: stateFor(s, d, 0.82, u),
        running: !(s === "fault" && d > 0.86),
        speed: 2000,
        alarm: s === "fault" ? "CHUCK PRESSURE LOW" : null,
        vis: { pressure: 28 - 14 * d },
      };
    },
    story: {
      normal: { what: "The chuck clamps at 28 bar; the power pack cycles lightly.", why: "Seals hold pressure between top-ups.", todo: "Nothing." },
      degrading: { what: "Clamping pressure sags and the pump runs more often.", why: "An internal leak bleeds pressure back to tank; the pump works harder and heats the oil.", todo: "Check the rotary union and cylinder seals; watch for part slip." },
      fault: { what: "Pressure is below the safe clamping limit.", why: "A part could be thrown from the chuck at speed.", todo: "Stop the machine. Replace the seals before running again." },
      recovery: { what: "Seals replaced; pressure holds.", why: "Pump duty and oil temperature fall back.", todo: "Verify the clamp force with a gauge." },
    },
  };
})();

export const LATHE_TWIN: TwinDef = {
  id: "lathe-05",
  name: "LATHE-05",
  kind: "lathe",
  model: "Slant-bed CNC turning centre, 8-inch chuck, 12-station turret",
  summary: "Turning cell: chuck imbalance, insert wear and hydraulic clamp-pressure scenarios.",
  components: [
    { id: "lathe-05-chuck", label: "3-jaw hydraulic chuck", channels: ["v1x", "runout", "clampBar"] },
    { id: "lathe-05-headstock", label: "Headstock and spindle", channels: ["vrms", "spTemp"] },
    { id: "lathe-05-turret", label: "12-station turret", channels: ["spLoad", "ra", "vb", "cutTemp"] },
    { id: "lathe-05-hydraulic", label: "Hydraulic power pack", channels: ["clampBar", "pumpDuty", "oilTemp"] },
    { id: "lathe-05-tailstock", label: "Tailstock", channels: [] },
    { id: "lathe-05-bed", label: "Slant bed", channels: [] },
  ],
  channels: [
    { id: "v1x", label: "Vibration at 1x", unit: "g", dp: 3, warn: 0.15, alarm: 0.3, source: "model" },
    { id: "vrms", label: "Headstock vibration RMS", unit: "g", dp: 3, warn: 0.18, alarm: 0.3, source: "model" },
    { id: "runout", label: "Part runout", unit: "µm", dp: 0, warn: 25, alarm: 50, source: "model" },
    { id: "spTemp", label: "Spindle temperature", unit: "°C", dp: 1, warn: 45, alarm: 55, source: "model" },
    { id: "spLoad", label: "Spindle load", unit: "%", dp: 0, warn: 70, alarm: 85, source: "model" },
    { id: "ra", label: "Surface roughness Ra", unit: "µm", dp: 2, warn: 3.2, alarm: 5, source: "model" },
    { id: "vb", label: "Flank wear VB", unit: "mm", dp: 2, warn: 0.2, alarm: 0.3, source: "model" },
    { id: "cutTemp", label: "Cutting temperature", unit: "°C", dp: 0, warn: 550, alarm: 650, source: "model" },
    { id: "clampBar", label: "Clamp pressure", unit: "bar", dp: 1, warn: 22, alarm: 18, lowIsBad: true, source: "model" },
    { id: "pumpDuty", label: "Pump duty", unit: "%", dp: 0, warn: 50, alarm: 75, source: "model" },
    { id: "oilTemp", label: "Hydraulic oil temperature", unit: "°C", dp: 1, warn: 50, alarm: 58, source: "model" },
  ],
  scenarios: [chuck, toolWear, hydraulic],
};

/* =========================== COMP-06 =========================== */

const compTemps = (dis: number, motor: number) => ({
  "comp-06-airend": dis,
  "comp-06-cooler": dis - 22,
  "comp-06-motor": motor,
  "comp-06-separator": dis - 8,
  "comp-06-receiver": 34,
  "comp-06-piping": 32,
});

const leak: ScenarioDef = (() => {
  const st = STAGES(0.15, 0.6, 0.8);
  return {
    id: "air-leak",
    name: "Air leaks in the header",
    failureMode: "Leaking quick-couplings and a cracked drop on the compressed-air header",
    componentId: "comp-06-piping",
    durationH: 14 * 24,
    stages: st,
    frame(u) {
      const d = degradation(u, 0.15, 0.6, 0.8, 0.9);
      const s = stageAt(st, u);
      const leakCfm = 4 + 46 * d;
      // load/unload duty rises with leak flow; daily energy follows
      const duty = Math.min(98, 52 + 0.95 * leakCfm);
      return {
        ...base(u, this.durationH, st),
        channels: { pressure: 7.2 - 0.9 * d + 0.08 * noise(71, u), duty: duty + noise(72, u), kwhDay: 22 * 24 * (0.3 + 0.7 * duty / 100), leak: leakCfm, disTemp: 82 + 6 * d },
        temps: compTemps(82 + 6 * d, 58 + 6 * d),
        health: { "comp-06-piping": 1 - d },
        faults: d > 0.08 ? [{ componentId: "comp-06-piping", severity: d }] : [],
        state: stateFor(s, d, 0.8, u),
        running: true,
        speed: 2950,
        alarm: s === "fault" ? "LINE PRESSURE LOW" : null,
        vis: { leak: d },
      };
    },
    story: {
      normal: { what: "The 22 kW compressor loads about half the time to hold 7.2 bar.", why: "Demand comes from the machines; leaks are small.", todo: "Nothing." },
      degrading: { what: "Duty and daily energy creep up while production is flat.", why: "Air escaping from couplings and a cracked drop is demand the shop never uses.", todo: "Do an ultrasonic leak walk on a Sunday and tag leaks." },
      fault: { what: "The compressor barely unloads and line pressure sags.", why: "Leaks now take about a third of its output: lakhs of rupees a year in electricity.", todo: "Fix the tagged leaks; isolate unused drops with valves." },
      recovery: { what: "Leaks fixed; duty and energy back down.", why: "The compressor unloads again between demands.", todo: "Repeat the leak walk every quarter." },
    },
  };
})();

const cooler: ScenarioDef = (() => {
  const st = STAGES(0.2, 0.66, 0.8);
  return {
    id: "cooler-fouling",
    name: "Oil cooler fouling",
    failureMode: "Dust-clogged oil cooler: discharge temperature rises toward the 110 °C trip",
    componentId: "comp-06-cooler",
    durationH: 30 * 24,
    stages: st,
    frame(u) {
      const d = degradation(u, 0.2, 0.66, 0.8, 0.95);
      const s = stageAt(st, u);
      const dis = 84 + 27 * d + 0.5 * noise(81, u);
      const trip = s === "fault" && dis > 108;
      return {
        ...base(u, this.durationH, st),
        channels: { disTemp: dis, pressure: 7.2 + 0.05 * noise(82, u), duty: 54 + noise(83, u), fanA: 1.6 - 0.2 * d, kwhDay: 22 * 24 * 0.68 * (1 + 0.06 * d) },
        temps: compTemps(dis, 60 + 8 * d),
        health: { "comp-06-cooler": 1 - d, "comp-06-airend": 1 - 0.3 * d },
        faults: d > 0.08 ? [{ componentId: "comp-06-cooler", severity: d }] : [],
        state: trip ? "stop" : stateFor(s, d, 0.8, u),
        running: !trip,
        speed: trip ? 0 : 2950,
        alarm: trip ? "TRIP: DISCHARGE TEMPERATURE" : s === "fault" ? "HIGH DISCHARGE TEMPERATURE" : null,
        vis: { dust: d },
      };
    },
    story: {
      normal: { what: "Discharge temperature holds near 84 °C.", why: "The cooler sheds the heat of compression to the room.", todo: "Nothing." },
      degrading: { what: "Discharge temperature is climbing a degree every few days.", why: "Dust and oil mist clog the cooler fins, so less heat is removed.", todo: "Blow out the cooler with low-pressure air; check the room's ventilation." },
      fault: { what: "Close to the 110 °C trip; the oil is degrading fast.", why: "Hot oil oxidises and loses lubricity, risking the airend bearings.", todo: "Clean the cooler now; change the oil if it has darkened." },
      recovery: { what: "Cooler cleaned; temperature back to 84 °C.", why: "Airflow through the fins is restored.", todo: "Add cooler cleaning to the monthly checklist." },
    },
  };
})();

const motorBrg: ScenarioDef = (() => {
  const st = STAGES(0.25, 0.7, 0.84);
  return {
    id: "motor-bearing",
    name: "Motor drive-end bearing",
    failureMode: "Grease loss in the motor drive-end bearing",
    componentId: "comp-06-motor",
    durationH: 45 * 24,
    stages: st,
    frame(u) {
      const d = degradation(u, 0.25, 0.7, 0.84, 0.9);
      const s = stageAt(st, u);
      return {
        ...base(u, this.durationH, st),
        channels: { mVib: 1.4 + 6.5 * d + 0.1 * noise(91, u), mTemp: 62 + 24 * d + 0.4 * noise(92, u), current: 41 + 3 * d + 0.3 * noise(93, u), duty: 54, pressure: 7.2 },
        temps: compTemps(84, 62 + 24 * d),
        health: { "comp-06-motor": 1 - d },
        faults: d > 0.08 ? [{ componentId: "comp-06-motor", severity: d }] : [],
        state: stateFor(s, d, 0.84, u),
        running: !(s === "fault" && d > 0.86),
        speed: 2950,
        alarm: s === "fault" ? "MOTOR VIBRATION HIGH" : null,
        vis: {},
      };
    },
    story: {
      normal: { what: "Motor vibration is about 1.4 mm/s, inside the ISO 10816 good zone.", why: "The bearings are greased and running cool.", todo: "Nothing." },
      degrading: { what: "Vibration velocity and bearing temperature rise together.", why: "Grease has thinned; metal contact starts in the drive-end bearing.", todo: "Regrease with the specified quantity; do not over-grease." },
      fault: { what: "Vibration is in the unacceptable zone.", why: "The bearing is damaged; seizure would stop all air to the shop.", todo: "Replace the bearing at the next stop; arrange a hired compressor if it is long." },
      recovery: { what: "Bearing replaced; vibration back below 2 mm/s.", why: "Clean rolling contact.", todo: "Set a regreasing interval by running hours." },
    },
  };
})();

export const COMP_TWIN: TwinDef = {
  id: "comp-06",
  name: "COMP-06",
  kind: "compressor",
  model: "22 kW oil-injected rotary screw compressor, 500 L receiver",
  summary: "Utility bay: leak, cooler fouling and motor bearing scenarios, with energy in kWh a day.",
  components: [
    { id: "comp-06-airend", label: "Screw airend", channels: ["disTemp"] },
    { id: "comp-06-motor", label: "22 kW motor", channels: ["mVib", "mTemp", "current"] },
    { id: "comp-06-cooler", label: "Oil and air cooler", channels: ["disTemp", "fanA"] },
    { id: "comp-06-separator", label: "Oil separator", channels: [] },
    { id: "comp-06-receiver", label: "500 L air receiver", channels: ["pressure"] },
    { id: "comp-06-piping", label: "Compressed-air header", channels: ["leak", "pressure", "duty", "kwhDay"] },
  ],
  channels: [
    { id: "pressure", label: "Line pressure", unit: "bar", dp: 2, warn: 6.7, alarm: 6.4, lowIsBad: true, source: "model" },
    { id: "duty", label: "Load duty", unit: "%", dp: 0, warn: 75, alarm: 90, source: "model" },
    { id: "kwhDay", label: "Energy", unit: "kWh/day", dp: 0, source: "model" },
    { id: "leak", label: "Estimated leak flow", unit: "cfm", dp: 1, warn: 15, alarm: 35, source: "model" },
    { id: "disTemp", label: "Discharge temperature", unit: "°C", dp: 1, warn: 98, alarm: 106, source: "model" },
    { id: "fanA", label: "Cooler fan current", unit: "A", dp: 2, source: "model" },
    { id: "mVib", label: "Motor vibration", unit: "mm/s", dp: 2, warn: 4.5, alarm: 7.1, source: "model" },
    { id: "mTemp", label: "Motor bearing temperature", unit: "°C", dp: 1, warn: 75, alarm: 85, source: "model" },
    { id: "current", label: "Motor current", unit: "A", dp: 1, source: "model" },
  ],
  scenarios: [leak, cooler, motorBrg],
};

/* =========================== Rooftop PV =========================== */

const LAT = 22.75;
const LON = 75.85;
const KWP = 24 * 0.55; // 24 modules of 550 Wp

/** Plane-of-array irradiance proxy (W/m²) for a 15° south tilt at a given day and hour. */
function poa(dayOfYear: number, hour: number) {
  const s = sunPosition(istToUtc(2026, dayOfYear, hour * 60), LAT, LON);
  if (s.altitude <= 0) return { g: 0, alt: s.altitude, az: s.azimuth };
  const alt = (s.altitude * Math.PI) / 180;
  const az = (s.azimuth * Math.PI) / 180;
  const sun = [Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt)];
  const t = (15 * Math.PI) / 180;
  const n = [0, Math.cos(t), Math.sin(t)];
  const cos = Math.max(0, sun[0] * n[0] + sun[1] * n[1] + sun[2] * n[2]);
  const am = 1 / Math.max(0.08, Math.sin(alt));
  const dni = 1000 * Math.pow(0.7, Math.pow(am, 0.678));
  return { g: dni * cos + 100 * Math.sin(alt), alt: s.altitude, az: s.azimuth };
}

function pvFrame(u: number, durationH: number, st: StageMark[], opts: { soil?: number; stringLoss?: number; derate?: number; invTempAdd?: number; hot?: number }) {
  const hours = u * durationH;
  const day = 60 + Math.floor(hours / 24);
  const hour = hours % 24;
  const p = poa(day, hour);
  const cellT = 30 + p.g * 0.03;
  const dcIdeal = (KWP * p.g) / 1000 * (1 - 0.004 * (cellT - 25)) * 0.94;
  const dc = dcIdeal * (1 - (opts.soil ?? 0)) * (1 - (opts.stringLoss ?? 0));
  const invT = 38 + dc * 2.2 + (opts.invTempAdd ?? 0);
  const limit = 12 * (1 - (opts.derate ?? 0));
  const ac = Math.min(dc * 0.97, limit);
  return {
    hours,
    vis: { g: p.g, alt: p.alt, az: p.az, hour, soil: opts.soil ?? 0, hot: opts.hot ?? 0 },
    ch: { ac, pr: dcIdeal > 0.3 ? (ac / (dcIdeal * 0.97)) * 100 : NaN, g: p.g, invT, cellT: cellT + (opts.hot ?? 0) * 35 },
    invT,
    cellT,
  };
}

const pvTemps = (inv: number, cell: number, hot: number) => ({ "pv-roof-array": cell, "pv-roof-string-3": cell + hot * 35, "pv-roof-inverter": inv, "pv-roof-combiner": 34 });

const soiling: ScenarioDef = (() => {
  const st = STAGES(0.12, 0.62, 0.8);
  return {
    id: "soiling",
    name: "Dust soiling",
    failureMode: "Dry-season dust builds up on the modules; cleaning restores output",
    componentId: "pv-roof-array",
    durationH: 30 * 24,
    stages: st,
    frame(u) {
      const s = stageAt(st, u);
      const soil = s === "recovery" ? 0.01 : 0.02 + 0.2 * ramp(u, 0.12, 0.8);
      const f = pvFrame(u, this.durationH, st, { soil });
      return {
        u,
        hours: f.hours,
        stage: s,
        channels: f.ch,
        temps: pvTemps(f.invT, f.cellT, 0),
        health: { "pv-roof-array": 1 - soil * 3 },
        faults: soil > 0.06 ? [{ componentId: "pv-roof-array", severity: Math.min(1, soil * 3.5) }] : [],
        state: s === "fault" ? "attention" : s === "degrading" && soil > 0.08 ? "inspect" : "ok",
        running: f.vis.g > 0,
        speed: Math.min(1, f.vis.g / 1000),
        alarm: null,
        vis: f.vis,
      };
    },
    story: {
      normal: { what: "Clean modules: the array tracks the sun as expected.", why: "The performance ratio (actual over expected) is about 0.9 to 1.", todo: "Nothing." },
      degrading: { what: "The performance ratio drifts down on clear days.", why: "Dust settles on the glass and blocks light, so the same sun gives less power.", todo: "Schedule a water-and-brush clean; avoid hard water spots." },
      fault: { what: "About a fifth of the energy is being lost.", why: "Heavy soiling after weeks without rain.", todo: "Clean now: the lost kWh is worth more than a cleaning crew." },
      recovery: { what: "Cleaned: output is back on the expected curve.", why: "Clear glass.", todo: "Set a cleaning interval for the dry season." },
    },
  };
})();

const stringFault: ScenarioDef = (() => {
  const st = STAGES(0.2, 0.5, 0.8);
  return {
    id: "string-fault",
    name: "String 3 bypass-diode failure",
    failureMode: "A shorted bypass diode and a hot cell on string 3",
    componentId: "pv-roof-string-3",
    durationH: 10 * 24,
    stages: st,
    frame(u) {
      const s = stageAt(st, u);
      const hot = s === "recovery" ? 0 : ramp(u, 0.2, 0.5);
      const loss = s === "fault" ? 1 / 3 : hot * 0.08;
      const f = pvFrame(u, this.durationH, st, { stringLoss: loss, hot });
      return {
        u,
        hours: f.hours,
        stage: s,
        channels: { ...f.ch, s3: f.vis.g > 0 ? (s === "fault" ? 0 : 9.8 * (f.vis.g / 1000) * (1 - hot * 0.3)) : 0 },
        temps: pvTemps(f.invT, f.cellT, hot),
        health: { "pv-roof-string-3": 1 - Math.max(hot, s === "fault" ? 1 : 0) },
        faults: hot > 0.05 ? [{ componentId: "pv-roof-string-3", severity: s === "fault" ? 0.95 : hot * 0.7 }] : [],
        state: s === "fault" ? "attention" : s === "degrading" ? "inspect" : "ok",
        running: f.vis.g > 0,
        speed: Math.min(1, f.vis.g / 1000),
        alarm: s === "fault" ? "STRING 3 CURRENT ZERO" : null,
        vis: f.vis,
      };
    },
    story: {
      normal: { what: "All three strings carry equal current.", why: "Matched modules, healthy diodes.", todo: "Nothing." },
      degrading: { what: "One module on string 3 runs much hotter than its neighbours.", why: "A cracked or shaded cell forces current through its bypass diode, which heats up.", todo: "Thermal-image the array at midday; inspect the junction box." },
      fault: { what: "String 3 carries no current: a third of the array is lost.", why: "The diode failed short and the string fuse opened.", todo: "Replace the diode or module and the fuse; re-test the string." },
      recovery: { what: "String restored; currents match again.", why: "Healthy diode, new fuse.", todo: "Log the module serial for warranty." },
    },
  };
})();

const derate: ScenarioDef = (() => {
  const st = STAGES(0.15, 0.55, 0.8);
  return {
    id: "inverter-derate",
    name: "Inverter thermal derating",
    failureMode: "Clogged inverter heatsink: the inverter cuts power on hot afternoons",
    componentId: "pv-roof-inverter",
    durationH: 14 * 24,
    stages: st,
    frame(u) {
      const s = stageAt(st, u);
      const d = s === "recovery" ? 0 : ramp(u, 0.15, 0.6);
      const f0 = pvFrame(u, this.durationH, st, { invTempAdd: 22 * d });
      const der = f0.invT > 70 ? Math.min(0.6, (f0.invT - 70) / 25) : 0;
      const f = pvFrame(u, this.durationH, st, { invTempAdd: 22 * d, derate: der });
      return {
        u,
        hours: f.hours,
        stage: s,
        channels: f.ch,
        temps: pvTemps(f.invT, f.cellT, 0),
        health: { "pv-roof-inverter": 1 - d },
        faults: d > 0.08 ? [{ componentId: "pv-roof-inverter", severity: Math.min(1, d + der) }] : [],
        state: der > 0.05 ? "attention" : d > 0.2 ? "inspect" : "ok",
        running: f.vis.g > 0,
        speed: Math.min(1, f.vis.g / 1000),
        alarm: der > 0.05 ? "INVERTER DERATING: OVER TEMPERATURE" : null,
        vis: f.vis,
      };
    },
    story: {
      normal: { what: "The inverter runs below 60 °C and converts everything the array makes.", why: "Air flows freely through the heatsink.", todo: "Nothing." },
      degrading: { what: "Inverter temperature at midday is rising week on week.", why: "Dust and a bird's nest are blocking the heatsink fins.", todo: "Clean the heatsink and shade the inverter from direct sun." },
      fault: { what: "Afternoon output is clipped while the sun is strongest.", why: "Over 70 °C the inverter derates itself to protect its electronics.", todo: "Clean and ventilate now; consider relocating to a shaded wall." },
      recovery: { what: "Heatsink cleaned; no more clipping.", why: "Temperature stays below the derating threshold.", todo: "Add it to the pre-summer checklist." },
    },
  };
})();

export const PV_TWIN: TwinDef = {
  id: "pv-roof",
  name: "PV-ROOF",
  kind: "pv",
  model: "13.2 kWp rooftop array, 24 x 550 Wp mono PERC, three strings, 12 kW inverter",
  summary: "The Growth Lab's asset: soiling, string fault and inverter derating, on the true sun path over Indore.",
  components: [
    { id: "pv-roof-array", label: "Module array", channels: ["ac", "pr", "g", "cellT"] },
    { id: "pv-roof-string-3", label: "String 3", channels: ["s3", "cellT"] },
    { id: "pv-roof-inverter", label: "12 kW string inverter", channels: ["ac", "invT"] },
    { id: "pv-roof-combiner", label: "DC combiner box", channels: [] },
  ],
  channels: [
    { id: "ac", label: "AC output", unit: "kW", dp: 2, source: "model" },
    { id: "pr", label: "Performance ratio", unit: "%", dp: 0, warn: 85, alarm: 75, lowIsBad: true, source: "model" },
    { id: "g", label: "Plane-of-array irradiance", unit: "W/m²", dp: 0, source: "model" },
    { id: "cellT", label: "Hottest cell temperature", unit: "°C", dp: 0, warn: 75, alarm: 90, source: "model" },
    { id: "invT", label: "Inverter heatsink", unit: "°C", dp: 1, warn: 62, alarm: 70, source: "model" },
    { id: "s3", label: "String 3 current", unit: "A", dp: 2, source: "model" },
  ],
  scenarios: [soiling, stringFault, derate],
};
