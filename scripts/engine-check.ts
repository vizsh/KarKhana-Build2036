/* Engine sanity checks. Run: npx tsx scripts/engine-check.ts */
import assert from "node:assert/strict";
import { amplitudeNear, amplitudeSpectrum, bearingFrequencies, timeFeatures } from "../lib/engine/dsp";
import { analyze } from "../lib/engine/analyze";
import { DEGRADED, NORMAL, simulateAxis, simulateSpindle } from "../lib/engine/sim";
import { wearTrend } from "../lib/engine/trend";
import { alarmLevel, timeToAlarm } from "../lib/engine/prognosis";
import { resampleUniform } from "../lib/phone";
import { simulateLine, speedupGains, DEFAULT_LINE } from "../lib/engine/flow";
import { TWINS } from "../lib/twins/registry";
import { simulateShift } from "../lib/engine/shift";

// 1. FFT: a 120 Hz sine of amplitude 0.5 sampled at 12.8 kHz
const fs = 12800;
const N = 16384;
const x = Array.from({ length: N }, (_, i) => 0.5 * Math.sin((2 * Math.PI * 120 * i) / fs));
const spec = amplitudeSpectrum(x, fs);
const pk = amplitudeNear(spec, 120, 2);
assert.ok(Math.abs(pk.freq - 120) < spec.df, `peak at ${pk.freq}`);
assert.ok(Math.abs(pk.amp - 0.5) < 0.03, `amplitude ${pk.amp}`);
console.log("FFT ok:", pk.freq.toFixed(2), "Hz", pk.amp.toFixed(4));

// 2. RMS of a sine = A / sqrt(2); kurtosis of a sine = 1.5
const tf = timeFeatures(x);
assert.ok(Math.abs(tf.rms - 0.5 / Math.SQRT2) < 1e-3);
assert.ok(Math.abs(tf.kurtosis - 1.5) < 0.01);
console.log("features ok: rms", tf.rms.toFixed(4), "kurtosis", tf.kurtosis.toFixed(3));

// 3. CWRU 6205 BPFO at 1797 rpm should be ~107.4 Hz (published value 3.585 x fr)
const bf = bearingFrequencies(1797 / 60, 9, 0.3126, 1.537, 0);
assert.ok(Math.abs(bf.bpfo - 107.4) < 0.5, `bpfo ${bf.bpfo}`);
console.log("BPFO ok:", bf.bpfo.toFixed(2), "Hz");

// 4. Scenario: normal vs degraded
for (const [name, p] of [["normal", NORMAL], ["degraded", DEGRADED]] as const) {
  const t0 = performance.now();
  const a = analyze(p, simulateSpindle(p), simulateAxis(p));
  const ms = performance.now() - t0;
  console.log(
    `\n${name} (${ms.toFixed(0)} ms) tag=${a.tag} state=${a.state} quality=${a.quality.verdict}`,
    `\n  bpfoEnv ${a.sf.bpfoEnv.toFixed(4)} z=${a.z.bpfoEnv.toFixed(1)}  kurt ${a.sf.kurtosis.toFixed(2)} z=${a.z.kurtosis.toFixed(1)}  rms ${a.sf.rms.toFixed(3)}`,
    `\n  lostMotion ${a.af.lostMotionUm.toFixed(1)} um z=${a.z.lostMotionUm.toFixed(1)}  revVib ${a.af.reversalVibG.toFixed(3)}`,
  );
  for (const h of a.hypotheses) console.log(`  ${h.strength.toFixed(2)} ${h.confidence.padEnd(6)} ${h.fault}`);
  if (name === "normal") assert.equal(a.tag, "ok");
  else assert.notEqual(a.tag, "ok");
}
console.log("\nall checks passed");

// 5. Experimental time-to-alarm: no trend when healthy, an ordered band when degraded
{
  const none = timeToAlarm(wearTrend(NORMAL), alarmLevel(NORMAL));
  assert.equal(none.kind, "none");
  const deg = timeToAlarm(wearTrend(DEGRADED), alarmLevel(DEGRADED));
  assert.equal(deg.kind, "trend");
  if (deg.kind === "trend") {
    assert.ok(deg.lo <= deg.daysLeft && deg.daysLeft <= deg.hi, "band contains the central estimate");
    assert.ok(deg.hi > deg.lo, "band has width");
    console.log(`time to alarm (degraded): ${deg.lo.toFixed(1)} to ${deg.hi.toFixed(1)} days, R2 ${deg.r2.toFixed(2)}`);
  }
}

