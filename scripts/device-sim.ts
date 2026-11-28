/*
  Virtual edge node: posts real or simulated vibration windows to the plant API exactly as the
  ESP32 firmware does, so the Live console's device ingest can be shown without hardware.

    npx tsx scripts/device-sim.ts --url http://localhost:3000 --source cwru-fault --every 5
    sources: cwru-fault (CWRU file 130, outer race), cwru-healthy (file 97), sim (engine, wear 0.7)

  Packets are labelled as coming from this script (source field), so they are never mistaken for a
  real machine.
*/
import { readFileSync } from "node:fs";
import { DEGRADED, simulateSpindle } from "../lib/engine/sim";

const arg = (k: string, d: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const url = arg("url", "http://localhost:3000").replace(/\/$/, "");
const machine = arg("machine", "cnc-04");
const source = arg("source", "cwru-fault");
const every = Number(arg("every", "5"));
const count = Number(arg("count", "0"));

function window(k: number) {
  if (source === "sim") {
    const v = simulateSpindle({ ...DEGRADED, seed: 100 + k }, 4096);
    return { fs: v.fs, samples: Array.from(v.x), rpm: DEGRADED.rpm, bearing: { n: 18, d: 11.1, D: 92, contactDeg: 15 }, label: "simulated spindle, wear 0.72" };
  }
  const rec = JSON.parse(readFileSync(`public/data/${source === "cwru-healthy" ? "cwru-normal-0hp" : "cwru-or007-0hp"}.json`, "utf8"));
  const W = 4096, max = rec.samples.length - W, o = (k * 2048) % Math.max(1, max);
  return { fs: rec.fs, samples: rec.samples.slice(o, o + W), rpm: rec.rpm, bearing: { n: rec.bearing.n, d: rec.bearing.d_in, D: rec.bearing.D_in, contactDeg: rec.bearing.contact_deg }, label: rec.condition };
}

let k = 0;
async function tick() {
  const w = window(k);
  const body = { machineId: machine, channel: "vib_x", unit: "g", fs: w.fs, samples: w.samples, rpm: w.rpm, bearing: w.bearing, source: `device-sim:${source}` };
  try {
    const r = await fetch(`${url}/api/telemetry`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json();
    const d = j.summary?.defect;
    console.log(`#${k} ${r.status} ${w.label} · rms ${j.summary?.features?.rms?.toFixed(3)} g` + (d ? ` · BPFO ${d.bpfoHz.toFixed(1)} Hz at ${(d.bpfoEnv / d.floor).toFixed(1)}× floor` : ""));
  } catch (e) {
    console.log(`#${k} failed: ${(e as Error).message}`);
  }
  k++;
  if (!count || k < count) setTimeout(tick, every * 1000);
}
console.log(`posting ${source} windows for ${machine} to ${url}/api/telemetry every ${every}s`);
void tick();
