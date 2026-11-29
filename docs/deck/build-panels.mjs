// Renders the content panels for the deck (2820 x 1320 px = 9.4 x 4.4 in at 300 dpi).
import { readFileSync, mkdirSync } from "node:fs";
import { chromium } from "../../node_modules/playwright/index.mjs";
import { DIAGRAMS } from "../report/build/diagrams.mjs";

mkdirSync("panels", { recursive: true });
const FONTS = readFileSync("../film-pitch/fonts.css", "utf8");
const img = (n) => "data:image/jpeg;base64," + readFileSync(`../report/img/${n}.jpg`).toString("base64");
const svg = (id) => DIAGRAMS[id]();

const CSS = `${FONTS}
*{box-sizing:border-box;margin:0;padding:0}
body{width:2820px;height:1320px;overflow:hidden;background:#fff;font-family:Geist,sans-serif;color:#1b2023;font-size:44px;line-height:1.28}
.row{display:flex;gap:44px}.col{display:flex;flex-direction:column;gap:36px}.col>*{min-height:0}.row>*{min-width:0}
.card{min-height:0;overflow:hidden;background:#f6f4ee;border:2px solid #e4dfd2;border-radius:26px;padding:34px 38px}
.dark{background:#15191b;color:#eef0ec;border:none}
.dark b{color:#fff}
.k{font-family:'Geist Mono',monospace;font-size:34px;letter-spacing:4px;text-transform:uppercase;color:#b8923f;font-weight:600}
.dark .k{color:#e0c27e}
.red{color:#d8261c}.brass{color:#b8923f}.green{color:#2f8a57}.mute{color:#5f6664}
.h{font-size:54px;font-weight:700;letter-spacing:-.6px;line-height:1.12}
.big{font-family:'Barlow Condensed',sans-serif;font-weight:700;line-height:.95}
.src{font-family:'Geist Mono',monospace;font-size:30px;color:#7a807e}
ul{padding-left:46px}li{margin-bottom:12px}li::marker{color:#b8923f}
table{border-collapse:separate;border-spacing:0;width:100%;font-size:38px;border:2px solid #e4dfd2;border-radius:20px;overflow:hidden}
th{background:#1d2326;color:#f1efe8;font-family:'Geist Mono',monospace;font-size:30px;letter-spacing:1.5px;text-transform:uppercase;text-align:left;padding:16px 20px;font-weight:600}
td{padding:11px 18px;border-top:2px solid #ece7da;vertical-align:top;line-height:1.24}
tr:nth-child(even) td{background:#faf8f3}
.chip{display:inline-block;border-radius:999px;padding:8px 24px;font-family:'Geist Mono',monospace;font-size:32px;font-weight:600}
.svgbox{flex-shrink:0}.svgbox svg{width:100%;height:auto;display:block}
.shot{border-radius:20px;overflow:hidden;border:2px solid #1f2427;background:#0e1112}
.shot img{width:100%;height:100%;object-fit:cover;object-position:top;display:block}
.cap{font-size:34px;line-height:1.2;margin-top:10px}
.num{font-family:'Geist Mono',monospace}
`;
const page = (body) => `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>${body}</body></html>`;
const stat = (v, l, s, color = "#e0c27e") => `<div class="card dark" style="padding:26px 30px"><div class="big" style="font-size:104px;color:${color}">${v}</div><div style="font-size:36px;margin-top:8px;line-height:1.2">${l}</div><div class="src" style="color:#8d9592;margin-top:8px">${s}</div></div>`;

const P = {};