// 6. Phone resampling: jittered 60 Hz samples come back at about 60 Hz
{
  let t = 0;
  const raw = Array.from({ length: 600 }, (_, i) => {
    t += 1000 / 60 + 3 * Math.sin(i);
    return { t, x: Math.sin((2 * Math.PI * 5 * t) / 1000), y: 0, z: 0 };
  });
  const r = resampleUniform(raw);
  assert.ok(Math.abs(r.fs - 60) < 1, `fs ${r.fs}`);
  console.log(`phone resample ok: ${r.fs.toFixed(1)} Hz, jitter ${r.jitterMs.toFixed(1)} ms`);
}

console.log("prognosis and phone checks passed");

// 7. Line model: the mill is the constraint, and an outage there costs output
{

  const base = simulateLine({ stations: DEFAULT_LINE, hours: 96, seed: 3 });
  const hit = simulateLine({ stations: DEFAULT_LINE, hours: 96, seed: 3, outage: { stationId: "mill", atH: 10, forH: 30 } });
  const g = speedupGains({ stations: DEFAULT_LINE, hours: 96, seed: 3 });
  const bn = g.reduce((a, b) => (b.extraPerH > a.extraPerH ? b : a));
  assert.equal(bn.id, "mill");
  assert.ok(hit.out < base.out, "outage loses parts");
  assert.ok(base.throughputPerH > 14 && base.throughputPerH < 20, `throughput ${base.throughputPerH}`);
  console.log(`line ok: ${base.throughputPerH.toFixed(1)}/h, bottleneck ${bn.id} (+${bn.extraPerH.toFixed(2)}/h), outage loses ${base.out - hit.out}`);
}

// 8. Twin scenarios: every scenario starts normal, ends repaired, and its fault is worse than its baseline
{

  for (const t of TWINS)
    for (const s of t.scenarios) {
      const a = s.frame(0.02);
      const f = s.frame((s.stages.find((m) => m.stage === "fault")!.at + s.stages.find((m) => m.stage === "recovery")!.at) / 2);
      const z = s.frame(0.97);
      assert.equal(a.stage, "normal", `${s.id} starts normal`);
      assert.equal(z.stage, "recovery", `${s.id} ends repaired`);
      const sev = f.faults.reduce((m, x) => Math.max(m, x.severity), 0);
      assert.ok(sev > 0.3, `${t.id}/${s.id} fault severity ${sev}`);
    }
  console.log(`twins ok: ${TWINS.length} machines, ${TWINS.reduce((n, t) => n + t.scenarios.length, 0)} scenarios`);
}

// 9. Shift model: OEE in a plausible range, the classifier agrees with truth, staggering lowers the peak, CNC-04 degrades
{
  const n = simulateShift("normal", 0);
  const d = simulateShift("degraded", 0);
  const s = simulateShift("degraded", 6);
  for (const m of n.machines) {
    assert.ok(m.oee.oee > 0.3 && m.oee.oee < 0.95, `${m.id} OEE ${m.oee.oee}`);
    assert.ok(m.agreement > 0.85, `${m.id} agreement ${m.agreement}`);
  }
  const c4n = n.machines.find((m) => m.id === "cnc-04")!.oee.oee;
  const c4d = d.machines.find((m) => m.id === "cnc-04")!.oee.oee;
  assert.ok(c4d < c4n - 0.1, `CNC-04 OEE should fall when degraded (${c4n} -> ${c4d})`);
  assert.ok(s.peakKVA < d.peakKVA - 3, `stagger lowers the peak (${d.peakKVA} -> ${s.peakKVA})`);
  console.log(`shift ok: CNC-04 OEE ${c4n.toFixed(2)} -> ${c4d.toFixed(2)}, peak ${d.peakKVA.toFixed(1)} -> ${s.peakKVA.toFixed(1)} kVA with a 6 min stagger`);
}
