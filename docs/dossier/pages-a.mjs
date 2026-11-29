import { bump, C, page, card, h2, h3, p, note, stat, pill, fig, img, table, svg, box, lane, arrow, label, badge, m, M, formula } from "./lib.mjs";

const PA = "Part A · How the system is built";

/* ---------------- cover ---------------- */
function cover() {
  bump();
  return `<section class="page cover">
  <div class="cv-top"><span class="mark">KARKHANA<b>AI</b></span><span>Technical dossier · edition 2026.11</span></div>
  <div class="cv-hero"><img src="img/cover.jpg"/><div class="cv-fade"></div></div>
  <div class="cv-body">
    <div class="kicker">Build 2036 · predictive maintenance and energy intelligence for Indian MSME machine shops</div>
    <h1 class="cv-title">How Karkhana <em>hears</em> a machine, decides what to do, and proves it.</h1>
    <p class="cv-lede">A complete account of the system: architecture and data flow, the signal processing and every equation behind each decision, what to buy and what it costs, how to set it up, and the measured accuracy against real bearing data.</p>
    <div class="cv-stats">
      ${stat("99.4%", "classification accuracy, matched operating conditions (180 runs)", "b")}
      ${stat("0", "faults missed in any evaluation suite", "g")}
      ${stat("≥ 14×", "gap between the worst healthy and the mildest faulty CWRU window")}
      ${stat("₹8.4k", "sensor kit per machine, MEMS tier (indicative)")}
      ${stat("46", "documented API operations (OpenAPI 3.1)")}
    </div>
    <div class="cv-map">
      <div><b>A</b><span>System</span>architecture, data flow, data model, hardware, security, product</div>
      <div><b>B</b><span>Logic &amp; maths</span>DSP, bearing physics, baselines, tag state machine, prognosis, economics, energy</div>
      <div><b>C</b><span>Setup</span>bill of materials, costs, installation, calibration, deployment, rollout</div>
      <div><b>D</b><span>Evidence</span>accuracy, sensitivity, latency, comparison with alternatives, limits</div>
    </div>
    <div class="cv-stack">${["Next.js 16 · React 19", "TypeScript DSP engine", "Neon Postgres", "Server-Sent Events", "ESP32 + IEPE / MEMS", "WhatsApp Cloud API", "Ed25519 · SHA-256 chain", "three.js digital twins", "Claude (optional)"].map((x) => `<span>${x}</span>`).join("")}</div>
  </div>
</section>`;
}

/* ---------------- contents + summary ---------------- */
function contents() {
  const toc = [
    ["A", "How the system is built", [["System architecture", 3], ["Technology map: what runs where, and why", 4], ["Data flow: one window, end to end", 5], ["Data model, storage and API surface", 6], ["Edge hardware and signal conditioning", 7], ["Security and trust architecture", 8], ["The product surfaces", 9]]],
    ["B", "Logic and mathematics", [["Acquisition and data quality", 10], ["Spectral analysis", 11], ["Bearing defect physics", 12], ["Envelope analysis and the CWRU proof", 13], ["Features, robust baselines and evidence strength", 14], ["The tag state machine", 15], ["Competing hypotheses and confidence", 16], ["Prognosis: time to the alarm level", 17], ["Maintenance economics: plan or wait", 18], ["Energy, OEE, demand and carbon", 19]]],
    ["C", "Setup", [["Bill of materials and cost of ownership", 20], ["Installation and calibration", 21], ["Software deployment and configuration", 22], ["Rollout plan and operations runbook", 23]]],
    ["D", "Evidence", [["Accuracy, sensitivity and speed", 24], ["Comparison with alternatives, and limits", 25]]],
  ];
  const tocHtml = toc
    .map(([k, t, items]) => `<div class="toc-part"><div class="toc-h"><b>${k}</b>${t}</div>${items.map(([n, pg]) => `<div class="toc-i"><span>${n}</span><i></i><span>${String(pg).padStart(2, "0")}</span></div>`).join("")}</div>`)
    .join("");
  const body = `<div class="g2 gap-l">
  <div>${tocHtml}</div>
  <div>
    ${h2("The problem in one paragraph")}
    ${p("A typical Indian machine shop runs five to twenty CNC machines, a compressor and a few utilities on thin margins. Maintenance is reactive: a spindle bearing fails mid-shift, the machine waits days for a part, an order is late and a ₹18,000 bearing turns into a ₹1.5 lakh event. Electricity is the second-largest cost after labour, billed partly on the highest 15-minute demand, and nobody sees it until the bill arrives. Condition-monitoring systems that solve this exist, but they are priced, staffed and worded for large plants.")}
    ${h2("What Karkhana does")}
    ${p("Three clip-on sensors per machine (vibration, current, temperature) and a ₹500 microcontroller stream short windows to a server. The server analyses every window with deterministic signal processing, learns each machine's own normal behaviour, and moves a four-level tag (OK, INSPECT, ATTENTION, STOP) only when evidence persists. An escalation raises an alert, drafts a work order priced by an explicit plan-or-wait cost model, and asks the owner for approval on WhatsApp. The same current clamp gives running hours, OEE, energy, demand and carbon per part.")}
    ${h2("Design principles")}
    <ul class="ticks">
      <li><b>No number from a language model.</b> Every value on screen comes from a sensor, a formula and a rule documented here. The assistant explains; it never computes.</li>
      <li><b>Each machine is its own reference.</b> Baselines are learned per machine and per operating state, so a noisy old lathe is not compared with a new VMC.</li>
      <li><b>Evidence before alarms.</b> Robust statistics, debouncing and hysteresis trade a few seconds of latency for far fewer false alarms.</li>
      <li><b>Money is the output.</b> Detection ends in a rupee comparison and an approval, not a chart.</li>
      <li><b>Provenance is visible.</b> Values are marked observed, calculated, inferred or simulated; demo data is always labelled.</li>
    </ul>
    <div class="g3 mt">${stat("3", "sensors per machine")}${stat("12.8 kHz", "vibration sampling")}${stat("3 of 5", "windows must agree to escalate", "b")}</div>
  </div>
</div>`;
  return page({ part: "Contents and summary", kicker: "Read this first", title: "Contents and executive summary", body });
}