/* 2. Problem */
P.problem = page(`<div class="row" style="height:1320px">
 <div class="col" style="width:820px">
  <div class="card dark" style="flex:1"><div class="k">The problem, in one machine</div>
   <div class="h" style="margin-top:18px;font-size:58px">A small Indian CNC shop cannot see a failure coming, cannot tell what is failing, and cannot price acting early.</div>
   <div style="margin-top:22px;font-size:40px;color:#c8cdca">CNC-04's spindle bearing spalls, rings at <b>795 Hz</b> for weeks, nobody hears it, then it seizes on a Tuesday.</div>
   <div style="display:grid;grid-template-columns:1fr 1.25fr;gap:28px;margin-top:26px"><div><div class="big" style="font-size:80px;color:#5fbf86">₹24,000</div><div style="font-size:32px">planned, Sunday</div></div><div><div class="big" style="font-size:80px;color:#ff7a5c">₹1,53,900</div><div style="font-size:32px">breakdown: 30 h down, express part, penalty</div></div></div>
  </div>
  <div class="card" style="padding:26px 32px"><div class="k">Karkhana AI, the prototype</div><div style="font-size:39px;margin-top:10px">Clip-on sensors + an engine that explains the fault with evidence, prices repair vs breakdown in rupees and asks the owner to approve on a phone, in Hindi or English.</div></div>
 </div>
 <div class="col" style="width:1040px"><div class="k">India: the scale of the blind spot</div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:26px">
   ${stat("35.4%", "of India's manufacturing output comes from MSMEs", "PIB 2026")}
   ${stat("48.58%", "of India's exports come from MSMEs", "PIB 2026")}
   ${stat("8.7 cr", "enterprises on Udyam; 2.50 cr manufacturing jobs", "PIB · Udyam")}
   ${stat("75%", "of factories have fewer than 5 paid workers (US: 38%)", "Swarajya")}
   ${stat("88%", "of Indian industrial firms face an unplanned outage every month (global 69%)", "ABB survey", "#ff7a5c")}
   ${stat("~15%", "of Indian MSMEs use AI, vs 35–40% in China, Germany, US", "AIM")}
  </div></div>
 <div class="col" style="flex:1">
  <div class="card" style="padding:26px 32px"><div class="k">Root causes</div><ul style="margin-top:12px;font-size:38px">
   <li><b>No data:</b> 10–20 year-old machines, no PLC, no baseline</li><li><b>No skills:</b> diagnosis by ear; no analyst on payroll</li>
   <li><b>No price:</b> breakdown cost never written down</li><li><b>Wrong tools:</b> enterprise PdM in USD; OEE counters only describe</li>
   <li><b>Process:</b> run-to-failure; spares after the failure; approvals on WhatsApp</li></ul></div>
  <div class="card dark" style="flex:1;padding:26px 32px"><div class="k">Why it matters for BUILD 2036</div><ul style="margin-top:12px;font-size:37px;color:#d7dbd8">
   <li>Big plants automate; the blind long tail falls further behind</li><li>EU CBAM definitive phase since 1 Jan 2026: buyers want CO₂ per part</li>
   <li>₹30 lakh crore MSME credit gap: no verifiable machine record</li><li>Auto components alone: ₹6.73 lakh crore (FY25)</li></ul></div>
 </div></div>`);

/* 3. Opportunity */
P.opportunity = page(`<div class="row" style="height:1320px">
 <div class="col" style="width:1580px;gap:26px">
  <table style="font-size:34px"><tr><th style="width:24%">What exists today</th><th style="width:30%">Strength</th><th>Gap for a small Indian shop</th></tr>
   <tr><td><b>Mistri + log book</b></td><td>Free, real craft</td><td class="red">No warning, no history, no rupee comparison</td></tr>
   <tr><td><b>Time-based PM</b></td><td>Simple discipline</td><td>Replaces good parts, misses early failures</td></tr>
   <tr><td><b>Vibration audits</b></td><td>Expert instruments</td><td>Snapshots every few months; faults start and finish between visits</td></tr>
   <tr><td><b>Enterprise PdM</b> (Senseye, Augury)</td><td>Deep analytics, fleets</td><td>Assume PLCs, historians, reliability engineers</td></tr>
   <tr><td><b>Sensor + SaaS</b> (Tractian-class)</td><td>Easy install</td><td>USD pricing (≈US$400 device + US$22/month); English-first</td></tr>
   <tr><td><b>OEE counters, IoT dashboards</b></td><td>Affordable</td><td>Describe only: no cause, no cost, no action</td></tr></table>
  <div class="card" style="flex:1;padding:24px 32px"><div class="k">The infrastructure to fix it already exists</div>
   <div style="display:grid;grid-template-columns:1fr 1fr;gap:22px 36px;margin-top:16px;font-size:36px;line-height:1.26">
    <div>▸ <b>Machines already expose signals:</b> motors and phase wires are already there; clip-on sensing needs no PLC</div>
    <div>▸ <b>Cheap parts, locally sold:</b> SCT-013 clamp ₹489, ESP32 ₹499, IEPE accelerometers from ₹9,500</div>
    <div>▸ <b>Owners already decide on phones:</b> approvals already run on WhatsApp</div>
    <div>▸ <b>Digital identity + schemes:</b> 8.7 cr Udyam IDs; ZED subsidy up to 80% for micro firms</div>
    <div>▸ <b>Proven science, open data:</b> envelope analysis is textbook; CWRU bearing data to validate</div>
    <div>▸ <b>Serverless cloud:</b> Vercel + Postgres scale from one shop to thousands at near-zero idle cost</div>
   </div></div>
 </div>
 <div class="col" style="flex:1">
  <div class="card dark" style="flex:1"><div class="k">Our approach · the USP</div>
   <div style="font-size:44px;margin-top:22px;display:flex;flex-direction:column;gap:34px;line-height:1.3">
    <div><b>1 · Actions, not dashboards.</b> Every alert ends in a costed recommendation</div>
    <div><b>2 · Evidence, not black boxes.</b> The signal that proves the fault, against this machine's own baseline, with alternatives</div>
    <div><b>3 · Rupees first.</b> Planned vs breakdown, with a sensitivity range</div>
    <div><b>4 · Human approves.</b> The owner tears the inspection-tag stub; nothing is bought or stopped otherwise</div>
    <div><b>5 · Built for India.</b> No PLC, ≈₹25,600 per machine, Hindi, phone-first, one clamp also gives OEE, energy and carbon</div>
   </div></div>
  <div class="card" style="padding:24px 32px"><div class="k">How it solves the problem</div><div style="font-size:37px;margin-top:8px">Sense → explain → price → approve → act → verify. The blind spot becomes a planned Sunday repair.</div></div>
 </div></div>`);

