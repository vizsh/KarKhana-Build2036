/* Accuracy evaluation of the diagnosis engine.
   Run: npx tsx scripts/eval-accuracy.ts      (writes public/data/eval.json for the /validation page) */
import { readFileSync, writeFileSync } from "node:fs";
import { analyze } from "../lib/engine/analyze";
import { NORMAL, simulateAxis, simulateSpindle, type SimParams } from "../lib/engine/sim";
import { amplitudeSpectrum, amplitudeNear, bandpass, bearingFrequencies, envelope, noiseFloor } from "../lib/engine/dsp";
import { simulateShift } from "../lib/engine/shift";

type Cls = "healthy" | "bearing" | "backlash";
const CLASSES: Cls[] = ["healthy", "bearing", "backlash"];
const label = (fault: string) => (/bearing/i.test(fault) ? "bearing" : /backlash/i.test(fault) ? "backlash" : /imbalance/i.test(fault) ? "imbalance" : "other");

function suite(name: string, opts: { feedVar: boolean; backlashVar: boolean }, N = 60) {
  let s = 12345;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const U = (a: number, b: number) => a + (b - a) * rnd();
  const conf: Record<Cls, Record<string, number>> = { healthy: {}, bearing: {}, backlash: {} };
  let ms = 0;
  for (const cls of CLASSES) {
    for (let i = 0; i < N; i++) {
      const p: SimParams = {
        ...NORMAL,
        seed: 1000 + i * 7 + (cls === "bearing" ? 1 : cls === "backlash" ? 2 : 0),
        load: U(0.35, 0.75),
        feed: opts.feedVar ? U(2400, 3600) : 3000,
        bearingWear: cls === "bearing" ? U(0.3, 1) : U(0, 0.06),
        backlashUm: cls === "backlash" ? U(28, 80) : opts.backlashVar ? U(4, 8) : 6,
      };
      const t0 = performance.now();
      const a = analyze(p, simulateSpindle(p), simulateAxis(p));
      ms += performance.now() - t0;
      const pred = a.tag === "ok" ? "healthy" : label(a.hypotheses[0].fault);
      conf[cls][pred] = (conf[cls][pred] ?? 0) + 1;
    }
  }
  const correct = CLASSES.reduce((acc, c) => acc + (conf[c][c] ?? 0), 0);
  const res = { name, runs: N * 3, correct, accuracy: correct / (N * 3), falseAlarms: N - (conf.healthy.healthy ?? 0), missed: (conf.bearing.healthy ?? 0) + (conf.backlash.healthy ?? 0), confusion: conf, msPerRun: ms / (N * 3) };
  console.log(name, JSON.stringify(res));
  return res;
}

const suites = [
  suite("Matched speed, load range and feed", { feedVar: false, backlashVar: false }),
  suite("Feed varied ±20%", { feedVar: true, backlashVar: false }),
  suite("Stricter: healthy backlash drifts 4–8 µm", { feedVar: false, backlashVar: true }),
];

// earliest detection: share of seeds flagged as bearing at each wear level
const sweep: { wear: number; detected: number; of: number }[] = [];
for (let w = 0; w <= 0.5001; w += 0.05) {
  let hit = 0;
  for (let s = 0; s < 20; s++) {
    const p = { ...NORMAL, bearingWear: w, seed: 5000 + s };
    const a = analyze(p, simulateSpindle(p), simulateAxis(p));
    if (a.tag !== "ok" && /bearing/i.test(a.hypotheses[0].fault)) hit++;
  }
  sweep.push({ wear: +w.toFixed(2), detected: hit, of: 20 });
}
const early = (() => {
  const p = { ...NORMAL, bearingWear: 0.1 };
  const a = analyze(p, simulateSpindle(p), simulateAxis(p));
  return { wear: 0.1, tag: a.tag, strength: a.hypotheses[0].strength, zEnvelope: a.z.bpfoEnv, zKurtosis: a.z.kurtosis, zRms: a.z.rms };
})();

// real data: CWRU windows, envelope peak at BPFO over the noise floor
const cwru = ["cwru-normal-0hp", "cwru-or007-0hp"].map((f) => {
  const rec = JSON.parse(readFileSync(`public/data/${f}.json`, "utf8"));
  const bf = bearingFrequencies(rec.rpm / 60, rec.bearing.n, rec.bearing.d_in, rec.bearing.D_in, 0);
  const W = 4096, ratios: number[] = [];
  for (let o = 0; o + W <= rec.samples.length; o += W / 2) {
    const x = rec.samples.slice(o, o + W);
    const env = envelope(bandpass(x, rec.fs, 2000, 5000));
    const m = env.reduce((s: number, v: number) => s + v, 0) / env.length;
    const sp = amplitudeSpectrum(Array.from(env, (v) => v - m), rec.fs);
    ratios.push(+(amplitudeNear(sp, bf.bpfo, 3).amp / noiseFloor(sp, 20, 400)).toFixed(2));
  }
  return { file: f, condition: rec.condition, bpfo: +bf.bpfo.toFixed(1), ratios };
});
console.log("cwru", JSON.stringify(cwru));

const oee = simulateShift("normal", 6).machines.map((m) => ({ id: m.id, name: m.name, agreement: +m.agreement.toFixed(4) }));

writeFileSync("public/data/eval.json", JSON.stringify({ generatedAt: new Date().toISOString().slice(0, 10), command: "npx tsx scripts/eval-accuracy.ts", suites, sweep, early, cwru, cwruThreshold: 6, oee }, null, 1));
console.log("wrote public/data/eval.json");
// CI guard: fail if accuracy regresses below the published figures
if (process.argv.includes("--check")) {
  const fails: string[] = [];
  if (suites[0].accuracy < 0.97) fails.push(`matched accuracy ${suites[0].accuracy}`);
  if (suites[0].missed > 0) fails.push(`${suites[0].missed} faults missed`);
  const [h, f] = cwru;
  if (Math.max(...h.ratios) >= 6 || Math.min(...f.ratios) < 6) fails.push("CWRU windows no longer separate at 6×");
  if (fails.length) {
    console.error("ACCURACY CHECK FAILED:", fails.join("; "));
    process.exit(1);
  }
  console.log("accuracy check passed");
}
