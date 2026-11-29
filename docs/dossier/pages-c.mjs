import { readFileSync } from "node:fs";
import { C, page, card, h2, h3, p, note, stat, pill, fig, img, table, svg, box, lane, arrow, label, badge, chart, m, M, formula } from "./lib.mjs";

const PC = "Part C · Setup";
const PD = "Part D · Evidence";
const inr = (v) => "₹" + Math.round(v).toLocaleString("en-IN");

/* ---------------- C1 BOM and costs ---------------- */
const BOM = [
  ["Accelerometer", "Analog MEMS, ≥ 5 kHz (ADXL1002 class) on a breakout", 3500, "IEPE 100 mV/g + conditioner: ₹9,500–27,000"],
  ["Current clamp", "SCT-013-030, 30 A → 1 V, split core", 489, "one per spindle drive phase"],
  ["Temperature", "K-type washer thermocouple + MAX31855 board", 600, "under a housing bolt"],
  ["Edge node", "ESP32-WROOM-32 development board", 499, "Wi-Fi, 12-bit ADC, 4 MB flash"],
  ["Front end", "Bias divider, RC anti-alias, clamp diodes, perfboard", 250, "see Figure A5"],
  ["Enclosure and power", "IP54 box, 5 V DIN supply, glands, magnet mount", 2500, "coolant mist and vibration"],
  ["Cabling", "Shielded twisted pair, connectors, ties", 600, "≤ 3 m sensor runs"],
];
function costChart() {
  const tiers = [["MEMS kit / machine", [[3500, "brass"], [489, "signal"], [600, "inspect"], [499, "ok"], [3350, "alu"]]], ["IEPE kit / machine", [[15000, "brass"], [489, "signal"], [600, "inspect"], [499, "ok"], [3350, "alu"]]]];
  let s = "";
  const X = (v) => 108 + (v / 21000) * 300;
  tiers.forEach(([n, parts], i) => {
    const y = 14 + i * 62;
    s += `<text x="100" y="${y + 27}" font-size="11" fill="${C.fg}" text-anchor="end">${n.replace(" / machine", "")}</text>`;
    let acc = 0;
    for (const [v, t] of parts) { s += `<rect x="${X(acc)}" y="${y}" width="${X(acc + v) - X(acc)}" height="42" fill="${C[t]}" opacity="0.85"/>`; acc += v; }
    s += `<text x="${X(acc) + 8}" y="${y + 27}" font-size="11" fill="${C.fg}" font-family="Geist Mono, monospace">${inr(acc)}</text>`;
  });
  s += label(10, 152, "■ accelerometer ■ current ■ temp. ■ ESP32 ■ box, power, cables", { tone: C.dim, anchor: "start", fs: 9.5, bg: false });
  return svg(480, 162, s);
}
function costs() {
  const kit = BOM.reduce((s, r) => s + r[2], 0);
  const iepe = kit - 3500 + 15000;
  const shop = (k) => ({ kits: 6 * k, install: 6 * 1500, spare: k, net: 3500 });
  const a = shop(kit), b = shop(iepe);
  const tot = (o) => o.kits + o.install + o.spare + o.net;
  const body = `<div class="g2">
  <div>${h2("Bill of materials", "one machine, indicative Indian retail prices, Nov 2026")}
  ${table(["Item", "Specification", "₹", "Note"], [...BOM.map((r) => [r[0], r[1], inr(r[2]), r[3]]), ["<b>Per machine</b>", "MEMS tier", `<b>${inr(kit)}</b>`, `IEPE tier ≈ ${inr(iepe)}`]], "tight")}
  ${fig(costChart(), "Figure C1. Kit cost per machine by component. The accelerometer is the only item whose tier changes the price materially.")}
  </div>
  <div>${h2("A six-machine shop")}
  ${table(["One-time", "MEMS tier", "IEPE tier"], [
    ["6 sensor kits", inr(a.kits), inr(b.kits)],
    ["Installation (electrician, 2 h each)", inr(a.install), inr(b.install)],
    ["Spare node and sensors", inr(a.spare), inr(b.spare)],
    ["Wi-Fi access point / 4G router", inr(a.net), inr(b.net)],
    ["<b>Total</b>", `<b>${inr(tot(a))}</b>`, `<b>${inr(tot(b))}</b>`],
  ], "num")}
  ${table(["Monthly running cost", "Indicative"], [
    ["Hosting (Vercel): free tier for a pilot, Pro for production", "₹0 – ₹1,700"],
    ["Database (Neon): free 0.5 GB for a pilot; usage-based in production", "₹0 – ₹2,500"],
    ["WhatsApp utility messages (~300/month)", "≈ ₹40"],
    ["Claude for the assistant (optional)", "₹0 – ₹1,500"],
    ["<b>Total</b>", "<b>₹0 pilot · ≈ ₹3,500–5,700 production</b>"],
  ], "num")}
  ${h3("Payback")}
  ${formula(String.raw`\text{payback} = \frac{${tot(a).toLocaleString("en-IN")}}{1{,}29{,}900\ \text{per avoided breakdown}} \approx 0.55\ \text{breakdowns}`, "One prevented spindle-bearing breakdown (Figure B10) repays the whole MEMS installation; the energy findings of the demo plant add ₹1.58 lakh a year.")}
  </div>
</div>
${note("Prices are indicative for India in November 2026 and vary by supplier and volume; cloud prices follow each provider's current published plans. Storage grows with the reporting interval: about 0.55 GB of readings per machine per month at 10 s, 0.09 GB at 60 s, so a pilot fits a free tier at a 60 s interval.", "About these numbers")}
<div class="g4 tight">${stat("₹2.37 L", "3-year cost: MEMS kits + production hosting at ≈ ₹4,600/month")}${stat("₹8.6 L", "3-year benefit if one breakdown a year is avoided and both energy findings land (illustrative)", "g")}${stat("3.6×", "illustrative 3-year return", "b")}${stat("≈ 4 months", "illustrative payback on the one-time spend")}</div>`;
  return page({ part: PC, kicker: "C1 · What to buy", title: "Bill of materials and cost of ownership", lede: "Everything needed for one machine costs about as much as one day of its lost production. The software runs on free tiers for a pilot and on a few thousand rupees a month in production.", body });
}