/* ---------------- system architecture diagram ---------------- */
function archDiagram() {
  let s = "";
  // lanes
  s += lane(8, 108, 168, 560, "Edge · per machine", "signal");
  s += lane(824, 108, 168, 560, "External services", "dim");
  s += lane(190, 8, 620, 86, "People and screens", "brass");
  s += lane(190, 108, 620, 66, "Delivery · Next.js 16 on Vercel", "alu");
  s += lane(190, 188, 620, 336, "Core platform · serverless route handlers", "brass");
  s += lane(190, 538, 620, 130, "Data · Neon Postgres (memory fallback)", "ok");
  // people
  s += box(202, 30, 112, 52, "Owner", ["WhatsApp, phone"], "brass");
  s += box(322, 30, 112, 52, "Supervisor", ["web app, laptop"], "brass");
  s += box(442, 30, 112, 52, "Mistri", ["tablet, Hindi"], "brass");
  s += box(562, 30, 112, 52, "Andon TV", ["shop-floor wall"], "brass");
  s += box(682, 30, 118, 52, "Integrators", ["REST + OpenAPI"], "brass");
  // delivery
  s += box(202, 130, 140, 36, "App Router pages", [], "alu", { fs: 11.5 });
  s += box(350, 130, 140, 36, "SSE /api/v1/stream", [], "signal", { fs: 11.5 });
  s += box(498, 130, 140, 36, "REST /api/v1/*", [], "alu", { fs: 11.5 });
  s += box(646, 130, 154, 36, "Static: 3D twins, data", [], "alu", { fs: 11.5 });
  // core: gateways
  s += lane(200, 208, 150, 306, "Gateways", "alu");
  s += box(208, 228, 134, 44, "Device ingest", ["key · rate · zod"], "signal", { sfs: 9.5 });
  s += box(208, 280, 134, 44, "Session / RBAC", ["HMAC cookie"], "alu", { sfs: 9.5 });
  s += box(208, 332, 134, 44, "WhatsApp webhook", ["signature check"], "alu", { sfs: 9.5 });
  s += box(208, 384, 134, 44, "Cron maintenance", ["08:00 IST daily"], "alu", { sfs: 9.5 });
  s += box(208, 436, 134, 44, "Sync + work orders", ["optimistic, audited"], "alu", { sfs: 9.5 });
  // pipeline
  s += lane(360, 208, 214, 306, "Analysis pipeline", "brass");
  s += box(368, 228, 96, 40, "Quality", ["clip · flat"], "dim", { fs: 11.5, sfs: 9 });
  s += box(470, 228, 96, 40, "DSP summary", ["FFT · envelope"], "brass", { fs: 11.5, sfs: 9 });
  s += box(368, 278, 96, 40, "Op. state", ["off/idle/cut"], "signal", { fs: 11.5, sfs: 9 });
  s += box(470, 278, 96, 40, "kW · kVA", ["√3·V·I·PF"], "signal", { fs: 11.5, sfs: 9 });
  s += box(368, 328, 96, 40, "Baseline", ["median · MAD"], "ok", { fs: 11.5, sfs: 9 });
  s += box(470, 328, 96, 40, "Robust z", ["→ strength"], "brass", { fs: 11.5, sfs: 9 });
  s += box(368, 378, 198, 40, "Tag state machine", ["3-of-5 up · 5-of-5 down · T > 60 °C"], "inspect", { fs: 11.5, sfs: 9 });
  s += box(368, 428, 96, 40, "Prognosis", ["log-linear fit"], "brass", { fs: 11.5, sfs: 9 });
  s += box(470, 428, 96, 40, "Demand 15'", ["rolling kVA"], "signal", { fs: 11.5, sfs: 9 });
  s += box(368, 474, 198, 32, "Daily rollups: hours · kWh · peak", [], "dim", { fs: 10.5 });
  // decisions
  s += lane(584, 208, 112, 306, "Decide & act", "stop");
  s += box(592, 228, 96, 40, "Alerts", ["sev · dedupe"], "stop", { fs: 11.5, sfs: 9 });
  s += box(592, 278, 96, 40, "decide()", ["plan vs wait ₹"], "brass", { fs: 11.5, sfs: 9 });
  s += box(592, 328, 96, 40, "Work orders", ["assign · check"], "alu", { fs: 11.5, sfs: 9 });
  s += box(592, 378, 96, 40, "Spares", ["stock · reorder"], "alu", { fs: 11.5, sfs: 9 });
  s += box(592, 428, 96, 40, "Reliability", ["MTBF · MTTR"], "alu", { fs: 11.5, sfs: 9 });
  s += box(592, 474, 96, 32, "Assistant", [], "dim", { fs: 10.5 });
  // trust column
  s += lane(706, 208, 96, 306, "Trust", "ok");
  s += box(714, 228, 80, 50, "Rate limit", ["token bucket"], "ok", { fs: 11, sfs: 8.5 });
  s += box(714, 288, 80, 50, "Audit", ["SHA-256 chain"], "ok", { fs: 11, sfs: 8.5 });
  s += box(714, 348, 80, 50, "Signer", ["Ed25519"], "ok", { fs: 11, sfs: 8.5 });
  s += box(714, 408, 80, 50, "Metrics", ["p50 · p95"], "ok", { fs: 11, sfs: 8.5 });
  s += box(714, 466, 80, 40, "JSON logs", [], "ok", { fs: 10.5 });
  // data
  s += box(202, 560, 176, 98, "karkhana_docs", ["kind · id · body jsonb", "version (monotonic)", "plant · machine · tag", "alert · workorder · part"], "ok", { sfs: 9.5 });
  s += box(390, 560, 150, 98, "karkhana_readings", ["one row per window", "idx (machine, ch, ts)", "retention 90 d"], "ok", { sfs: 9.5 });
  s += box(552, 560, 130, 98, "karkhana_audit", ["hash · prevHash", "append-only", "verify endpoint"], "ok", { sfs: 9.5 });
  s += box(694, 560, 106, 98, "kv + migr.", ["demand state", "signing key", "001–003"], "ok", { sfs: 9.5 });
  // edge
  s += box(18, 130, 148, 70, "Accelerometer", ["IEPE / MEMS, 12.8 kHz", "spindle housing"], "signal", { sfs: 9.5 });
  s += box(18, 208, 148, 56, "CT clamp", ["SCT-013-030, 2 kHz"], "signal", { sfs: 9.5 });
  s += box(18, 272, 148, 56, "Thermocouple", ["K-type + MAX31855"], "signal", { sfs: 9.5 });
  s += box(18, 352, 148, 104, "ESP32 node", ["ADC1 sampling", "NTP time stamps", "LittleFS queue (24)", "OTA updater", "health: RSSI, heap"], "brass", { sfs: 9.5 });
  s += box(18, 470, 148, 56, "Device simulator", ["CWRU replay"], "dim", { sfs: 9.5, dash: "4 3" });
  s += box(18, 534, 148, 56, "CSV / phone mic", ["browser import"], "dim", { sfs: 9.5, dash: "4 3" });
  s += box(18, 598, 148, 56, "Logger / PLC", ["any HTTPS client"], "dim", { sfs: 9.5, dash: "4 3" });
  // external
  s += box(834, 130, 148, 60, "WhatsApp Cloud", ["approval buttons", "morning digest"], "ok", { sfs: 9.5 });
  s += box(834, 200, 148, 60, "Anthropic Claude", ["optional; explains", "never computes"], "dim", { sfs: 9.5 });
  s += box(834, 270, 148, 60, "PVGIS · OSM", ["solar yield, roofs", "geocoding"], "dim", { sfs: 9.5 });
  s += box(834, 340, 148, 60, "Firmware host", ["signed .bin for OTA"], "dim", { sfs: 9.5 });
  s += box(834, 410, 148, 60, "Vercel Cron", ["30 2 * * * UTC"], "dim", { sfs: 9.5 });
  s += box(834, 480, 148, 60, "GitHub Actions", ["types · lint · eval", "tests · build"], "dim", { sfs: 9.5 });
  s += box(834, 550, 148, 60, "CWRU dataset", ["validation ground", "truth (public)"], "dim", { sfs: 9.5 });
  // flows: sensors to node
  s += arrow("M166,165 C178,165 178,380 166,382", "signal", { w: 1.1 });
  s += arrow("M166,236 C176,236 176,392 166,394", "signal", { w: 1.1 });
  s += arrow("M166,300 C174,300 174,404 166,406", "signal", { w: 1.1 });
  // node to ingest
  s += arrow("M166,420 C188,420 186,250 207,250", "brass", { w: 2 });
  s += badge(186, 330, 1);
  s += arrow("M166,498 C190,498 190,262 207,262", "alu", { dash: "4 3", w: 1 });
  s += arrow("M166,626 C194,626 194,268 207,268", "alu", { dash: "4 3", w: 1 });
  // config back to node
  s += arrow("M208,240 C190,240 188,372 167,372", "brass", { dash: "3 3", w: 1 });
  // ingest into pipeline
  s += arrow("M342,250 L367,248", "brass", { w: 2 });
  s += badge(354, 238, 2);
  s += arrow("M464,248 L469,248", "brass");
  s += arrow("M518,268 L518,277", "brass");
  s += arrow("M464,298 L469,298", "signal");
  s += arrow("M416,318 L416,327", "ok");
  s += arrow("M464,348 L469,348", "brass");
  s += arrow("M518,368 L518,377", "brass");
  s += arrow("M416,418 L416,427", "brass");
  s += arrow("M518,318 C540,330 540,420 520,427", "signal", { w: 1 });
  // tag to decisions
  s += arrow("M566,392 C580,392 578,250 591,250", "stop", { w: 2 });
  s += badge(578, 320, 3, "stop");
  s += arrow("M640,268 L640,277", "stop");
  s += arrow("M640,318 L640,327", "brass");
  s += arrow("M640,368 L640,377", "alu");
  s += arrow("M640,418 L640,427", "alu");
  // alerts to whatsapp
  s += arrow("M688,240 C760,180 790,165 833,160", "ok", { w: 2 });
  s += badge(770, 186, 4, "ok");
  // whatsapp to owner
  s += arrow("M900,130 L900,101 L258,101 L258,84", "ok", { w: 1.4 });
  // owner reply to webhook
  s += arrow("M214,83 L214,96 L184,96 L184,346 L207,350", "ok", { dash: "5 3", w: 1.4 });
  s += badge(184, 200, 5, "ok");
  s += arrow("M342,354 C470,354 520,352 591,348", "ok", { dash: "5 3", w: 1.2 });
  // writes to data
  s += arrow("M440,506 L440,559", "ok", { w: 1.8 });
  s += arrow("M520,506 L470,559", "ok", { w: 1.2 });
  s += arrow("M640,506 C640,530 290,530 290,559", "ok", { w: 1.2 });
  s += arrow("M754,506 L616,559", "ok", { w: 1.2 });
  s += arrow("M754,506 L746,559", "ok", { w: 1 });
  // data to stream
  s += arrow("M202,575 L180,575 L180,180 L420,180 L420,167", "signal", { w: 1.6 });
  s += badge(180, 540, 6, "signal");
  s += arrow("M420,130 L420,96 L380,83", "signal");
  s += arrow("M420,130 C470,100 560,96 600,83", "signal");
  // cron
  s += arrow("M833,440 C790,440 380,440 343,406", "alu", { dash: "3 3", w: 1 });
  // assistant to claude
  s += arrow("M688,490 C760,490 800,240 833,232", "alu", { dash: "3 3", w: 1 });
  // firmware ota
  s += arrow("M833,370 C700,670 130,690 92,457", "alu", { dash: "3 3", w: 1 });
  s += label(470, 686, "OTA firmware · server-set interval", { tone: C.faint, fs: 9 });
  // trust links
  s += arrow("M342,280 C520,200 690,200 713,250", "ok", { dash: "2 3", w: 0.9, o: 0.6 });
  return svg(1000, 700, s);
}
function architecture() {
  const body = `${fig(archDiagram(), "Figure A1. Logical architecture. Solid brass: the telemetry path. Red: escalation. Green: persistence and owner approval. Dashed: control and feedback loops (server-set interval and OTA back to the node, cron, the assistant). Numbered badges follow one fault from sensor to approval.")}
<div class="g4 tight">
  ${card(`${h3("① → ③ Detection path")}${p("The node posts a batch of windows with its device key. The gateway authenticates, rate-limits and validates; the pipeline computes features, scores them against the machine's own baseline and advances the tag.")}`)}
  ${card(`${h3("④ → ⑤ Decision loop")}${p("An escalation to ATTENTION or STOP raises one alert, drafts a priced work order and sends the owner WhatsApp approval buttons. The reply returns through a signed webhook and is written to the audit chain.")}`)}
  ${card(`${h3("⑥ Realtime fan-out")}${p("Every write bumps a monotonic store version. The SSE endpoint pushes the new version and changed tags to all screens within about a second; clients fall back to polling.")}`)}
  ${card(`${h3("Graceful degradation")}${p("No database: memory store. No WhatsApp: alerts stay on screens. No Claude: the local assistant answers. No Wi-Fi: batches wait on flash.")}`)}
</div>
${table(["Request path", "Route", "Authenticated by", "Writes"], [
  ["Telemetry", "POST /api/v1/ingest", "device key (SHA-256 lookup)", "reading, tag, baseline, daily, alert"],
  ["Owner approval", "POST /api/whatsapp/webhook", "HMAC signature + owner number", "work order, audit"],
  ["Live screens", "GET /api/v1/stream", "session cookie", "none (read)"],
], "tight")}`;
  return page({ part: PA, kicker: "A1 · Architecture", title: "System architecture", lede: "Five layers and four feedback loops: edge nodes, a delivery layer, a serverless core with separate gateway, analysis, decision and trust services, a versioned data layer, and external services that are optional rather than required.", body });
}