/* 4. Features */
const feats = [
  ["Plant floor 3D", "/floor", "Six machines with live tags, heat map, fly-through; spot the failing machine in seconds"],
  ["Digital twins", "/twins", "4 twins, 13 failure scenarios; x-ray, exploded, thermal; evidence lights the real part"],
  ["Signal workbench", "/signals", "FFT, envelope, spectrogram on sim, real CWRU, CSV or phone data; listen to the bearing"],
  ["Diagnosis + walkthrough", "/diagnosis", "Ranked hypotheses with z-scores, alternatives, limits, next check; 3D spectral waterfall"],
  ["Repair decision in ₹", "/maintenance", "Planned vs breakdown, sensitivity, supplier quotes, work order"],
  ["Owner phone", "/owner", "Approve, defer or reject in Hindi or English; synced to every device"],
  ["OEE from one clamp", "/oee", "Availability × performance × quality from current alone; six big losses"],
  ["Energy + demand guard", "/energy", "Leaks, idle running, peak kVA forecast; staggered restarts"],
  ["Carbon per part", "/carbon", "Scope 2 CO₂e per bracket; sealed JSON/CSV for buyers and CBAM"],
  ["Machine health record", "/record", "Consent-based record sealed with SHA-256; lenders verify by upload"],
  ["Live ingest + console", "/live", "Any ESP32 or logger posts to /api/telemetry; server runs the DSP"],
  ["Agents, andon, film", "/andon", "Scripted agents narrate engine output; shop-floor TV; self-running film in EN/हिं"],
];
P.features = page(`<div style="display:grid;grid-template-columns:repeat(4,1fr);grid-template-rows:repeat(3,1fr);gap:30px;height:1320px">
 ${feats.map(([t, r, d], i) => `<div class="card ${i % 5 === 0 ? "dark" : ""}" style="padding:28px 32px;display:flex;flex-direction:column"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:20px"><div class="h" style="font-size:47px">${t}</div><span class="num" style="font-size:30px;color:#b8923f">${String(i + 1).padStart(2, "0")}</span></div><div style="font-size:37px;margin-top:12px;flex:1">${d}</div><div class="num" style="font-size:30px;color:${i % 5 === 0 ? "#e0c27e" : "#7a807e"}">${r}</div></div>`).join("")}
</div>`);

/* 5. Process flow */
P.flow = page(`<div class="row" style="height:1320px;gap:36px">
 <div class="col" style="width:1280px;gap:20px"><div class="k">Closed loop with a human at the centre</div><div class="card svgbox" style="padding:10px;background:#fdfcf8">${svg("loop")}</div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;flex:1">${[["Supervisor", "Which machine, why, and what to do before it costs a delivery"], ["Owner", "Approves the spend in ₹ on a phone, in Hindi or English"], ["Mistri", "Gets the work order, the part and the next check"], ["Lender / buyer", "Verifies the SHA-256 sealed machine record"]].map(([a, b], i) => `<div class="card ${i === 1 ? "dark" : ""}" style="padding:22px 28px"><b style="font-size:46px">${a}</b><div style="font-size:40px;margin-top:10px">${b}</div></div>`).join("")}</div></div>
 <div class="col" style="flex:1;gap:20px"><div class="k">Use case: one incident across four roles</div><div class="card svgbox" style="padding:10px;background:#fdfcf8">${svg("swim")}</div>
  <div class="card dark" style="flex:1;padding:24px 30px"><div class="k">What happens, in time</div><div style="display:grid;grid-template-columns:auto 1fr;gap:22px 28px;margin-top:18px;font-size:40px"><span class="num" style="color:#e0c27e">1.28 s</span><span>one vibration window captured and checked</span><span class="num" style="color:#e0c27e">145 ms</span><span>features, baseline, hypotheses, tag</span><span class="num" style="color:#e0c27e">≤ 2.5 s</span><span>tag and approval reach every device</span><span class="num" style="color:#e0c27e">Sunday</span><span>6 h planned repair, no production lost</span><span class="num" style="color:#e0c27e">after</span><span>outcome logged; new baseline learned</span></div></div></div>
</div>`);

/* 6. Wireframes + snapshots */
const shots = [["floor", "01 · Plant floor: CNC-04 hangs its own tag"], ["landing-02", "02 · X-ray twin: the spalling outer race"], ["diagnosis", "03 · Diagnosis with evidence and limits"], ["maintenance", "04 · Repair vs breakdown in rupees"], ["signals", "05 · Signal workbench (sim, CWRU, phone)"], ["oee", "06 · OEE from a current clamp"], ["energy-flow", "07 · Energy flow and demand guard"], ["andon", "08 · Andon board for the shop TV"]];
P.screens = page(`<div class="row" style="height:1320px;gap:32px">
 <div style="flex:1;display:grid;grid-template-columns:repeat(4,1fr);grid-template-rows:1fr 1fr;gap:26px">
  ${shots.map(([s, c]) => `<div style="display:flex;flex-direction:column"><div class="shot" style="flex:1"><img src="${img(s)}"></div><div class="cap"><b>${c}</b></div></div>`).join("")}
 </div>
 <div class="col" style="width:400px;gap:14px"><div class="shot" style="flex:1;border-radius:46px;border:10px solid #23292c"><img src="${img("owner")}"></div><div class="cap"><b>09 · Owner phone, हिंदी / EN</b></div></div>
</div>`);

/* 7. Architecture */
P.arch = page(`<div class="row" style="height:1320px;gap:36px">
 <div class="card svgbox" style="width:1930px;padding:6px;background:#fdfcf8;display:flex;align-items:center">${svg("architecture")}</div>
 <div class="col" style="flex:1;gap:22px">
  <div class="card dark" style="padding:26px 30px"><div class="k">Data path, step by step</div><ol style="padding-left:44px;margin-top:10px;font-size:35px;line-height:1.25">
   <li>Edge node windows 16,384 samples at 12.8 kHz, checks clipping and gaps</li><li>POST /api/telemetry (Zod-validated JSON)</li>
   <li>Server DSP: features, FFT peaks, envelope at BPFO/BPFI vs noise floor</li><li>Summary stored in Postgres (Neon) as telemetry:&lt;machine&gt;:&lt;channel&gt;</li>
   <li>Engine scores hypotheses vs 8-window baseline → tag</li><li>Decision engine prices repair vs breakdown</li>
   <li>Owner approves on phone; outbox → /api/sync; every device merges in ≤2.5 s</li><li>Repair outcome closes the loop and resets the baseline</li></ol></div>
  <div class="card" style="padding:24px 30px;flex:1"><div class="k">Design choices</div><ul style="margin-top:8px;font-size:35px">
   <li><b>Isomorphic engine</b>: same TypeScript in browser, server, tests</li><li><b>Deterministic</b>: seeded RNG, reproducible demos</li>
   <li><b>Local-first</b>: works offline, syncs later</li><li><b>No LLM in the loop</b>: every number auditable</li></ul></div>
 </div></div>`);

/* 8. Technologies */
const stack = [
  ["Edge hardware", ["IEPE accelerometer 100 mV/g, 12.8 kHz", "SCT-013 split-core clamps × 3", "K-type thermocouple, 1 Hz", "ESP32 edge node, Wi-Fi, offline buffer", "Phone accelerometer as free first sensor"]],
  ["Signal + AI engine", ["Radix-2 FFT, Hann, FIR band-pass", "Hilbert envelope, BPFO/BPFI geometry", "Robust z (median, MAD) per machine", "Hypothesis scoring + tag ladder", "Prognosis band, OEE classifier, line model"]],
  ["App + 3D", ["Next.js 16, React 19, TypeScript", "three.js, React Three Fiber, postprocessing", "GSAP, Lenis, Motion; Tailwind 4", "Web Audio, Web Speech (hi-IN), Web Crypto", "Tesseract.js OCR, Web Workers"]],
  ["Platform + data", ["Vercel serverless route handlers", "Postgres on Neon (or in-memory)", "Zod contracts, outbox + sync polling", "PVGIS, OpenStreetMap, CWRU data", "Playwright tests, engine + accuracy scripts"]],
];
P.tech = page(`<div class="col" style="height:1320px;gap:30px">
 <div class="row" style="gap:30px"><div class="card svgbox" style="width:1900px;padding:10px;background:#fdfcf8">${svg("chain")}</div>
  <div class="card dark" style="flex:1;padding:26px 30px"><div class="k">The physics, in one line</div><div style="font-size:39px;margin-top:12px">BPFO = (n/2)·fr·(1 − d/D·cos α)<br><span class="mute" style="color:#aab1ae">18 balls, 6,000 rpm →</span> <b style="color:#e0c27e">795 Hz</b></div><div style="font-size:35px;margin-top:14px;color:#c8cdca">At early wear the envelope z-score is <b>17.4</b> while overall RMS is still normal (<b>1.6</b>): the fault is visible before a handheld meter sees it.</div></div></div>
 <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:30px;flex:1">
  ${stack.map(([t, items], i) => `<div class="card ${i === 1 ? "dark" : ""}" style="padding:26px 30px"><div class="k">${t}</div><ul style="margin-top:10px;font-size:36px">${items.map((x) => `<li>${x}</li>`).join("")}</ul></div>`).join("")}
 </div></div>`);

/* 9. Cost */
P.cost = page(`<div class="row" style="height:1320px;gap:36px">
 <div class="col" style="width:1300px;gap:24px"><div class="k">Hardware per machine (Indian listings)</div>
  <table><tr><th>Item</th><th style="width:22%">₹</th></tr>
   <tr><td>IEPE accelerometer 100 mV/g (listings ₹9,500–₹27,000)</td><td class="num">16,500</td></tr>
   <tr><td>IEPE conditioner + 24-bit ADC board (estimate)</td><td class="num">4,000</td></tr>
   <tr><td>SCT-013-030 current clamps × 3 (₹489 each)</td><td class="num">1,467</td></tr>
   <tr><td>K-type thermocouple + amplifier (estimate)</td><td class="num">600</td></tr>
   <tr><td>ESP32-WROOM-32 edge node</td><td class="num">499</td></tr>
   <tr><td>DIN enclosure, 24 V supply, cables, mounts (estimate)</td><td class="num">2,500</td></tr>
   <tr><td><b>Total per machine</b> (top of every range: ₹36,066)</td><td class="num"><b>≈25,566</b></td></tr></table>
  <div class="card" style="flex:1;padding:24px 30px"><div class="k">Pilot budget · 20 CNCs, 3 shops, 90 days</div><div style="font-size:38px;margin-top:8px">Kits 20 × ₹30,000 = <b>₹6,00,000</b> · subscription 20 × ₹1,500 × 3 = <b>₹90,000</b> · <b>₹6.9 lakh total</b></div><div class="k" style="margin-top:20px">An 8-machine shop, year one</div><div style="font-size:38px;margin-top:8px">Pays ₹2,40,000 (kits) + ₹1,44,000 (subscription) = <b>₹3,84,000</b> for ≈ <b>₹8,20,576</b> of value. Lease-to-own: ₹2,400 per machine-month for 36 months, then ₹1,500.</div></div>
 </div>
 <div class="col" style="flex:1;gap:24px">
  <div class="row" style="gap:24px">${stat("₹30,000", "kit, one-time, installed", "or ₹2,400/mo lease-to-own")}${stat("₹1,500", "per machine per month", "diagnosis, OEE, energy, records")}</div>
  <div class="card dark" style="padding:26px 30px;flex:1"><div class="k">Customer return per machine-year</div>
   <div style="font-size:37px;margin-top:10px;line-height:1.45">Breakdown converted: 1 failure × 60% × ₹1,29,900 = <b>₹77,940</b><br>Leaks + idle: ₹1,57,572 ÷ 5 × 50% = <b>₹15,757</b> · Demand: <b>₹8,875</b><br>Value <b style="color:#e0c27e">₹1,02,572</b> vs cost ₹28,000 → <b style="color:#e0c27e">3.7× · kit pays back in 4.3 months</b></div></div>
  <div class="row" style="gap:24px">${stat("79%", "SaaS gross margin: ₹1,500 price vs ₹310 cost to serve", "cloud ₹60 · support ₹150 · warranty ₹100")}${stat("7.4×", "LTV / CAC; CAC payback 3.9 months", "5-yr, 15% churn, CAC ₹60k")}${stat("Y5", "EBITDA positive at 15,000 machines; ₹9 cr total funding need", "₹39.6 cr revenue · ₹27 cr ARR")}</div>
 </div></div>`);

/* 10. Performance */
P.perf = page(`<div class="row" style="height:1320px;gap:36px">
 <div class="col" style="width:1560px;gap:22px"><div class="card svgbox" style="padding:12px;background:#fdfcf8">${svg("evaluation")}</div>
  <div class="row" style="gap:22px">${stat("99.4%", "correct on 180 unseen runs (matched conditions)", "scripts/eval-accuracy.ts")}${stat("97.8%", "with feed varied ±20%", "false alarms 6.7%")}${stat("14/14", "real CWRU windows separated, ≈14× margin", "files 97 and 130")}</div>
  <div class="card" style="flex:1;padding:24px 30px"><div class="k">How the test was built</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:6px 40px;margin-top:8px;font-size:36px"><div>▸ 180 windows of 1.28 s at 12.8 kHz</div><div>▸ Seeds never used to build the baseline</div><div>▸ Bearing wear 0.3–1.0, backlash 28–80 µm</div><div>▸ Cutting load random 35–75%</div><div>▸ Real data: CWRU files 97 (healthy), 130 (outer race)</div><div>▸ Reproduce: npx tsx scripts/eval-accuracy.ts</div></div></div></div>
 <div class="col" style="flex:1;gap:22px">
  <table><tr><th>Benchmark</th><th>Result</th></tr>
   <tr><td>Faults missed (bearing, backlash)</td><td><b>0 of 120</b></td></tr>
   <tr><td>False alarms, healthy</td><td>1 of 60 (1.7%)</td></tr>
   <tr><td>Earliest detection</td><td>wear 0.10: 20/20 seeds</td></tr>
   <tr><td>Envelope z vs RMS z at early wear</td><td><b>17.4</b> vs 1.6</td></tr>
   <tr><td>OEE classifier vs hidden truth</td><td>90.4–95.2%</td></tr>
   <tr><td>Analysis time per 1.28 s window</td><td>145 ms (≈9× real time)</td></tr>
   <tr><td>BPFO self-test, CWRU 6205</td><td>107.3 Hz (published 107.4)</td></tr></table>
  <div class="card" style="flex:1;padding:24px 30px"><div class="k">Honest limits</div><div style="font-size:35px;margin-top:8px">Simulated tests use the engine's own physics. A 4–8 µm backlash drift around a 6 µm baseline is flagged in 40% of runs: sensitive by design, so baselines are learned per machine. Field pilot is the next proof.</div><div class="k" style="margin-top:20px">What the pilot will measure</div><ul style="margin-top:8px;font-size:36px"><li>≥80% of ATTENTION tags confirmed on inspection</li><li>≤1 false alarm per machine per month</li><li>≥7 days lead time before failure</li><li>₹ saved per converted breakdown</li></ul></div>
 </div></div>`);

/* 11. Logic */
P.logic = page(`<div class="row" style="height:1320px;gap:36px">
 <div class="col" style="width:1600px;gap:18px">
  <table style="font-size:35px"><tr><th style="width:27%">Situation</th><th style="width:30%">What Karkhana does</th><th>Why (the numbers)</th></tr>
   <tr><td>Hypothesis strength &lt; 0.40</td><td><b class="green">OK</b>, no message</td><td>Prevents alert fatigue; one bad window cannot move a median/MAD baseline</td></tr>
   <tr><td>0.40–0.72 (e.g. envelope z 17 at early wear)</td><td><b style="color:#d99a2b">INSPECT</b>: next planned check, no owner ping</td><td>Fault is weeks away; acting now costs nothing extra</td></tr>
   <tr><td>&gt; 0.72</td><td><b style="color:#e07a2e">ATTENTION</b>: price repair, card to owner</td><td>Planned ₹24,000 vs breakdown ₹1,53,900; saving never below ₹74,900 in sensitivity</td></tr>
   <tr><td>&gt; 0.85 and bearing &gt; 60 °C</td><td><b class="red">STOP</b> request to owner</td><td>Heat confirms damage is progressing; secondary damage ₹25,000+</td></tr>
   <tr><td>Clipping, gaps, odd sample rate</td><td>"Sensor or data problem", no fault alarm</td><td>Bad data must never trigger a costly stop</td></tr>
   <tr><td>Lost motion + reversal knock</td><td>Backlash = 0.6·lost + 0.3·knock + 0.1·load</td><td>Lost motion is the direct symptom; load is weakest evidence</td></tr>
   <tr><td>Compressor loaded off-hours</td><td>Leak flag with ₹/year</td><td>Leaks waste 20–30% of output unmaintained (DOE); demo: ₹1,00,800/yr</td></tr>
   <tr><td>All machines restart after lunch</td><td>Demand guard staggers by 6 min</td><td>92.2 → 81.6 kVA; ₹3,698/month at ₹350/kVA</td></tr>
   <tr><td>Phone-only sensor (100–500 Hz)</td><td>Imbalance/looseness only</td><td>Bearing defect bands (2–5 kHz) are above its Nyquist limit</td></tr></table>
 </div>
 <div class="col" style="flex:1;gap:18px"><div class="k">Decision maths, default inputs</div><div class="card svgbox" style="padding:10px;background:#fdfcf8">${svg("decision")}</div>
  <div class="card dark" style="flex:1;padding:28px 32px"><div style="font-size:38px;line-height:1.4">Planned = parts + labour + overlapping downtime<br>Breakdown = parts×1.35 + labour×1.6 + 30 h×₹2,500 + damage + penalty<br><b style="color:#e0c27e">Owner sees the range, not one number.</b></div><div class="k" style="margin-top:26px">Sensitivity of the ₹1,29,900 saving</div><div style="display:grid;grid-template-columns:1fr auto;gap:14px 26px;margin-top:14px;font-size:37px"><span>Downtime 8 h → 72 h</span><span class="num" style="color:#e0c27e">₹74,900 → ₹2,34,900</span><span>Contribution ₹800 → ₹5,000/h</span><span class="num" style="color:#e0c27e">₹78,900 → ₹2,04,900</span><span>Secondary damage ₹0 → ₹80,000</span><span class="num" style="color:#e0c27e">₹1,04,900 → ₹1,84,900</span><span>Window overlaps production 0 → 100%</span><span class="num" style="color:#e0c27e">₹1,29,900 → ₹1,14,900</span></div></div>
 </div></div>`);

/* 12. Adoption */
P.adopt = page(`<div class="col" style="height:1320px;gap:28px">
 <div class="row" style="gap:28px">
  ${[["Weeks 1–2", "Install 20 CNCs in 3 shops; nameplates by OCR; ~1 h per machine"], ["Weeks 3–4", "Learn baselines per operating state; no alerts"], ["Weeks 5–12", "Live alerts; technician confirms every INSPECT+; track ₹ saved"], ["Exit criteria", "≥80% ATTENTION confirmed; ≥1 breakdown converted; owner accepts OEE + demand data"]].map(([a, b], i) => `<div class="card ${i === 3 ? "dark" : ""}" style="flex:1;padding:26px 30px"><div class="k">${a}</div><div style="font-size:37px;margin-top:8px">${b}</div></div>`).join(`<div style="align-self:center;font-size:60px;color:#b8923f">→</div>`)}
 </div>
 <div class="row" style="gap:28px;flex:1">
  <div style="width:1350px"><table><tr><th>Feasibility</th><th style="width:20%">Rating</th><th>Evidence</th></tr>
   <tr><td>Technical</td><td class="green"><b>High</b></td><td>All core capabilities live in the deployed prototype</td></tr>
   <tr><td>Hardware</td><td class="green"><b>High</b></td><td>Off-the-shelf, ≈₹25,566 per machine, no controller integration</td></tr>
   <tr><td>Installation</td><td class="green"><b>High</b></td><td>Clamp-on + magnet mount, about 1 hour</td></tr>
   <tr><td>Operational</td><td style="color:#d99a2b"><b>Med-high</b></td><td>Needs a learning week and Wi-Fi; edge buffers offline</td></tr>
   <tr><td>Economic</td><td class="green"><b>High</b></td><td>3.7× value/cost for the shop; 79% SaaS margin</td></tr>
   <tr><td>Regulatory</td><td class="green"><b>Low risk</b></td><td>Advisory only; shop owns data; consent to share</td></tr></table></div>
  <div class="col" style="flex:1;gap:22px">
   <div class="card" style="padding:24px 30px"><div class="k">Go-to-market</div><div style="font-size:36px;margin-top:6px;line-height:1.35"><b>Y1</b> one auto cluster (Manesar–Gurugram or Pune–Chakan), dealers + film · <b>Y2–3</b> OEM / tier-1 sponsored supplier programmes · <b>Y4–5</b> NBFC lease partners, lenders, insurers</div></div>
   <div class="card dark" style="flex:1;padding:24px 30px"><div class="k">Next: future development</div><ul style="margin-top:10px;font-size:39px;line-height:1.32"><li>Spoken Q&A in Hindi and regional languages, grounded only on engine output</li><li>Manual + nameplate reading with human confirmation</li><li>Consent-based fleet learning across shops</li><li>Supplier health view for OEMs (e.g. Maruti Suzuki tier-2/3)</li><li>Lender-ready records and CBAM carbon statements</li></ul></div>
  </div></div></div>`);

/* 13. Impact */
P.impact = page(`<div class="row" style="height:1320px;gap:36px">
 <div class="col" style="width:1500px;gap:24px">
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:24px">
   ${[["For the shop", "Breakdowns become planned repairs (₹1,29,900 per bearing event); OEE and losses visible without a PLC; a record to show banks and buyers"], ["For workers", "Fewer unsafe runs on vibrating spindles; the mistri's skill amplified; work orders and evidence in Hindi"], ["For the supply chain", "Early warning of tier-2 capacity risk; CO₂ per part from the bottom of the chain; capacity without new machines"], ["For India", "Output and exports from the long tail (35.4% / 48.58%); avoidable kWh at 0.727 tCO₂/MWh; credit priced on evidence"]].map(([a, b], i) => `<div class="card ${i === 3 ? "dark" : ""}" style="padding:26px 30px"><div class="k">${a}</div><div style="font-size:37px;margin-top:8px">${b}</div></div>`).join("")}
  </div>
  <div class="card" style="flex:1;padding:26px 30px"><div class="k">BUILD 2036 frontiers</div><div style="font-size:41px;margin-top:12px;line-height:1.45"><b>Manufacturing Renaissance</b>: uptime + OEE in the MSME long tail · <b>Applied & Agentic AI</b>: agents sense, explain, price, propose; people decide · <b>Rise of New India</b>: Hindi, phone-first, verifiable records · <b>Sustainability</b>: CBAM-ready carbon per part</div><div class="k" style="margin-top:18px">Why now</div><div style="font-size:36px;margin-top:6px">Sensors, cloud and phones are cheap today; every year of waiting widens the gap between India's automated plants and its blind long tail.</div></div>
 </div>
 <div class="col" style="flex:1;gap:22px"><div class="k">At 15,000 machines (year-5 plan), per year</div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:22px;flex:1">${stat("₹154 cr", "value back in Indian factories", "15,000 × ₹1,02,572")}${stat("9,000", "breakdowns turned into planned repairs", "assumption: 1 × 60%")}${stat("2.7 lakh", "unplanned machine-hours avoided", "9,000 × 30 h")}${stat("21,500 t", "CO₂ avoided (29.5 GWh)", "CEA 0.727 tCO₂/MWh")}</div>
  <div class="card svgbox" style="padding:8px;background:#fdfcf8">${svg("business")}</div></div>
</div>`);

/* 14. References */
const refs = [
  "PIB Backgrounder, Ministry of MSME (2026): 31.1% GDP, 35.4% mfg output, 48.58% exports, 8.7 cr Udyam",
  "News Arena India: Udyam employment 8.04 cr, ~2.50 cr in manufacturing (FY26)",
  "Swarajya: 75% of Indian manufacturing establishments < 5 paid workers",
  "Analytics India Magazine: ~15% of MSMEs use AI",
  "Siemens, True Cost of Downtime 2024: US$1.4 tn, 11% of revenue",
  "UNI India on ABB survey: 88% monthly unplanned outage (global 69%)",
  "McKinsey: digitally enabled reliability (+5–15% availability)",
  "ACMA via Autocar Pro: auto components ₹6.73 lakh cr FY25",
  "CEA CO₂ Baseline Database v20: 0.727 tCO₂/MWh",
  "SIDBI (2025): ₹30 lakh cr MSME credit gap",
  "US DOE / Compressed Air Challenge: leaks 20–30%",
  "IEA 4E EMSA: motors use 72% of industrial electricity",
  "MERC HT-I tariff filing: ₹449/kVA/month, ₹7.36/kVAh",
  "Down To Earth, GTRI: EU CBAM definitive phase, MSME exposure",
  "Ken Research / IMTMA / IMTEX 2025: machine tool market",
  "Probots, IndiaMART, Tradeindia: sensor and ESP32 prices",
  "Tractian blog: competitor pricing quote",
  "Case Western Reserve University Bearing Data Center",
  "DC-MSME: ZED certification subsidy",
  "EC JRC PVGIS 5.3 · OpenStreetMap",
];
P.refs = page(`<div class="card" style="height:1320px;padding:30px 40px"><div class="k">Research and references (full list with links in the report)</div>
 <ol style="columns:2;column-gap:60px;margin-top:16px;padding-left:56px;font-size:36px;line-height:1.24">${refs.map((r) => `<li style="margin-bottom:10px;break-inside:avoid">${r}</li>`).join("")}</ol></div>`);

const sizes = { refs: [1380, 1320] };
const browser = await chromium.launch();
for (const [name, html] of Object.entries(P)) {
  const [w, h] = sizes[name] ?? [2820, 1320];
  const p = await browser.newPage({ viewport: { width: w, height: h } });
  await p.setContent(html.replace("width:2820px", `width:${w}px`), { waitUntil: "load" });
  await p.evaluate(() => document.fonts.ready);
  const report = await p.evaluate(() => {
    // tables that sit loose in a column become fit boxes that take the spare height
    for (const t of [...document.querySelectorAll("table")]) {
      if (t.closest(".card")) continue;
      const w = document.createElement("div"); w.className = "card fitbox"; w.style.cssText = "flex:1;padding:0;border:none;background:none;border-radius:0";
      t.parentNode.insertBefore(w, t); w.appendChild(t);
      if (t.parentNode.parentNode && getComputedStyle(t.parentNode.parentNode).display !== "flex") { w.style.height = "100%"; }
    }
    const out = [];
    for (const c of document.querySelectorAll(".card:not(.svgbox):not(.nofit)")) {
      const cs = getComputedStyle(c);
      const ah = c.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      const aw = c.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const w = document.createElement("div");
      while (c.firstChild) w.appendChild(c.firstChild);
      c.appendChild(w);
      const fits = (z) => { w.style.zoom = z; const r = w.getBoundingClientRect(); return r.height <= ah + 1 && r.width <= aw + 2 && w.scrollWidth * z <= aw + 4; };
      let lo = 0.5, hi = 1.38;
      if (fits(hi)) lo = hi; else { for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; if (fits(m)) lo = m; else hi = m; } }
      w.style.zoom = lo;
      const fill = w.getBoundingClientRect().height / ah;
      if (fill < 0.85 || lo < 0.8) out.push(`${(c.textContent || "").trim().slice(0, 30)} fill=${fill.toFixed(2)} zoom=${lo.toFixed(2)}`);
    }
    return out;
  });
  if (report.length) console.log(name, report);
  const over = await p.evaluate(() => document.documentElement.scrollHeight > innerHeight + 2 || document.documentElement.scrollWidth > innerWidth + 2);
  await p.screenshot({ path: `panels/${name}.png` });
  console.log(name, over ? "OVERFLOW" : "ok");
  await p.close();
}
await browser.close();