/* ---------------- C2 installation ---------------- */
function mountDiagram() {
  let s = "";
  s += `<rect x="20" y="40" width="300" height="170" rx="14" fill="#2a2f30" stroke="${C.alu}" stroke-opacity="0.4"/><circle cx="130" cy="125" r="62" fill="#1d2122" stroke="${C.brass}" stroke-opacity="0.6"/><circle cx="130" cy="125" r="20" fill="${C.alu}" opacity="0.5"/>`;
  s += `<text x="130" y="30" font-size="11" fill="${C.dim}" text-anchor="middle">spindle nose, front view</text>`;
  s += `<rect x="190" y="98" width="34" height="54" rx="5" fill="${C.signal}" opacity="0.9"/><text x="207" y="130" font-size="10" fill="${C.bg}" text-anchor="middle" font-weight="700">ACC</text>`;
  s += arrow("M300,125 L229,125", "signal", { w: 2 });
  s += label(302, 116, "radial, in the load zone", { tone: C.signal, anchor: "start", fs: 10 });
  s += `<rect x="96" y="184" width="22" height="18" rx="3" fill="${C.inspect}"/><text x="107" y="197" font-size="9" fill="${C.bg}" text-anchor="middle" font-weight="700">TC</text>`;
  s += label(126, 228, "under a housing bolt, < 30 mm from the bearing", { tone: C.inspect, anchor: "start", fs: 10 });
  const rules = [["Stud mount (M6, spot-faced)", "flat to 5 kHz+", "best"], ["Adhesive pad (cyanoacrylate)", "flat to ~5 kHz", "good"], ["Flat magnet on bare metal", "flat to ~2–3 kHz", "pilot only"], ["Curved magnet / painted surface", "unreliable above 1 kHz", "avoid"]];
  s += `<text x="470" y="30" font-size="12" font-weight="600" fill="${C.fg}">Mounting decides the usable bandwidth</text>`;
  rules.forEach(([a, b, c], i) => {
    const y = 48 + i * 40;
    const col = [C.ok, C.ok, C.inspect, C.stop][i];
    s += `<rect x="470" y="${y}" width="510" height="32" rx="6" fill="rgba(255,255,255,0.025)" stroke="${C.line}"/><rect x="470" y="${y}" width="4" height="32" fill="${col}"/>`;
    s += `<text x="484" y="${y + 20}" font-size="11" fill="${C.fg}">${a}</text><text x="760" y="${y + 20}" font-size="10" fill="${C.dim}" font-family="Geist Mono, monospace">${b}</text><text x="972" y="${y + 20}" font-size="10" fill="${col}" text-anchor="end" font-family="Geist Mono, monospace">${c}</text>`;
  });
  return svg(1000, 240, s);
}
function installation() {
  const steps = [
    ["Survey", "Pick the machines with the highest downtime cost. Note spindle make, speed range and bearing part numbers from the manual or the spindle plate."],
    ["Isolate and clamp", "A qualified electrician isolates the machine, opens the cabinet and clips the CT around ONE phase of the spindle drive supply. Never a whole cable: three phases cancel."],
    ["Mount sensors", "Stud or bond the accelerometer radially on the front housing; put the thermocouple washer under a nearby bolt. Route cables away from servo and VFD wiring."],
    ["Fit the node", "IP54 box on the cabinet side, fed from a fused 230 V tap through the DIN supply. Keep the node within 3 m of the sensors."],
    ["Register", "In Machines & devices: add the machine (rated kW, rpm, bearing n, d, D, α), then create a device key. It is shown once."],
    ["Flash", "Set WIFI_SSID, WIFI_PASS, SERVER and DEVICE_KEY in the firmware and flash from the Arduino IDE (ESP32 core, Adafruit MAX31855)."],
  ];
  const cal = [
    ["Zero", "Machine off: vibration RMS must be under 0.01 g. Otherwise adjust VIB_BIAS_V to the measured idle voltage."],
    ["Scale", "With a handheld calibrator (1 g at 159.2 Hz) adjust VIB_SENS_V_PER_G until the app reads 1.00 g."],
    ["Current", "At steady load, compare with a clamp meter and adjust CT_A_PER_V; then set idle/cutting thresholds."],
    ["Linearity", "Keep peaks within ±1.4 V of the 1.65 V bias: the ESP32 ADC bends near 0 and 3.3 V."],
    ["Check", "Serial monitor shows ingest … → 200; the machine card shows LIVE and baseline progress."],
  ];
  const body = `${fig(mountDiagram(), "Figure C2. Sensor placement and the effect of mounting on bandwidth. Bearing evidence lives at 2–5 kHz, so a curved magnet on paint silently removes it.")}
<div class="g2">
  <div>${h2("Installation, one machine", "≈ 2 hours")}
  <ol class="steps">${steps.map(([a, b]) => `<li><b>${a}</b>${b}</li>`).join("")}</ol></div>
  <div>${h2("Calibration", "≈ 10 minutes")}
  <ol class="steps cal">${cal.map(([a, b]) => `<li><b>${a}</b>${b}</li>`).join("")}</ol>
  ${note("Opening a machine cabinet must be done by a qualified electrician with the machine isolated. Never open a CT's secondary while current flows; the SCT-013-030 has an internal burden, which makes it safe to unplug.", "Safety")}
  </div>
</div>`;
  return page({ part: PC, kicker: "C2 · Hardware setup", title: "Installation and calibration", lede: "Two hours per machine with standard tools. The steps below are ordered so that the machine is isolated only once and the system confirms each sensor before the electrician leaves.", body });
}