/* ---------------- technology map ---------------- */
function techMap() {
  const rows = [
    ["Edge firmware", "C++ on ESP32 (Arduino core), LittleFS, HTTPUpdate", "₹499 dual-core MCU with Wi-Fi and a 12-bit ADC; flash queue survives outages; OTA avoids site visits"],
    ["Signal conditioning", "IEPE conditioner or ADXL1002 MEMS; SCT-013 CT; MAX31855", "Bearing defects need ≥ 5 kHz bandwidth; a CT measures load without touching live wiring"],
    ["Web framework", "Next.js 16 App Router, React 19, TypeScript (strict)", "One codebase for pages and API; static prerendering and partial prerendering keep pages fast"],
    ["API runtime", "Vercel serverless functions (Node 22)", "Scales to zero for a small shop; no server to patch"],
    ["Validation", "Zod 4 schemas shared by client and server", "One definition of every payload; invalid data is refused with a precise error"],
    ["DSP engine", "Pure TypeScript: radix-2 FFT, FIR, Hilbert, robust stats", "No native dependencies; identical maths in browser, server and tests"],
    ["Storage", "Neon serverless Postgres over HTTP; in-memory fallback", "jsonb documents for flexibility, a time-series table for readings, append-only audit"],
    ["Realtime", "Server-Sent Events, Last-Event-ID resume", "One-way push fits the data; works through proxies; no socket server needed"],
    ["Security", "HMAC-SHA256 sessions, scrypt PINs, SHA-256 device keys, Ed25519", "Standard primitives from Node's crypto module; nothing home-made"],
    ["Messaging", "WhatsApp Cloud API (utility templates, buttons)", "Owners already live in WhatsApp; approval in one tap"],
    ["3D and motion", "three.js, React Three Fiber, drei, postprocessing, GSAP, Lenis", "Digital twins make a fault location obvious to a non-specialist"],
    ["State and sync", "Zustand with persistence; optimistic sync to /api/sync", "Works offline on the floor and reconciles when the link returns"],
    ["Assistant", "Local intent engine; optional Claude with tool use", "Answers without a key; the model may operate the UI but never invents numbers"],
    ["Quality", "node:test, Playwright, ESLint, accuracy guard in CI", "A change that lowers accuracy below 97% fails the build"],
  ];
  const deploy = (() => {
    let s = "";
    s += box(10, 20, 150, 74, "Shop floor", ["6 × ESP32 nodes", "shop Wi-Fi / 4G router"], "signal");
    s += box(210, 10, 190, 94, "Vercel (region: Mumbai)", ["Edge network + CDN", "serverless functions", "cron scheduler"], "brass");
    s += box(450, 10, 160, 94, "Neon Postgres", ["nearest Asia region", "autoscaling compute", "point-in-time restore"], "ok");
    s += box(660, 20, 150, 74, "Meta WhatsApp", ["Cloud API", "webhook to Vercel"], "ok");
    s += box(860, 20, 130, 74, "Browsers", ["owner, team, TV"], "alu");
    s += arrow("M160,57 L209,57", "brass", { w: 2 });
    s += label(185, 50, "HTTPS", { fs: 9 });
    s += arrow("M400,57 L449,57", "ok", { both: true });
    s += label(425, 50, "SQL/HTTP", { fs: 9 });
    s += arrow("M659,57 L612,80 L401,80", "ok", { both: true, dash: "4 3" });
    s += arrow("M859,57 C830,120 420,130 400,95", "signal", { both: true });
    s += label(640, 122, "SSE + REST", { fs: 9 });
    return svg(1000, 136, s);
  })();
  const body = `${table(["Layer", "Technology", "Why this choice"], rows, "tech")}
${h2("Deployment topology", "what physically runs where")}
${fig(deploy, "Figure A2. Production deployment. Functions run in the Mumbai region close to the shops, with the database one hop away in the nearest Asia region.")}
<div class="g4 tight">${stat("0", "servers to maintain")}${stat("~1 s", "screen update after a window")}${stat("90 d", "raw reading retention, daily totals forever")}${stat("4", "required settings to go live", "b")}</div>`;
  return page({ part: PA, kicker: "A2 · Technology map", title: "What runs where, and why", lede: "Every component was chosen for a shop with no IT department: nothing to host, nothing to patch, and each piece replaceable by a standard alternative.", body });
}

