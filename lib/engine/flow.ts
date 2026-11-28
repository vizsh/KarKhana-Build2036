import { mulberry32 } from "./sim";

/*
  Production-line model for the demo plant: a serial line of stations with buffers between
  them, random cycle times, and random breakdowns. Time-stepped at one second, seeded, so the
  same inputs always give the same run. Synthetic: the stations and times are a plausible job
  shop routing, not measurements.
*/

export type StationIn = {
  id: string;
  name: string;
  machineId?: string;
  cycleMin: number; // mean cycle time, minutes
  cv: number; // coefficient of variation of cycle time
  bufferBefore: number; // capacity of the buffer feeding this station (ignored for the first)
  mtbfH: number; // mean operating hours between failures
  mttrMin: number; // mean repair minutes
};

export type FlowIn = {
  stations: StationIn[];
  hours: number;
  seed: number;
  /** a forced outage: station id, start hour, duration hours */
  outage?: { stationId: string; atH: number; forH: number } | null;
};

export type StationStats = { id: string; busy: number; starved: number; blocked: number; down: number; done: number };
export type Snapshot = { t: number; buffers: number[]; state: ("busy" | "starved" | "blocked" | "down")[]; out: number };
export type FlowOut = { stats: StationStats[]; throughputPerH: number; out: number; wipAvg: number; snaps: Snapshot[]; bottleneck: string };

const SNAP_EVERY = 30; // seconds

export function simulateLine(p: FlowIn): FlowOut {
  const rnd = mulberry32(p.seed);
  const normal = () => {
    // Box-Muller
    const u = Math.max(1e-9, rnd());
    const v = rnd();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  const expo = (mean: number) => -Math.log(Math.max(1e-9, 1 - rnd())) * mean;
  const n = p.stations.length;
  const T = Math.round(p.hours * 3600);
  const cycle = (s: StationIn) => Math.max(1, Math.round(Math.max(s.cycleMin * 60 * 0.3, s.cycleMin * 60 * (1 + s.cv * normal()))));

  const busyLeft = new Array(n).fill(0);
  const holding = new Array(n).fill(false);
  const downLeft = new Array(n).fill(0);
  const opTime = new Array(n).fill(0);
  const nextFail = p.stations.map((s) => expo(s.mtbfH * 3600));
  const buf = new Array(n).fill(0); // buf[i] feeds station i; buf[0] unused (infinite raw stock)
  const stats: StationStats[] = p.stations.map((s) => ({ id: s.id, busy: 0, starved: 0, blocked: 0, down: 0, done: 0 }));
  const state: Snapshot["state"] = new Array(n).fill("starved");
  const snaps: Snapshot[] = [];
  const outIdx = p.outage ? p.stations.findIndex((s) => s.id === p.outage!.stationId) : -1;
  const o0 = p.outage ? p.outage.atH * 3600 : 0;
  const o1 = p.outage ? o0 + p.outage.forH * 3600 : 0;
  let out = 0;
  let wipAcc = 0;

  for (let t = 0; t < T; t++) {
    // downstream first, so a part can move into space freed this second
    for (let i = n - 1; i >= 0; i--) {
      const s = p.stations[i];
      if (i === outIdx && t >= o0 && t < o1) {
        state[i] = "down";
        stats[i].down++;
        continue;
      }
      if (downLeft[i] > 0) {
        downLeft[i]--;
        state[i] = "down";
        stats[i].down++;
        continue;
      }
      if (holding[i]) {
        if (i === n - 1) {
          out++;
          holding[i] = false;
        } else if (buf[i + 1] < p.stations[i + 1].bufferBefore) {
          buf[i + 1]++;
          holding[i] = false;
        } else {
          state[i] = "blocked";
          stats[i].blocked++;
          continue;
        }
      }
      if (busyLeft[i] === 0) {
        if (i === 0 || buf[i] > 0) {
          if (i > 0) buf[i]--;
          busyLeft[i] = cycle(s);
        } else {
          state[i] = "starved";
          stats[i].starved++;
          continue;
        }
      }
      busyLeft[i]--;
      opTime[i]++;
      state[i] = "busy";
      stats[i].busy++;
      if (busyLeft[i] === 0) {
        holding[i] = true;
        stats[i].done++;
      }
      if (opTime[i] >= nextFail[i]) {
        downLeft[i] = Math.max(60, Math.round(expo(s.mttrMin * 60)));
        nextFail[i] = opTime[i] + expo(s.mtbfH * 3600);
      }
    }
    let wip = 0;
    for (let i = 1; i < n; i++) wip += buf[i];
    for (let i = 0; i < n; i++) if (holding[i] || busyLeft[i] > 0) wip++;
    wipAcc += wip;
    if (t % SNAP_EVERY === 0) snaps.push({ t, buffers: buf.slice(), state: state.slice(), out });
  }

  const norm = stats.map((s) => ({ ...s, busy: s.busy / T, starved: s.starved / T, blocked: s.blocked / T, down: s.down / T }));
  // active-period heuristic: the station least often waiting on its neighbours
  const bottleneck = norm.reduce((a, b) => (b.busy + b.down > a.busy + a.down ? b : a)).id;
  return { stats: norm, throughputPerH: out / p.hours, out, wipAvg: wipAcc / T, snaps, bottleneck };
}

/** Confirm the bottleneck by experiment: speed each station up by `gain` and rerun. */
export function speedupGains(p: FlowIn, gain = 0.1) {
  const base = simulateLine({ ...p, outage: null }).out;
  return p.stations.map((s, i) => {
    const stations = p.stations.map((x, j) => (j === i ? { ...x, cycleMin: x.cycleMin * (1 - gain) } : x));
    const r = simulateLine({ ...p, stations, outage: null });
    return { id: s.id, extraPerH: (r.out - base) / p.hours };
  });
}

export const DEFAULT_LINE: StationIn[] = [
  { id: "turn", name: "Turning", machineId: "lathe-05", cycleMin: 3.1, cv: 0.12, bufferBefore: 0, mtbfH: 60, mttrMin: 25 },
  { id: "drill", name: "Drill and tap", machineId: "cnc-02", cycleMin: 2.7, cv: 0.1, bufferBefore: 8, mtbfH: 80, mttrMin: 20 },
  { id: "mill", name: "Face mill", machineId: "cnc-04", cycleMin: 3.5, cv: 0.08, bufferBefore: 8, mtbfH: 45, mttrMin: 40 },
  { id: "deburr", name: "Deburr", cycleMin: 2.2, cv: 0.3, bufferBefore: 6, mtbfH: 400, mttrMin: 10 },
  { id: "inspect", name: "Inspect", cycleMin: 1.6, cv: 0.25, bufferBefore: 6, mtbfH: 400, mttrMin: 10 },
];