/* ---------------- C3 software ---------------- */
function software() {
  const env = [
    ["DATABASE_URL", "required", "Neon connection string; without it data is kept in memory and lost on restart"],
    ["SESSION_SECRET", "required", "≥ 32 random bytes; signs session cookies"],
    ["OWNER_PIN · SUPERVISOR_PIN · MISTRI_PIN", "required", "bootstrap sign-in; replace with named users in Settings"],
    ["CRON_SECRET", "required", "Bearer secret Vercel Cron sends to /api/cron/maintenance"],
    ["WHATSAPP_TOKEN · _PHONE_NUMBER_ID · _APP_SECRET · _VERIFY_TOKEN · _TEMPLATE", "for alerts", "Meta Cloud API credentials and approved utility template"],
    ["OWNER_WHATSAPP", "for alerts", "owner's number in E.164; the only number allowed to approve"],
    ["RECORD_SIGNING_KEY", "recommended", "Ed25519 PKCS#8 PEM; generated and stored if absent"],
    ["ANTHROPIC_API_KEY", "optional", "enables Claude in the assistant; the local engine works without it"],
    ["BASELINE_WINDOWS", "tuning", "default 30; use ≈ 300 in production so baselines span several jobs"],
    ["RETENTION_DAYS · OPEN_INGEST · FIRMWARE_VERSION · FIRMWARE_URL", "tuning", "retention (90), demo endpoint switch, OTA target"],
  ];
  const body = `<div class="g2">
  <div>${h2("Deploy in five commands")}
  <pre class="code"><span class="c"># 1 · code and dependencies (Node 22)</span>
git clone https://github.com/vizsh/KarKhana-Build2036
cd KarKhana-Build2036 && npm ci
<span class="c"># 2 · configuration</span>
cp .env.example .env.local   <span class="c"># fill the table opposite</span>
<span class="c"># 3 · database schema (001_docs, 002_readings, 003_audit)</span>
npm run migrate
<span class="c"># 4 · verify: types, engine, accuracy guard, backend tests</span>
npm run typecheck && npm run eval && npm run test:api
<span class="c"># 5 · ship</span>
npx vercel --prod            <span class="c"># or push to main: Vercel builds it</span></pre>
  ${h3("Connect the services")}
  ${table(["Service", "Steps"], [
    ["Neon", "Create a project in the nearest Asia region → copy the pooled connection string into DATABASE_URL"],
    ["Vercel", "Import the repository (root directory = repository root), add the variables, region Mumbai; the cron in vercel.json is picked up automatically"],
    ["WhatsApp", "Meta Business app → WhatsApp → phone number → permanent token; webhook URL /api/whatsapp/webhook with the verify token; get the utility template with Approve / Defer buttons approved"],
    ["Devices", "Sign in as owner → Machines & devices → New device key per node"],
  ], "tight")}
  </div>
  <div>${h2("Configuration reference")}
  ${table(["Variable", "Need", "Purpose"], env.map((r) => [`<code>${r[0]}</code>`, r[1] === "required" ? pill("required", "stop") : r[1] === "for alerts" ? pill("for alerts", "inspect") : r[1] === "recommended" ? pill("recommended", "ok") : pill(r[1], ""), r[2]]), "tight env")}
  ${h3("Try it without hardware")}
  <pre class="code">npm run dev
npm run sim -- --url http://localhost:3000 \\
  --key kk_live_… --scenario degrade</pre>
  ${p("The simulator replays real CWRU windows through the authenticated path: baseline learned, OK on healthy windows, then INSPECT → ATTENTION → STOP as the fault blends in, with an alert and a draft job.", "sm")}
  </div>
</div>`;
  return page({ part: PC, kicker: "C3 · Software setup", title: "Software deployment and configuration", lede: "The whole platform is one repository and one deployment. Four secrets make it production-ready; WhatsApp and Claude are switched on by adding their credentials.", body });
}