/* ---------------- data flow sequence ---------------- */
function sequence() {
  const L = [["Sensors", 46], ["ESP32", 150], ["Ingest API", 262], ["Pipeline", 380], ["Store", 494], ["SSE", 600], ["Screens", 700], ["WhatsApp", 806], ["Owner", 930]];
  let s = "";
  for (const [n, x] of L) s += box(x - 50, 8, 100, 30, n, [], "alu", { center: true, fs: 11.5 }) + `<line x1="${x}" y1="38" x2="${x}" y2="752" stroke="${C.faint}" stroke-opacity="0.45" stroke-dasharray="3 4"/>`;
  const X = Object.fromEntries(L);
  const msg = (a, b, y, t, tone = "alu", opts = {}) => {
    const x1 = X[a], x2 = X[b];
    const dir = x2 > x1 ? 1 : -1;
    return arrow(`M${x1 + dir * 3},${y} L${x2 - dir * 4},${y}`, tone, opts) + label((x1 + x2) / 2, y - 5, t, { fs: 9.2, tone: opts.lt });
  };
  const self = (a, y, t, tone = "brass") => arrow(`M${X[a] + 3},${y} h26 v14 h-24`, tone, { w: 1.2 }) + label(X[a] + 34, y + 10, t, { fs: 9.2, anchor: "start", bg: false });
  const frame = (x, y, w, h, t, tone = C.brass) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="none" stroke="${tone}" stroke-opacity="0.5" stroke-dasharray="5 3"/><rect x="${x}" y="${y}" width="${t.length * 6.2 + 12}" height="15" rx="3" fill="${tone}" opacity="0.85"/><text x="${x + 6}" y="${y + 11}" font-size="9.5" font-weight="700" fill="${C.bg}" font-family="Geist Mono, monospace">${t}</text>`;
  s += frame(14, 50, 974, 170, "loop · every intervalS (default 10 s)");
  s += msg("Sensors", "ESP32", 82, "12.8 kHz × 4096 · 2 kHz × 2048 · 1 Hz × 64", "signal");
  s += self("ESP32", 96, "stamp NTP time, build JSON batch, health");
  s += frame(118, 128, 260, 82, "alt · Wi-Fi down", C.inspect);
  s += self("ESP32", 152, "append to LittleFS /q (max 24)", "inspect");
  s += self("ESP32", 182, "drain queue on next 200", "inspect");
  s += msg("ESP32", "Ingest API", 230, "POST /api/v1/ingest · Bearer kk_live_…", "brass", { w: 2 });
  s += self("Ingest API", 244, "key → device → machine; bucket 30/min");
  s += self("Ingest API", 272, "zod: ≤ 8 packets, ts within ±10 min");
  s += msg("Ingest API", "Pipeline", 306, "summarise(): quality, FFT, envelope", "brass");
  s += self("Pipeline", 320, "current → state, kW, kVA, daily totals");
  s += self("Pipeline", 350, "vibration → baseline → z → strength");
  s += msg("Pipeline", "Store", 382, "addReading() + put(tag, baseline, daily)", "ok");
  s += self("Store", 396, "version += 1", "ok");
  s += frame(14, 426, 974, 196, "opt · tag escalates to ATTENTION or STOP", C.stop);
  s += msg("Pipeline", "Store", 456, "alert + draft work order (decide())", "stop");
  s += msg("Pipeline", "WhatsApp", 484, "sendApproval(template, buttons)", "stop");
  s += msg("WhatsApp", "Owner", 512, "“CNC-04: plan bearing change? ₹1.3 L at risk”", "ok");
  s += msg("Owner", "WhatsApp", 540, "taps Approve", "ok", { dash: "5 3" });
  s += msg("WhatsApp", "Ingest API", 568, "webhook · X-Hub-Signature-256 verified", "ok", { dash: "5 3" });
  s += msg("Ingest API", "Store", 600, "work order → approved · audit append", "ok");
  s += msg("Ingest API", "ESP32", 650, "200 { results, tag, config: intervalS, firmware }", "alu", { dash: "4 3" });
  s += msg("Store", "SSE", 690, "head() changed (polled every 1 s)", "signal");
  s += msg("SSE", "Screens", 718, "event: change · id: version", "signal", { w: 2 });
  s += self("Screens", 728, "pokeSync(), re-render tags", "signal");
  return svg(1000, 760, s);
}
function dataFlow() {
  const body = `${fig(sequence(), "Figure A3. Sequence of one measurement window. Frames mark the repeating loop, the offline branch and the escalation branch. The device receives its next configuration in the same response, so no inbound connection to the shop is ever needed.")}

<div class="g2">
  <div>${table(["Latency budget (one window)", "Typical"], [["Acquire vibration window", "0.32 s"], ["Build JSON + HTTPS upload (shop Wi-Fi)", "0.3–1.0 s"], ["Authenticate, validate, analyse", "< 0.05 s"], ["Store write (Postgres over HTTP)", "0.02–0.08 s"], ["SSE notice to every screen", "≤ 1 s"], ["<b>Window end → screen</b>", "<b>≈ 2–3 s</b>"], ["Escalation (3 of 5 windows at 10 s)", "≈ 30 s"]], "tight num")}</div>
  <div>${table(["Throughput, six machines", "At 10 s", "At 30 s"], [["Batches per minute", "36", "12"], ["Function calls per month", "≈ 1.6 M", "≈ 0.5 M"], ["Uplink per month", "≈ 87 GB", "≈ 29 GB"], ["Readings stored per month", "≈ 3.3 GB", "≈ 1.1 GB"]], "tight num")}
  ${note("The reporting interval is the main cost dial; the server sets it per device in every response. Each window carries its own time, energy uses the gap to the previous reading (capped at 120 s) so a replayed queue never double-counts, and readings are stored before the tag is evaluated, so history stays complete.", "Cost, idempotency, completeness")}</div>
</div>`;
  return page({ part: PA, kicker: "A3 · Data flow", title: "One window, end to end", lede: "From a vibration on a spindle housing to a tap on the owner's phone: every hop, every check and every write, in order.", body });
}

/* ---------------- data model ---------------- */
function dataModel() {
  const ent = (x, y, w, name, fields, tone = "alu") => {
    const h = 24 + fields.length * 14 + 6;
    let s = `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="#1f2324" stroke="${tone === "brass" ? C.brass : tone === "ok" ? C.ok : tone === "stop" ? C.stop : tone === "signal" ? C.signal : C.alu}" stroke-opacity="0.6"/>
<rect x="${x}" y="${y}" width="${w}" height="22" rx="6" fill="rgba(185,155,112,0.16)"/><text x="${x + 8}" y="${y + 15}" font-size="11.5" font-weight="700" fill="${C.fg}">${name}</text>`;
    fields.forEach((f, i) => {
      const key = f.startsWith("#") || f.startsWith("→");
      s += `<text x="${x + 8}" y="${y + 36 + i * 14}" font-size="9.6" fill="${key ? C.brass : C.dim}" font-family="Geist Mono, monospace">${f}</text>`;
    });
    return s + "</g>";
  };
  let s = "";
  s += ent(10, 10, 150, "Plant", ["# id", "tariff ₹/kWh", "demandRate ₹/kVA", "contractKVA", "gridEF tCO₂/MWh", "voltage, PF"], "brass");
  s += ent(10, 150, 150, "User", ["# id", "→ plantId", "role owner|sup|mistri", "phone, pinHash", "active"]);
  s += ent(205, 10, 165, "Machine", ["# id", "→ plantId", "ratedKW, ratedAmps", "rpm, bearing{n,d,D,α}", "thresholds idle/cut", "status"], "brass");
  s += ent(205, 150, 165, "Device", ["# id", "→ machineId", "keyPrefix, keyHash", "lastSeen, firmware", "rssi, heapFree", "revokedAt"], "signal");
  s += ent(415, 10, 165, "Tag", ["# machineId", "state, since", "strength, recent[10]", "evidence[], fault", "prognosis{lo,hi,r²}", "baseline{n/needed}"], "stop");
  s += ent(415, 150, 165, "Baseline", ["# machine:ch:state", "status learning|ready", "windows / needed", "stats{median,mad}", "samples (learning)"], "ok");
  s += ent(625, 10, 165, "Alert", ["# id", "→ machineId", "kind tag|demand|offline", "severity", "notified[], ackBy"], "stop");
  s += ent(625, 150, 165, "WorkOrder", ["# id", "→ machineId, part", "status draft→done", "assignee, checklist[]", "cost{planned,break}", "partsUsed[]"], "brass");
  s += ent(835, 10, 155, "Part", ["# id", "stock, min", "→ fits[component]", "moves[]"], "alu");
  s += ent(835, 120, 155, "Daily", ["# machine:date", "seconds{off,idle,cut}", "kWh, peakKVA"], "signal");
  s += ent(835, 215, 155, "SignedRecord", ["# id", "body (canonical)", "sig Ed25519", "publicKey"], "ok");
  s += ent(205, 300, 260, "karkhana_readings (time series)", ["machine_id, channel, ts  ← index", "features{rms,crest,kurtosis}", "defect{bpfoEnv,floor,…}, state", "kW, kVA, quality, deviceId"], "signal");
  s += ent(500, 300, 240, "karkhana_audit (append-only)", ["seq, ts, actor, role", "action, entity, entityId, data", "prevHash, hash = SHA-256(…)"], "ok");
  s += ent(775, 315, 215, "karkhana_docs (all documents)", ["kind, id  ← primary key", "body jsonb, version bigint"], "alu");
  s += ent(10, 300, 150, "kv", ["demand:plant", "signing-key", "seeded-v1"], "dim");
  const rel = (d) => arrow(d, "brass", { w: 1.1, o: 0.6 });
  s += rel("M160,60 L204,60");
  s += rel("M85,150 L85,106");
  s += rel("M287,150 L287,116");
  s += rel("M370,60 L414,60");
  s += rel("M370,80 C392,80 392,190 414,190");
  s += rel("M580,40 L624,40");
  s += rel("M580,90 C600,120 600,190 624,190");
  s += rel("M790,200 L834,150");
  s += rel("M790,60 C810,60 812,160 834,160");
  s += rel("M287,116 C290,200 330,250 330,299");
  s += rel("M702,262 L612,299");
  s += label(392, 132, "1 : 1", { fs: 9 });
  s += label(192, 52, "1 : n", { fs: 9 });
  s += label(602, 32, "1 : n", { fs: 9 });
  return svg(1000, 390, s);
}
function dataModelPage() {
  const body = `${fig(dataModel(), "Figure A4. Logical data model. Documents live in one jsonb table keyed by (kind, id) with a monotonic version, readings in a dedicated time-series table, and every change of consequence in a hash-chained audit table.")}
<div class="g2">
  <div>${h2("Storage contract")}
  ${table(["Operation", "Semantics"], [
    ["put(docs[])", "Atomic batch upsert; each write gets the next store version"],
    ["since(v)", "All documents changed after version v (sync and SSE)"],
    ["addReading(r)", "Insert one analysed window; memory store caps 20k per channel"],
    ["readings(q)", "Range query by machine, channel and time, newest first"],
    ["appendAudit(e)", "Computes prevHash and hash inside the same write"],
    ["pruneReadings(t)", "Deletes raw windows older than RETENTION_DAYS"],
    ["head()", "Current version; the SSE endpoint polls it once a second"],
    ["remove(kind, id)", "Soft delete for machines and devices (revocation keeps history)"],
  ])}
  ${note("A single document table keeps migrations rare while the product changes quickly; the two tables that grow without bound (readings, audit) get their own schema and indexes.")}
  </div>
  <div>${h2("API surface", "46 operations")}
  ${table(["Group", "Endpoints", "Auth"], [
    ["Ingest", "POST /v1/ingest · POST /telemetry (demo)", "device key / none"],
    ["Machines", "list, create, get, patch, delete, readings, baseline reset", "session"],
    ["Devices", "list, create (key once), rotate, revoke", "owner, supervisor"],
    ["Alerts", "list, acknowledge", "session"],
    ["Work", "work orders (assign, approve, start, check, complete), parts, stock moves, reliability", "role-based"],
    ["Plant & people", "plant settings, users", "owner"],
    ["Trust", "audit, audit/verify, records sign, verify, public key", "owner / public"],
    ["Ops", "stream (SSE), metrics, health, cron", "session / secret"],
  ])}
  <div class="g3 tight mt">${stat("3", "migrations, versioned")}${stat("jsonb", "document bodies")}${stat("SHA-256", "audit chaining", "b")}</div>
  </div>
</div>`;
  return page({ part: PA, kicker: "A4 · Data", title: "Data model, storage and API surface", lede: "Thirteen document kinds, one time-series table and one tamper-evident log. Everything the app shows can be rebuilt from these three tables.", body });
}

/* ---------------- edge hardware ---------------- */
function hardwareDiagram() {
  let s = "";
  // machine
  s += lane(8, 8, 300, 330, "Machine · spindle and cabinet", "dim");
  s += `<g transform="translate(40,50)"><rect x="0" y="0" width="230" height="120" rx="10" fill="#2a2f30" stroke="${C.alu}" stroke-opacity="0.4"/>
<rect x="150" y="20" width="70" height="80" rx="6" fill="#33393a" stroke="${C.alu}" stroke-opacity="0.4"/><text x="185" y="64" font-size="10" fill="${C.dim}" text-anchor="middle">motor</text>
<circle cx="70" cy="60" r="44" fill="#1f2324" stroke="${C.brass}" stroke-opacity="0.7"/><circle cx="70" cy="60" r="30" fill="none" stroke="${C.brass}" stroke-opacity="0.5" stroke-dasharray="4 3"/>
${Array.from({ length: 12 }, (_, i) => `<circle cx="${70 + 37 * Math.cos((i * Math.PI) / 6)}" cy="${60 + 37 * Math.sin((i * Math.PI) / 6)}" r="5" fill="${C.brassLo}"/>`).join("")}
<circle cx="70" cy="60" r="10" fill="${C.alu}" opacity="0.6"/><text x="70" y="118" font-size="10" fill="${C.dim}" text-anchor="middle">front spindle bearing</text></g>`;
  s += box(30, 190, 120, 50, "ACC", ["stud / magnet", "radial, near load"], "signal", { fs: 12, sfs: 9 });
  s += box(160, 190, 120, 50, "TC", ["under housing bolt"], "inspect", { fs: 12, sfs: 9 });
  s += box(30, 270, 250, 54, "Cabinet: one phase of the spindle drive", ["SCT-013-030 clamped around ONE conductor"], "brass", { fs: 11.5, sfs: 9 });
  s += arrow("M90,170 L90,189", "signal");
  s += arrow("M150,165 L200,189", "inspect");
  // conditioning
  s += lane(330, 8, 330, 330, "Conditioning · inside an IP54 box", "alu");
  s += box(344, 40, 150, 70, "IEPE conditioner", ["4 mA constant current", "AC-couple, gain", "→ 1.65 V mid-rail"], "signal", { sfs: 9 });
  s += box(504, 40, 142, 70, "Anti-alias RC", ["fc ≈ 5 kHz", "clamp diodes 0–3.3 V"], "signal", { sfs: 9 });
  s += box(344, 130, 150, 64, "MAX31855", ["cold-junction comp.", "0.25 °C, SPI"], "inspect", { sfs: 9 });
  s += box(344, 214, 150, 74, "CT burden + bias", ["internal burden 1 V/30 A", "10k/10k divider, 10 µF", "→ 1.65 V centre"], "brass", { sfs: 9 });
  s += box(504, 214, 142, 74, "5 V DIN PSU", ["isolated, 10 W", "TVS + fuse", "→ 3.3 V LDO"], "dim", { sfs: 9 });
  s += arrow("M150,215 C250,215 250,75 343,75", "signal", { w: 1.6 });
  s += arrow("M280,215 C310,215 320,162 343,162", "inspect", { w: 1.6 });
  s += arrow("M280,297 C310,297 320,251 343,251", "brass", { w: 1.6 });
  s += arrow("M494,75 L503,75", "signal");
  // esp32
  s += lane(680, 8, 312, 330, "ESP32-WROOM-32 node", "brass");
  s += `<rect x="700" y="40" width="270" height="200" rx="10" fill="#1d2122" stroke="${C.brass}" stroke-opacity="0.5"/>`;
  s += box(712, 52, 120, 44, "ADC1_CH0", ["GPIO36 · vib"], "signal", { fs: 11, sfs: 9 });
  s += box(712, 104, 120, 44, "ADC1_CH3", ["GPIO39 · current"], "brass", { fs: 11, sfs: 9 });
  s += box(712, 156, 120, 44, "VSPI", ["SCK18 MISO19 CS5"], "inspect", { fs: 11, sfs: 9 });
  s += box(842, 52, 116, 70, "Core 1", ["timed sampling", "micros() pacing", "4096 + 2048"], "alu", { fs: 11, sfs: 9 });
  s += box(842, 130, 116, 70, "Core 0", ["Wi-Fi, TLS", "HTTP POST", "OTA"], "alu", { fs: 11, sfs: 9 });
  s += box(712, 208, 246, 24, "LittleFS · 1.5 MB · offline queue /q", [], "dim", { fs: 10 });
  s += arrow("M646,75 L711,74", "signal", { w: 1.6 });
  s += arrow("M494,251 C600,251 620,126 711,126", "brass", { w: 1.6 });
  s += arrow("M494,162 C600,162 640,178 711,178", "inspect", { w: 1.6 });
  s += arrow("M575,214 C575,200 700,250 760,241", "dim", { dash: "3 3", w: 1 });
  s += box(712, 258, 246, 66, "Wi-Fi 2.4 GHz → HTTPS", ["POST batch every 10 s (server-set)", "≈ 56 kB JSON per batch"], "ok", { sfs: 9 });
  s += arrow("M900,200 L900,257", "ok");
  return svg(1000, 346, s);
}
function hardware() {
  const body = `${fig(hardwareDiagram(), "Figure A5. Signal chain from sensor to radio. All analog inputs are biased to the ADC's linear middle (1.65 V) and clamped; ADC1 is used because ADC2 is unavailable while Wi-Fi is active.")}
<div class="g2">
  <div>${table(["Channel", "Sensor", "Rate × window", "Resolution", "Why"], [
    ["vib_x", "100 mV/g IEPE or ADXL1002", "12.8 kHz × 4096 (0.32 s)", "Δf = 3.125 Hz", "Bearing impacts excite 2–5 kHz resonances"],
    ["current", "SCT-013-030, 1 V at 30 A", "2 kHz × 2048 (1.02 s)", "≈ 7 mA/LSB", "Load, state, kW without a meter"],
    ["temp", "K-type + MAX31855", "1 Hz × 64", "0.25 °C", "Heat confirms progression → STOP"],
  ])}
  ${note("A ₹300 MEMS board such as ADXL345/MPU6050 has a 1–2 kHz bandwidth and cannot see the 2–5 kHz resonance that bearing impacts excite, so it would miss exactly the fault this product exists to find. The kit therefore specifies ≥ 5 kHz bandwidth.", "Why not a cheaper accelerometer")}
  </div>
  <div>${h3("Sizing checks")}
  ${formula(String.raw`f_s \ge 2\,f_{max} \;\Rightarrow\; 12.8\,\text{kHz} \ge 2 \times 5\,\text{kHz}`, "Nyquist: the 5 kHz anti-alias corner sits below half the sampling rate.")}
  ${formula(String.raw`\Delta f = \frac{f_s}{N} = \frac{12800}{4096} = 3.125\ \text{Hz}`, "Bin width; BPFO at 1,060 Hz is resolved to ±1.6 Hz before interpolation.")}
  ${formula(String.raw`I_{LSB} = \frac{3.3\,\text{V}}{4095} \times 30\,\tfrac{\text{A}}{\text{V}} \approx 24\ \text{mA}`, "Raw step; averaging 2,048 samples gives an RMS resolution near 7 mA.")}
  <div class="g3 tight">${stat("≈ 56 kB", "JSON per batch")}${stat("≈ 14 GB", "uplink / machine-month at 10 s")}${stat("≈ 2.4 GB", "at a 60 s interval")}</div>
  </div>
</div>
${h2("Why an ESP32 at the edge", "alternatives considered")}
${table(["Option", "Price", "ADC for vibration", "Network", "Boot / robustness", "Verdict"], [
  ["<b>ESP32-WROOM-32</b>", "₹499", "12-bit, timed to 12.8 kHz with bias", "Wi-Fi built in, TLS", "< 1 s, no OS to corrupt", pill("chosen", "ok")],
  ["Raspberry Pi Pico W", "₹650", "12-bit, 500 kS/s, cleaner", "Wi-Fi built in", "< 1 s", pill("good alternative", "ok")],
  ["Raspberry Pi 4 + ADC HAT", "₹6,500+", "16–24-bit external", "Wi-Fi, Ethernet", "30 s, SD card wear", pill("over-specified", "inspect")],
  ["Industrial DAQ + gateway", "₹60,000+", "24-bit IEPE inputs", "Ethernet", "rugged", pill("for large plants", "inspect")],
], "tight")}`;
  return page({ part: PA, kicker: "A5 · Edge hardware", title: "Edge hardware and signal conditioning", lede: "Three sensors and one microcontroller per machine. The analog front end matters more than the processor: bandwidth, biasing and protection decide whether a fault is visible at all.", body });
}

/* ---------------- security ---------------- */
function trustDiagram() {
  let s = "";
  s += lane(8, 10, 230, 300, "Untrusted · internet", "stop");
  s += lane(258, 10, 470, 300, "Trust boundary · server", "ok");
  s += lane(748, 10, 244, 300, "Protected state", "brass");
  s += box(20, 40, 206, 48, "Device (key holder)", ["Bearer kk_live_<8hex>_<secret>"], "signal", { sfs: 9 });
  s += box(20, 100, 206, 48, "Browser (person)", ["phone + PIN → cookie"], "alu", { sfs: 9 });
  s += box(20, 160, 206, 48, "Meta webhook", ["X-Hub-Signature-256"], "ok", { sfs: 9 });
  s += box(20, 220, 206, 48, "Verifier (anyone)", ["record + signature"], "dim", { sfs: 9 });
  s += box(272, 40, 140, 48, "Prefix lookup", ["then timingSafeEqual"], "ok", { sfs: 9 });
  s += box(272, 100, 140, 48, "scrypt verify", ["N=16384, r=8, p=1"], "ok", { sfs: 9 });
  s += box(272, 160, 140, 48, "HMAC verify", ["app secret, raw body"], "ok", { sfs: 9 });
  s += box(272, 220, 140, 48, "Rate limiter", ["token bucket per IP"], "ok", { sfs: 9 });
  s += box(432, 70, 140, 60, "RBAC guard", ["owner · supervisor", "mistri · device"], "brass", { sfs: 9 });
  s += box(432, 150, 140, 60, "Zod validation", ["shape, ranges", "size limits"], "brass", { sfs: 9 });
  s += box(592, 70, 124, 60, "Handler", ["business rule", "owner-only approve"], "alu", { sfs: 9 });
  s += box(592, 150, 124, 60, "Audit append", ["prevHash → hash"], "ok", { sfs: 9 });
  s += box(592, 230, 124, 50, "Ed25519 sign", ["record body"], "ok", { sfs: 9 });
  s += box(760, 40, 220, 60, "Documents + readings", ["only reachable through handlers"], "brass", { sfs: 9 });
  s += box(760, 120, 220, 60, "Audit chain", ["append-only, verifiable"], "ok", { sfs: 9 });
  s += box(760, 200, 220, 60, "Secrets (env)", ["SESSION_SECRET, keys, PINs"], "stop", { sfs: 9 });
  for (const y of [64, 124, 184, 244]) s += arrow(`M226,${y} L271,${y}`, "alu");
  s += arrow("M412,64 C422,64 422,95 431,95", "ok");
  s += arrow("M412,124 C422,124 422,105 431,105", "ok");
  s += arrow("M412,184 C422,184 422,175 431,175", "ok");
  s += arrow("M502,130 L502,149", "brass");
  s += arrow("M572,100 L591,100", "brass");
  s += arrow("M654,130 L654,149", "ok");
  s += arrow("M716,100 L759,72", "brass", { w: 1.6 });
  s += arrow("M716,180 L759,150", "ok", { w: 1.6 });
  s += arrow("M412,244 C540,300 640,300 654,281", "dim", { dash: "3 3" });
  s += label(240, 300, "every arrow into the boundary is authenticated, limited and validated", { fs: 9, tone: C.faint, anchor: "start" });
  return svg(1000, 318, s);
}
function security() {
  const body = `${fig(trustDiagram(), "Figure A6. Trust boundaries. Credentials are verified before any business logic runs; state can only change through a handler that also appends to the audit chain.")}
<div class="g2">
  <div>${table(["Threat", "Control"], [
    ["Stolen device key", "Keys carry a random 24-byte secret, stored only as SHA-256; revoke or rotate in one click; machine comes from the key, never the body"],
    ["Forged readings to fake a fault", "Only authenticated ingest moves tags; the open demo endpoint (OPEN_INGEST) never touches tags or alerts"],
    ["PIN guessing", "10 attempts/min per IP; scrypt makes offline cracking slow; HttpOnly, SameSite cookies"],
    ["Mistri approves spend", "Role checked on the server; approve, defer and reject are owner-only in both REST and /api/sync"],
    ["Spoofed WhatsApp reply", "HMAC-SHA256 over the raw body with the app secret; sender number must equal the owner's"],
    ["Silent tampering with history", "Each audit entry hashes its predecessor; /audit/verify recomputes the chain"],
    ["Forged health certificate", "Ed25519 signature over canonical JSON; public key published for anyone to verify"],
    ["Flooding", "Per-key and per-IP token buckets; size limits on every payload"],
    ["Replayed old batches", "Measurement time must fall within ±10 minutes of server time"],
    ["Cross-plant access", "plantId travels in the signed session; every query is scoped to it"],
    ["Leaked secrets", "Environment only; .env files git-ignored; keys and PINs never logged"],
  ], "tight")}</div>
  <div>${h3("Audit chain")}
  ${formula(String.raw`h_i = \operatorname{SHA256}\!\big(h_{i-1} \,\Vert\, \operatorname{JSON}[t_i, a_i, r_i, \text{act}_i, e_i, \text{id}_i, d_i]\big),\quad h_0 = 0^{64}`, "Changing any past entry changes its hash and breaks every later link.")}
  ${h3("Session token")}
  ${formula(String.raw`\text{token} = b64(\text{payload}) \,.\, b64\big(\operatorname{HMAC}_{K}(\text{payload})\big)`, "Payload: role, name, userId, plantId, expiry. Verified in constant time.")}
  ${h3("Signed record")}
  ${formula(String.raw`\sigma = \operatorname{Ed25519.sign}\big(sk,\ \operatorname{canonical}(\text{record})\big)`, "Canonical JSON sorts keys, so the same record always signs to the same bytes.")}
  </div>
</div>`;
  return page({ part: PA, kicker: "A6 · Security", title: "Security and trust architecture", lede: "A maintenance decision spends money and stops machines, so every input is authenticated, every role is checked on the server, and every consequential change leaves a verifiable trace.", body });
}

/* ---------------- product surfaces ---------------- */
function surfaces() {
  const body = `<div class="shots">
  ${img("machine-detail.jpg", "Machines &amp; devices: a live STOP on CNC-04 with evidence against its own baseline (z ≈ 180), 72-hour trends, baselines per operating state and device health.", "wide")}
  ${img("alerts.jpg", "Alerts raised by the server pipeline, with severity and WhatsApp delivery status.")}
  ${img("floor-live.jpg", "3D plant floor with live tags overlaid on each machine.")}
  ${img("jobs.jpg", "Jobs: owner approval, assignment, checklists, completion with spares, MTBF/MTTR.")}
  ${img("diagnosis.jpg", "Diagnosis: competing hypotheses, evidence tables and the charts that prove each item.")}
  ${img("learn.jpg", "Learn: each sensor taken apart, 33 terms and six maths labs wired to the real engine.")}
  ${img("energy.jpg", "Energy: where every kWh goes, opportunities priced in rupees per year.")}
</div>`;
  return page({ part: PA, kicker: "A7 · Product", title: "The product surfaces", lede: "Twenty-nine screens on one data layer. These are captured from the running system, fed by the device simulator replaying real CWRU bearing data through the authenticated ingest path.", body });
}

export const pagesA = () => [cover(), contents(), architecture(), techMap(), dataFlow(), dataModelPage(), hardware(), security(), surfaces()];
