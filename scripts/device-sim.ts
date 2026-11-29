/*
  Virtual edge node. Posts real CWRU bearing recordings (and a synthetic current and temperature)
  in exactly the format the ESP32 firmware uses, so the whole server path can be shown and tested
  without hardware.

  With a device key (create one in Machines & devices), it drives the real pipeline:
    npx tsx scripts/device-sim.ts --url http://localhost:3000 --key kk_live_... --scenario degrade
      scenario steady   healthy bearing throughout
      scenario degrade  healthy for --healthy windows (default 36, enough to learn the baseline),
                        then the outer-race fault blends in over --ramp windows (default 20)
      scenario fault    faulty bearing throughout
  Without a key, it posts single windows to the open demo endpoint /api/telemetry (Live console
  only; tags and alerts do not move):
    npx tsx scripts/device-sim.ts --url http://localhost:3000 --source cwru-fault

  Packets are labelled as coming from this script, so they are never mistaken for a real machine.
*/
import { readFileSync } from "node:fs";

const arg = (k: string, d: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const url = arg("url", "http://localhost:3000").replace(/\/$/, "");
const key = arg("key", "");
const scenario = arg("scenario", "degrade");
const every = Number(arg("every", "2"));
const count = Number(arg("count", "0"));
const healthyN = Number(arg("healthy", "36"));
const rampN = Number(arg("ramp", "20"));
const machine = arg("machine", "cnc-04");
const source = arg("source", "cwru-fault");

const healthy = JSON.parse(readFileSync("public/data/cwru-normal-0hp.json", "utf8"));
const faulty = JSON.parse(readFileSync("public/data/cwru-or007-0hp.json", "utf8"));
const W = 4096;
const slice = (rec: { samples: number[] }, k: number) => {
  const max = rec.samples.length - W;
  const o = (k * 1531) % Math.max(1, max);
  return rec.samples.slice(o, o + W);
};

/** fault fraction for window k */
function blend(k: number) {
  if (scenario === "steady") return 0;
  if (scenario === "fault") return 1;
  if (k < healthyN) return 0;
  return Math.min(1, (k - healthyN + 1) / rampN);
}

function current(k: number, ratedA = 24.5) {
  // a machine that cuts most of the time with short idle gaps; 50 Hz sine plus a little noise
  const cutting = k % 9 !== 8;
  const irms = cutting ? ratedA * (0.55 + 0.05 * Math.sin(k)) : ratedA * 0.15;
  return Array.from({ length: 2048 }, (_, i) => Math.SQRT2 * irms * Math.sin((2 * Math.PI * 50 * i) / 2000) + (Math.random() - 0.5) * 0.3);
}

let k = 0;
async function tick() {
  const a = blend(k);
  const h = slice(healthy, k), f = slice(faulty, k);
  const vib = h.map((v: number, i: number) => (1 - a) * v + a * f[i]);
  const tempC = 34 + 32 * a + Math.random() * 0.5;
  try {
    if (key) {
      const body = {
        packets: [
          { channel: "vib_x", unit: "g", fs: healthy.fs, samples: vib, rpm: healthy.rpm, bearing: { n: healthy.bearing.n, d: healthy.bearing.d_in, D: healthy.bearing.D_in, contactDeg: 0 } },
          { channel: "current", unit: "A", fs: 2000, samples: current(k) },
          { channel: "temp", unit: "C", fs: 1, samples: Array.from({ length: 64 }, () => tempC) },
        ],
        health: { firmware: "device-sim-2.0", rssi: -55, heapFree: 180000, uptimeS: k * every, intervalS: every },
      };
      const r = await fetch(`${url}/api/v1/ingest`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${key}` }, body: JSON.stringify(body) });
      const j = await r.json();
      const v = j.results?.find((x: { channel: string }) => x.channel === "vib_x");
      console.log(`#${String(k).padStart(3)} ${r.status} fault ${(a * 100).toFixed(0).padStart(3)}% · env ${v?.envRatio ?? "?"}× · ${j.results?.find((x: { channel: string }) => x.channel === "current")?.state ?? "?"} · tag ${j.tag?.state ?? j.error} (${j.tag ? j.tag.strength?.toFixed?.(2) : ""}) baseline ${j.tag?.baseline ? `${j.tag.baseline.windows}/${j.tag.baseline.needed}` : ""}`);
    } else {
      const rec = source === "cwru-healthy" ? healthy : faulty;
      const body = { machineId: machine, channel: "vib_x", unit: "g", fs: rec.fs, samples: slice(rec, k), rpm: rec.rpm, bearing: { n: rec.bearing.n, d: rec.bearing.d_in, D: rec.bearing.D_in, contactDeg: 0 }, source: `device-sim:${source}` };
      const r = await fetch(`${url}/api/telemetry`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json();
      const d = j.summary?.defect;
      console.log(`#${k} ${r.status} ${rec.condition} · rms ${j.summary?.features?.rms?.toFixed(3)} g` + (d ? ` · BPFO ${d.bpfoHz.toFixed(1)} Hz at ${(d.bpfoEnv / d.floor).toFixed(1)}× floor` : ""));
    }
  } catch (e) {
    console.log(`#${k} failed: ${(e as Error).message}`);
  }
  k++;
  if (!count || k < count) setTimeout(tick, every * 1000);
}
console.log(key ? `scenario ${scenario}: posting batches to ${url}/api/v1/ingest every ${every}s` : `posting ${source} windows for ${machine} to ${url}/api/telemetry every ${every}s`);
void tick();