/* ---------------- C4 rollout ---------------- */
function gantt() {
  const tasks = [
    ["Survey and order parts", 0, 3, "alu"], ["Delivery of parts", 2, 6, "dim"], ["Deploy software, create accounts", 3, 4, "brass"], ["Install + calibrate machine 1", 6, 7, "signal"], ["Pilot: baselines, tune thresholds", 7, 14, "ok"],
    ["Install machines 2–6", 14, 17, "signal"], ["Baselines across jobs and shifts", 15, 24, "ok"], ["WhatsApp approvals live", 17, 18, "inspect"], ["Train owner, supervisor, mistris", 17, 20, "brass"], ["First monthly review: OEE, energy, alerts", 28, 30, "stop"],
  ];
  let s = "";
  const X = (d) => 250 + (d / 30) * 730;
  for (let d = 0; d <= 30; d += 2) s += `<line x1="${X(d)}" x2="${X(d)}" y1="16" y2="${24 + tasks.length * 24}" stroke="${C.line}"/><text x="${X(d)}" y="12" font-size="9" fill="${C.faint}" text-anchor="middle" font-family="Geist Mono, monospace">${d}</text>`;
  tasks.forEach(([n, a, b, t], i) => {
    const y = 22 + i * 24;
    s += `<text x="240" y="${y + 13}" font-size="10.5" fill="${C.fg}" text-anchor="end">${n}</text><rect x="${X(a)}" y="${y + 2}" width="${Math.max(6, X(b) - X(a))}" height="15" rx="4" fill="${C[t]}" opacity="0.85"/>`;
  });
  s += `<text x="980" y="${40 + tasks.length * 24}" font-size="9.5" fill="${C.faint}" text-anchor="end" font-family="Geist Mono, monospace">day</text>`;
  return svg(1000, 48 + tasks.length * 24, s);
}
function rollout() {
  const body = `${fig(gantt(), "Figure C3. A 30-day rollout for a six-machine shop: one pilot machine first, then the rest once thresholds and the approval flow are proven.")}
<div class="g2">
  <div>${h2("Who does what")}
  ${table(["Task", "Owner", "Supervisor", "Mistri", "System"], [
    ["Approve or defer a repair", "decides", "recommends", "–", "prices it"],
    ["Create device keys, add machines", "can", "does", "–", "audits"],
    ["Inspect a flagged machine", "–", "assigns", "does checklist", "suggests check"],
    ["Complete job, log parts", "–", "verifies", "does", "resets baseline"],
    ["Acknowledge alerts", "can", "does", "can", "dedupes"],
    ["Monthly review", "leads", "prepares", "–", "OEE, kWh, MTBF"],
  ], "tight")}</div>
  <div>${h2("Runbook")}
  ${table(["Situation", "What to do"], [
    ["Sensor offline alert", "Check node power and Wi-Fi; data was queued on flash and arrives when the link returns"],
    ["INSPECT that feels wrong", "Open the evidence: if only kurtosis moved, check tool or job change; Re-learn after a deliberate process change"],
    ["ATTENTION / STOP", "Follow the suggested check (stethoscope, play, grease); approve on WhatsApp; plan the window"],
    ["After a bearing change", "Complete the job: baselines reset and the machine learns its new normal"],
    ["Demand warning", "Delay a non-urgent start or stagger the compressor"],
    ["Lost device", "Revoke its key in Machines & devices; create a new one"],
    ["Audit question", "Settings → Audit → Verify chain; export signed records"],
  ], "tight")}</div>
</div>
${h2("Pilot success criteria", "agreed with the owner before day 1")}
${table(["Metric", "Target by day 30", "Measured from"], [
  ["False alerts (ATTENTION or above, no defect found)", "< 1 per machine per month", "alerts + completed checklists"],
  ["Time from alert to owner decision", "< 4 working hours", "audit chain timestamps"],
  ["Machines reporting live", "≥ 95 % of planned hours", "device health, offline alerts"],
  ["Idle energy", "− 20 % after auto-off rules", "daily kWh by state"],
  ["OEE visibility", "every shift, every machine", "daily rollups"],
], "tight")}`;
  return page({ part: PC, kicker: "C4 · Rollout", title: "Rollout plan and operations runbook", lede: "Technology is the easy half. The rollout puts one machine live first, proves the alert-to-approval loop with the owner, then scales, so the team trusts the tag before it depends on it.", body });
}

