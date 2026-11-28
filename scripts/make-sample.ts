/*
  Generates public/data/sample-cnc04-vibration.csv from the CNC-04 simulation (degraded scenario).
  Schema (documented in README and the Import workspace):
    time_s      seconds since the start of the recording (9 decimals; recording began 2026-11-27 06:45:00 UTC)
    vib_x_g     spindle housing radial acceleration, g
    vib_y_g     spindle housing tangential acceleration, g
    motor_amp   spindle drive phase current, A
    temp_brg_c  bearing housing temperature, °C (1 Hz, forward-filled)
    rpm         spindle speed
  Three vib_x cells are blank and one timestamp is duplicated on purpose, so the validator has
  something real to report. Run: npx tsx scripts/make-sample.ts
*/
import { writeFileSync } from "node:fs";
import { DEGRADED, simulateSpindle } from "../lib/engine/sim";

const fs = 12800;
const seconds = 1;
const v = simulateSpindle({ ...DEGRADED, seed: 21 }, fs * seconds);
const lines = ["time_s,vib_x_g,vib_y_g,motor_amp,temp_brg_c,rpm"];
for (let i = 0; i < v.x.length; i++) {
  const ts = (i / fs).toFixed(9);
  const x = i === 1200 || i === 5400 || i === 9100 ? "" : v.x[i].toFixed(5);
  lines.push(`${ts},${x},${v.y[i].toFixed(5)},${v.current[i].toFixed(3)},${v.tempC.toFixed(1)},${DEGRADED.rpm}`);
  if (i === 7000) lines.push(`${ts},${v.x[i].toFixed(5)},${v.y[i].toFixed(5)},${v.current[i].toFixed(3)},${v.tempC.toFixed(1)},${DEGRADED.rpm}`);
}
writeFileSync("public/data/sample-cnc04-vibration.csv", lines.join("\n") + "\n");
console.log("rows", lines.length - 1);