/* ---------------- D1 accuracy ---------------- */
function confusion(suite) {
  const cls = ["healthy", "bearing", "backlash"];
  const cell = (a, b) => suite.confusion[a]?.[b] ?? 0;
  return `<div class="cm"><div class="cm-t">${suite.name}</div><table class="cmt"><tr><th></th>${cls.map((c) => `<th>${c}</th>`).join("")}</tr>${cls
    .map((a) => `<tr><th>${a}</th>${cls.map((b) => { const v = cell(a, b); const diag = a === b; return `<td style="background:${diag ? `rgba(154,174,144,${0.15 + (v / 60) * 0.6})` : v ? `rgba(196,107,90,${0.25 + (v / 60) * 0.7})` : "transparent"}">${v}</td>`; }).join("")}</tr>`)
    .join("")}</table><div class="cm-s"><b>${(suite.accuracy * 100).toFixed(1)}%</b> accuracy · ${suite.falseAlarms} false alarms · ${suite.missed} missed</div></div>`;
}
function accuracy() {
  const ev = JSON.parse(readFileSync("public/data/eval.json", "utf8"));
  const sweep = chart({
    w: 460, h: 230, xr: [0, 0.5], yr: [0, 20], xt: [0, 0.1, 0.2, 0.3, 0.4, 0.5], yt: [0, 10, 20],
    series: [{ pts: ev.sweep.map((s) => [s.wear, s.detected]), tone: "ok", w: 2.2, dots: true, r: 3.5, area: true }],
    xl: "simulated bearing wear (0 = new, 1 = end of life)", yl: "detected of 20",
    extra: (X, Y) => label(X(0.1) + 6, Y(17), "first detected at 10 % wear, tagged INSPECT", { tone: C.ok, anchor: "start" }),
  });
  const cw = ev.cwru;
  const body = `<div class="g3">${ev.suites.map(confusion).join("")}</div>
<div class="g2">
  <div>${fig(sweep, "Figure D1. Detection sensitivity: 20 runs per wear level. Nothing below 5 % wear is flagged; everything from 10 % is.")}
  ${table(["Early detection at 10 % wear", "Value"], [["Tag", pill("INSPECT", "ok")], ["Evidence strength", ev.early.strength.toFixed(2)], ["z envelope · kurtosis · RMS", `${ev.early.zEnvelope.toFixed(1)} · ${ev.early.zKurtosis.toFixed(1)} · ${ev.early.zRms.toFixed(1)}`]], "tight num")}
  </div>
  <div>${table(["Real data (CWRU)", "Healthy", "Outer-race fault"], [
    ["Windows", cw[0].ratios.length, cw[1].ratios.length],
    ["Defect ratio, range", `${Math.min(...cw[0].ratios)}–${Math.max(...cw[0].ratios)}×`, `${Math.min(...cw[1].ratios)}–${Math.max(...cw[1].ratios)}×`],
    ["Above the 6× line", "0 of 7", "7 of 7"],
    ["Gap, worst case", "", `${(Math.min(...cw[1].ratios) / Math.max(...cw[0].ratios)).toFixed(1)}×`],
  ], "num")}
  ${table(["Operating-state classifier vs ground truth", "Agreement"], ev.oee.map((o) => [o.name, (o.agreement * 100).toFixed(1) + " %"]), "tight num")}
  ${table(["Speed", "Value"], [["Full diagnosis per run (simulate + analyse)", `${ev.suites[0].msPerRun.toFixed(0)} ms`], ["Server tests (9, incl. end to end)", "pass"], ["CI accuracy guard", "fails below 97 %"]], "tight num")}
  </div>
</div>
${note("The third suite deliberately lets healthy machines drift 4–8 µm in backlash, inside the range a real axis wanders. It produces 24 false backlash calls out of 60 healthy runs: the clearest current limit and the reason backlash alerts stay at INSPECT until confirmed by a dial-indicator test. No suite missed a fault.", "Read the hard case too")}
<div class="g2">
  <pre class="code"><span class="c"># reproduce every number on this page</span>
npm run eval          <span class="c"># writes public/data/eval.json, fails below 97 %</span>
npm run test:api      <span class="c"># 9 backend tests incl. end to end</span>
npm run sim -- --key … --scenario degrade</pre>
  ${table(["Suite", "What varies"], [["Matched", "speed, load range, feed as in the baseline"], ["Feed ±20 %", "cutting feed differs from the baseline"], ["Stricter", "healthy axes drift 4–8 µm in backlash"]], "tight")}
</div>`;
  return page({ part: PD, kicker: "D1 · Accuracy", title: "Accuracy, sensitivity and speed", lede: `Reproducible with one command (npm run eval), on ${ev.suites.reduce((s, x) => s + x.runs, 0)} labelled simulation runs and 14 real CWRU windows. The CI pipeline refuses any change that drops matched-condition accuracy below 97 %.`, body });
}

/* ---------------- D2 comparison and limits ---------------- */
function comparison() {
  const cols = ["Reactive (run to failure)", "Periodic route survey by a consultant", "Threshold-alarm IoT kit", "Enterprise condition-monitoring + CMMS", "Karkhana"];
  const rows = [
    ["Upfront cost, 6 machines", "₹0", "₹0", "₹30k–1 L", "₹10 L+", "≈ ₹72k"],
    ["Running cost / month", "breakdowns", "₹10–25k per visit", "₹1–3k", "₹50k+", "₹0–5.7k"],
    ["Monitoring", "none", "monthly snapshot", "continuous", "continuous", "continuous, 10 s"],
    ["Finds early bearing damage", "no", "yes, if on the day", "rarely (RMS only)", "yes", "yes, envelope at BPFO"],
    ["Names the component", "after failure", "yes (expert)", "no", "yes (expert)", "yes, with evidence"],
    ["Self-learned baseline per state", "–", "no", "no", "sometimes", "yes"],
    ["Explains its reasoning", "–", "report", "no", "partly", "every formula, every z"],
    ["Prices plan vs wait", "no", "no", "no", "rarely", "yes, editable"],
    ["Owner approval on WhatsApp", "–", "–", "SMS alert", "app / email", "yes, one tap"],
    ["Hindi, Hinglish UI", "–", "–", "rarely", "rarely", "yes"],
    ["Energy, demand, OEE, carbon", "no", "no", "sometimes", "add-on", "same clamp"],
    ["Tamper-evident records", "no", "paper", "no", "yes", "hash chain + Ed25519"],
    ["Time to first value", "–", "weeks", "days", "months", "1 day per machine"],
  ];
  const tone = (v, i) => (i === 4 ? "best" : /^no|none|rarely|–|after/.test(v) ? "bad" : "");
  const thead = `<tr><th>Parameter</th>${cols.map((c, i) => `<th class="${i === 4 ? "best" : ""}">${c}</th>`).join("")}</tr>`;
  const tb = rows.map((r) => `<tr><td>${r[0]}</td>${r.slice(1).map((v, i) => `<td class="${tone(v, i)}">${v}</td>`).join("")}</tr>`).join("");
  const body = `<table class="cmp"><thead>${thead}</thead><tbody>${tb}</tbody></table>
<p class="sm dim">Categories, not vendors. Costs are typical Indian ranges for a six-machine shop and indicate order of magnitude only.</p>
<div class="g2">
  <div>${h2("Known limits")}
  <ul class="ticks sm">
    <li><b>One axis per machine.</b> A second accelerometer would separate housing resonance from defect energy and catch axial faults.</li>
    <li><b>Validated on one public bearing dataset</b> plus physics-based simulation. Field validation on the pilot shop's own failures is the next milestone.</li>
    <li><b>Backlash drift</b> causes false INSPECT calls in the stress suite (Figure D1 note); confirmed by a reversal test before any spend.</li>
    <li><b>Prognosis is a range,</b> refused when the trend is noisy; it is not a remaining-useful-life model.</li>
    <li><b>Strength is not a probability.</b> Calibrating it into one needs labelled failures across many shops.</li>
  </ul></div>
  <div>${h2("Roadmap")}
  ${table(["Next", "Why"], [
    ["Triaxial sensor option, BPFI/BSF tagging", "inner-race, ball and cage faults"],
    ["Order tracking with an encoder pulse", "variable-speed spindles"],
    ["Fleet priors across shops", "start a new machine with a sensible baseline"],
    ["Probability calibration from confirmed repairs", "turn strength into risk"],
    ["Tariff and ToD optimiser", "schedule loads against time-of-day prices"],
  ], "tight")}
  </div>
</div>`;
  return page({ part: PD, kicker: "D2 · Position", title: "Comparison with alternatives, and limits", lede: "How a shop's options compare on the parameters that decide whether a maintenance system is used, and what Karkhana does not yet do.", body });
}

export const pagesC = () => [costs(), installation(), software(), rollout()];
export const pagesD = () => [accuracy(), comparison()];
