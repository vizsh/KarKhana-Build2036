<div align="center">

# Karkhana AI

**Know which machine will stop. Before it does.**

An agentic operating layer for India's small factories. It listens to the machines a shop already owns, proves what is wrong with evidence, prices the repair against the breakdown in rupees, waits for the owner's approval, and then helps the shop grow.

*A BUILD 2036 prototype · Frontiers: Manufacturing Renaissance · Applied & Agentic AI · Rise of New India (MSME digitisation)*

<img src="docs/media/twin-xray.gif" alt="The prototype running itself: the CNC-04 twin goes x-ray and the front bearing fails" width="100%" />

**[Watch the 4-minute film of the prototype running itself (MP4)](public/film/karkhana-story.mp4)** · or open the deployed app with `/?autoplay=1`

</div>

## For the judges: start here

| | Link | What you will find |
|---|---|---|
| **Live prototype** | **[karkhanabuild2036.vercel.app](https://karkhanabuild2036.vercel.app/)** | The working app. **No sign-in needed:** you are signed in as the Owner automatically, with full access. [Autoplay tour](https://karkhanabuild2036.vercel.app/?autoplay=1) |
| **Proof of the data path** | **[Watch the 80-second clip (MP4)](public/film/real-data-path-proof.mp4)** | A simulated ESP32 streams real CWRU bearing recordings through the authenticated device API. CNC-04 learns its baseline, goes from OK to ATTENTION to STOP, raises alerts and drafts a priced job. Labelled as simulated on screen |
| **Technical document** | **[Technicality doc (Google Drive)](https://drive.google.com/drive/folders/1sn44LWk4jF24BXoQLihi2QXK70YZO80c?usp=sharing)** | Architecture, data flow, every equation behind the decisions, hardware and costs, setup guide, measured accuracy. The same document is also [in this repository (PDF)](docs/dossier/Karkhana-AI-Technical-Dossier.pdf) |
| **Research and video** | **[Research document and video (Google Drive)](https://drive.google.com/drive/folders/1f6zmuzG1dse4rR0Bjj_zBFY_mDveb3U5?usp=sharing)** | The overall research behind the idea, and the pitch video |
| **Try it with sample files** | [public/samples](public/samples) | Real bearing vibration data and machined-part images to test [Import data](https://karkhanabuild2036.vercel.app/data) and [Visual inspection](https://karkhanabuild2036.vercel.app/vision); both screens load them with one click |

### Logins and personas

You land signed in as the **Owner**, which can use every feature. To try another persona, use the **Switch persona** bar under the top menu, or open [/signin](https://karkhanabuild2036.vercel.app/signin). Each persona signs in with one click, and the PINs are shown on screen.

| Persona | PIN | Who it is | What it can do |
|---|---|---|---|
| **Owner** (main persona) | `2036` | The shop owner | **Everything.** Every screen and action, including approving repairs (spending), plant settings, team accounts and signed records |
| **Supervisor** | `1111` | Runs the floor | Machines, device keys, baselines, alerts, assigning jobs, spares, audit log. Cannot approve spending or change plant settings |
| **Mistri** | `2222` | Technician on the machine | Alerts, starting jobs, checklists, completing jobs with parts used. Cannot assign jobs or approve spending |

Signing in by hand: choose the role, then type its PIN (digits only, for example `2036`). No phone number or name is needed.

**A five-minute path through the prototype:**
1. [Floor](https://karkhanabuild2036.vercel.app/floor): the 3D plant, with a live tag on each machine.
2. [Diagnosis](https://karkhanabuild2036.vercel.app/diagnosis): why CNC-04 is flagged, with evidence and the charts that prove it.
3. [Maintenance](https://karkhanabuild2036.vercel.app/maintenance): the repair priced against the breakdown, in rupees.
4. [Jobs](https://karkhanabuild2036.vercel.app/jobs): approval, assignment, checklists, spares and reliability.
5. [Machines & devices](https://karkhanabuild2036.vercel.app/machines): the real sensor path, with device keys, baselines and live tags.
6. [Visual inspection](https://karkhanabuild2036.vercel.app/vision): an anomaly model trained in your browser on 16 good parts. Press **Inspect all 7** to run it on the sample parts. Then [Import data](https://karkhanabuild2036.vercel.app/data), using the sample files.
7. [Learn](https://karkhanabuild2036.vercel.app/learn): the sensors and the maths, explained.
8. **Ask**, in the top bar: questions in English, Hindi or Hinglish. The assistant can also drive the app for you.


---

## Contents

1. [The problem](#the-problem)
2. [Who it is for](#who-it-is-for)
3. [What Karkhana AI does](#what-karkhana-ai-does)
4. [How the AI solves it](#how-the-ai-solves-it)
5. [Why this matters for India in 2036](#why-this-matters-for-india-in-2036)
6. [A tour of the prototype](#a-tour-of-the-prototype)
7. [What is real and what is simulated](#what-is-real-and-what-is-simulated)
8. [Architecture](#architecture)
9. [Run it](#run-it)
10. [Backend and APIs](#backend-and-apis)
11. [Datasets, sources and assets](#datasets-sources-and-assets)
12. [Project structure](#project-structure)
13. [Limitations and roadmap](#limitations-and-roadmap)

**New to the codebase, or continuing in a fresh session?** Start at [docs/context/00-INDEX.md](docs/context/00-INDEX.md). It holds eleven detailed context documents, covering features, architecture, digital twins, the UI audit and the roadmap, in reading order.

---

## The problem

India wants manufacturing to be **25% of GDP by 2035**, up from roughly 12 to 17% today [5][6]. That growth has to come from the long tail of small factories, and they run blind:

- **75%** of Indian manufacturing establishments have **fewer than five paid workers**; in the US the figure is 38% [8].
- **MSMEs make 35.4% of manufacturing output and 48.6% of exports** [12].
- About **15% of Indian MSMEs use AI**, against 35 to 40% in manufacturing in China, Germany and the US [18].
- **Wages are rising faster than productivity.** Pay for hired manufacturing workers grew 16% in 2023-24 [9]. If productivity does not keep pace, the cost advantage erodes before scale arrives. That is the middle-income trap: 108 countries are stuck in it, and only 34 have escaped since 1990 [1].

On a typical shop floor in Pithampur, Ludhiana or Coimbatore, it looks like this:

| What happens | What it costs |
|---|---|
| A spindle bearing starts to spall. Nobody notices until it seizes on a Tuesday afternoon. | An express part, an emergency technician, a scrapped part, a missed delivery. In the demo model, a breakdown costs **₹1,53,900** against **₹24,000** for a planned Sunday repair. |
| The technician (mistri) diagnoses by ear. Breakdown history lives in a paper register. | There is no evidence, no trend, and no learning from the last failure. |
| The air compressor runs 90% of the time because of leaks nobody can hear over the machines. | Electricity is the bill that grows quietly. Energy is up to **40% of production cost** in energy-intensive MSME sectors [15], and **motors use 72% of industrial electricity** [16]. |
| The roof is bare, and nobody has priced solar for this building. | It is a missed investment the owner cannot evaluate. |

**The hardware is no longer the barrier.** Indian vendors list CNC and OEE monitoring kits at **₹5,000 to ₹37,500 per machine** [22]. The missing pieces are:

- **interpretation:** what is wrong, with evidence
- **decision:** is it worth stopping for, in rupees
- **action:** the window, the part and the approval

Global predictive-maintenance tools (Siemens Senseye, Augury, Tractian) sell dashboards to reliability engineers at enterprise prices [20][23]. Indian service vendors quote ₹8 to 20 lakh for an assessment [21]. **Nobody delivers decisions to a non-expert owner, on legacy machines, at a price per machine.**

## Who it is for

| User | Where they are | What Karkhana gives them |
|---|---|---|
| **Shift supervisor** (primary) | At a desktop during the shift | Which machine is at risk, why, and what to do before it costs a delivery |
| **Owner** | On a phone, often in Hindi; approvals usually happen on WhatsApp | A tag to approve or defer, the rupee comparison, and the evidence on one screen |
| **Technician (mistri)** | On the floor | The next inspection step, the part to fit, and the work order |
| **The shop's future** | The roof, the meter, the line | Rooftop solar on its real building, energy waste, and where the line loses output |

The demo plant is a typical **auto-component job shop**: six machines, a hero vertical machining centre (CNC-04), a CNC lathe, a screw compressor and a rooftop that could carry 13 kWp of solar.

## What Karkhana AI does

<img src="docs/media/twins-grid.jpg" alt="Four digital twins: CNC-04 in x-ray, CNC-04 exploded, the compressor with leaking header, the rooftop PV array in thermal view with a hot string" width="100%" />
<sub>Inside the twins: CNC-04 in x-ray with the failing bearing · CNC-04 exploded into parts · COMP-06 with a leaking air header · PV-ROOF in thermal view with a hot string.</sub>

```
listen ──► explain ──► decide ──► approve ──► repair ──► learn ──► grow
```

1. **Listen.** Three clip-on sensors per machine: an accelerometer, a current clamp and a thermocouple. They cost under ₹40,000 at Indian listings. There is no PLC or rewiring. A phone accelerometer works as a zero-cost first sensor, and any logger can post to the ingest API.
2. **Explain.** A deterministic signal-processing and diagnosis engine finds the fault and shows the signal that proves it, against **this machine's own baseline**, with alternatives and limitations.
3. **Decide.** Planned repair against breakdown, priced with explicit formulas the owner can change. Line throughput shows what a stoppage costs in parts.
4. **Approve.** The machine hangs an inspection tag, the physical object Indian shops already use. The owner approves by **tearing the stub** on their phone, in Hindi or English. Nothing is ever ordered without that.
5. **Repair and learn.** A work order, a repair outcome and a new baseline close the loop.
6. **Grow.** Rooftop solar planned on the shop's real OpenStreetMap roof with PVGIS yield and a 25-year return. Energy flows show where kilowatt-hours are wasted.

## How the AI solves it

Karkhana uses AI where it is trustworthy and auditable, and refuses to use it where it would invent numbers.

| Layer | What it is | Why it matters for an MSME |
|---|---|---|
| **Signal intelligence** | Real DSP in TypeScript, running in the browser and on the server: FFT, Hilbert envelope analysis, band-pass filtering, STFT, kurtosis, crest factor, and bearing defect frequencies from geometry. It is validated against published CWRU bearing data: the BPFO line is about 237 times the noise floor on a real outer-race fault. | It finds a bearing spall weeks before a human can hear it, from a ₹2,000 accelerometer. |
| **Explainable diagnosis** | A ten-step pipeline: validate, operating state, features, baseline (8 healthy windows at matched speed, load and feed), robust z-scores, rule-weighted hypotheses, evidence, risk, decision, approval. Evidence strength is a score, **never a fake probability**. | An owner can see why, and a technician can check it. It is not a black box. |
| **Prognosis (experimental)** | Exponential and power-law trend fits give a time-to-alarm band, compared with the planned repair window. | "Order the part now; the Sunday window may be too late." |
| **Decision intelligence** | Planned against breakdown, with sensitivity; a discrete-event line model finds the bottleneck by experiment. | The answer is in rupees and lost parts, not in g or sigma. |
| **Agents** | Scripted agents (signal analyst, diagnostic, machine specialist, energy, solar, risk, planner) take turns reading live engine and twin values and narrating them with links to the evidence. **No language model is called, and no number is invented.** | Agentic workflow without hallucination risk; each step is auditable. |
| **Digital twins** | Four high-detail 3D twins whose parts are addressable. The evidence lights up the exact component, and 13 failure scenarios replay from first symptom to repair. | The supervisor sees where the fault is, not just a chart. |
| **Computer vision and OCR** | In-browser OCR (Tesseract.js) reads a machine nameplate photo to onboard it; classical vision screens parts. | Onboarding a legacy machine takes a photo, not a consultant. |

**Honesty is designed in.** Every value carries one of four provenance marks: **Observed, Calculated, Inferred, Simulated**. Synthetic data is labelled wherever it appears.

## Why this matters for India in 2036

- **Productivity is the way out of the middle-income trap.** The economies that escaped did so by systematically raising manufacturing productivity [1]. Unplanned downtime, energy waste and quality loss are the hidden leaks on an MSME floor. Karkhana makes each one visible, costed and actionable.
- **China+1 needs reliable suppliers.** India's share of global manufacturing exports has been flat at about 1.7 to 1.8% for a decade while Vietnam's roughly doubled [4]. Missed deliveries caused by breakdowns cost a small supplier the next order.
- **Built for India, not translated to it:**
  - It is panel-first and works on legacy machines.
  - Rupee formatting, an owner phone in Hindi, and the inspection-tag metaphor shops already use.
  - Solar planned on the true sun path over Indore with real OSM roofs and PVGIS yield.
  - It works offline and syncs when the network returns.
- **It scales like UPI, not like enterprise software.** A per-machine price, a phone approval and a shared plant record across devices. The goal is that millions of small units can adopt it without an IT team.
- **Open data, open methods.** CWRU bearing data, OpenStreetMap, PVGIS, the NOAA solar algorithm and CC0 assets. The engine is inspectable code.

## A tour of the prototype

### It demonstrates itself
Nobody needs to present it. **Watch it work** on the landing page (or the top bar, Ctrl K, or `/?autoplay=1`) starts a three-minute film that drives the real app. A cursor moves and clicks, pages scroll, and chapter cards and captions tell the story: the failing bearing, the twin, the stethoscope sound, the diagnosis, the money, the owner's approval, OEE, the demand peak and the before-and-after month. Narration is optional. **`/story`** then plays one month at the plant with and without Karkhana, every number computed by the engines.

**Pick your tour** on the landing page for a shorter film made for the owner, the supervisor or an evaluator, in English or Hindi. Links open any chapter directly (`/?autoplay=1&tour=owner&chapter=2&lang=hi`). On `/story`, **Bring your own plant** reruns the numbers for your shop and turns the result into a card to share on WhatsApp. On the floor, **Spot the fault** gives a first-time visitor 30 seconds to find the failing machine. On an expo screen, `/andon?kiosk=1` alternates the andon board with the film.

<img src="docs/media/plant-flythrough.gif" alt="Autopilot on the plant floor: heat map on, flying to CNC-04" width="100%" />

### Landing: the story in one scroll
A pinned, scroll-scrubbed 3D sequence. The CNC-04 turns x-ray, the failing bearing ignites with a live BPFO readout, and the machine explodes into its parts. Then sourced figures, a gallery of real twin renders, a bento of six live instruments running the product's own code, and stacked decision cards.

| | |
|---|---|
| <img src="docs/context/screenshots/after/landing-02.png" alt="Landing hero: bearing close-up in x-ray with the live envelope reading" /> | <img src="docs/context/screenshots/after/landing-06.png" alt="Landing: scrubbed statement with sources" /> |

### The plant: `/floor`
A detailed steel portal-frame shed. It has high-bay lights, cable trays, the blue compressed-air ring main, MCC panels, racking, workers in PPE, and a tote trolley following the real production route. Machines carry status halos and beacons; a heat map shows surface temperatures. There is a fly-through tour, and clicking a machine flies to it and opens its twin.

| | |
|---|---|
| <img src="docs/context/screenshots/after/floor.png" alt="3D plant floor with six machines, labels and status" /> | <img src="docs/context/screenshots/after/floor-flyin.png" alt="Flying into CNC-04 with the heat map on and the Open the digital twin panel" /> |

### Digital twins: `/twins/[machine]`
Four machines and 13 failure scenarios, each moving through normal, degrading, fault and repaired. There are x-ray, exploded and thermal views, a replay timeline, live channel traces with warn and alarm lines, clickable parts with health and temperature, and a "what is happening, why, what to do" story at every stage.

| CNC-04, vertical machining centre | COMP-06, screw compressor |
|---|---|
| <img src="docs/context/screenshots/after/twins.png" alt="CNC-04 twin with stage story and engine channels" /> | <img src="docs/context/screenshots/after/twin-comp-06.png" alt="Compressor twin with air-leak scenario" /> |
| **LATHE-05, turning centre** | **PV-ROOF, 13.2 kWp array** |
| <img src="docs/context/screenshots/after/twin-lathe-05.png" alt="Lathe twin with chuck imbalance scenario" /> | <img src="docs/context/screenshots/after/twin-pv-roof.png" alt="Rooftop PV twin with real sun path" /> |

| Twin | Scenarios |
|---|---|
| CNC-04 | Front bearing spall · Ball-screw nut wear · Spindle chiller failure · Coolant pump wear |
| LATHE-05 | Chuck imbalance · Insert flank wear · Chuck clamp pressure loss |
| COMP-06 | Air leaks in the header · Oil cooler fouling · Motor drive-end bearing |
| PV-ROOF | Dust soiling · String 3 bypass-diode failure · Inverter thermal derating |

### New showcase elements
- **3D spectral waterfall:** 30 days of envelope spectra from the engine, drawn as a lit terrain. The bearing-fault ridge rises out of the noise floor day by day.
- **Flowing energy Sankey:** particles proportional to power stream through every link, and losses glow warm.
- **Spoken shift briefing:** a 40-second plant briefing in English or Hindi, written from live engine values and read aloud by the browser (Web Speech API), with captions.

| 3D spectral waterfall (`/diagnosis`, `/signals`) | Flowing energy Sankey (`/energy`) |
|---|---|
| <img src="docs/context/screenshots/after/waterfall.png" alt="3D waterfall of envelope spectra over 30 days" /> | <img src="docs/context/screenshots/after/energy-flow.png" alt="Energy Sankey with flowing particles" /> |

### Beyond predictive maintenance
The same clamp that catches a failing bearing also measures productivity, energy and carbon.

- **OEE from one current clamp** (`/oee`): availability, performance and quality per machine, classified from spindle current alone. It shows the six big losses and replays the day, and a "check against truth" toggle shows how often the classifier is right (about 90 to 94%).
- **Demand guard** (`/energy`): Indian industrial bills charge for the highest 15-minute demand of the month. The plant peaks when everything restarts after a break; staggering restarts by six minutes takes the peak from 92 to 80 kVA.
- **Carbon ledger** (`/carbon`): grams of CO₂e per bracket, by operation, for export buyers. It exports a fingerprinted statement. The EU's carbon border mechanism already covers iron and steel.
- **Machine health record** (`/record`): the owner chooses what to share with a lender, insurer or buyer. It is sealed with a SHA-256 fingerprint, and anyone can verify it.
- **Andon board** (`/andon`): a shop-floor TV view readable from across the shed.
- **Listen** (`/signals`): hear the bearing the way a mistri does with a stethoscope.
- **Follow alerts** (`/floor`): the plant camera flies to the machine an agent flags.

| OEE from a current clamp | Andon board |
|---|---|
| <img src="docs/context/screenshots/after/oee.png" alt="OEE workspace with machine rings and the day ribbon" /> | <img src="docs/context/screenshots/after/andon.png" alt="Andon board for a shop-floor TV" /> |
| **Carbon ledger** | **Machine health record** |
| <img src="docs/context/screenshots/after/carbon.png" alt="Carbon ledger per bracket" /> | <img src="docs/context/screenshots/after/record.png" alt="Machine health record with fingerprint" /> |

### From evidence to approval
| Guided incident walkthrough (`/diagnosis`) | Live agent feed (Agents button) |
|---|---|
| <img src="docs/context/screenshots/after/walkthrough.png" alt="Incident walkthrough step one" /> | <img src="docs/context/screenshots/after/agent-feed.png" alt="Agent activity drawer over Diagnosis" /> |

| Repair decision (`/maintenance`) | Owner phone (`/owner`) |
|---|---|
| <img src="docs/context/screenshots/after/maintenance.png" alt="Repair decision model" /> | <img src="docs/context/screenshots/after/owner-mobile.png" alt="Owner phone approval" width="260" /> |

### Every tool

| Route | Tool |
|---|---|
| `/` | Landing page with the scroll story |
| `/floor` | 3D plant with heat map, tour and click-to-fly |
| `/twins/[machine]` | Digital twins and failure replay |
| `/live` | Streaming oscilloscope, plant strips and the device ingest API |
| `/inspect` | CNC-04 inspection bench and ball-screw lab |
| `/signals` | Signal workbench: simulation, real CWRU data, imports or your phone's accelerometer |
| `/diagnosis` | Hypotheses, evidence, time-to-alarm band and incident walkthrough |
| `/maintenance` | Planned vs breakdown, suppliers, tear-tag approval, repair outcome |
| `/owner` | Owner phone in Hindi or English, synced across devices |
| `/flow` | Discrete-event line model with bottleneck by experiment |
| `/oee` | OEE from a current clamp, with the six big losses |
| `/carbon` | Carbon ledger per part, with an exportable statement |
| `/record` | Tamper-evident machine health record |
| `/andon` | Shop-floor TV board |
| `/story` | Before and after: one month with and without Karkhana |
| `/energy` | Energy flows and losses |
| `/growth` | Rooftop solar on real OSM buildings with PVGIS yield and ROI |
| `/onboard` | Add a machine by nameplate OCR |
| `/data` | CSV/JSON import workbench |
| `/vision` | Visual inspection |

**Ctrl K** opens a command palette anywhere in the plant. **Normal / Degraded** in the top bar switches the hero scenario.

## What is real and what is simulated

| Area | Real | Simulated or assumed |
|---|---|---|
| Signal processing | FFT (radix-2, Hann, scalloping-corrected), Hilbert envelope, band-pass FIR, STFT, RMS, peak, crest, kurtosis, bearing defect frequencies; checked against a known tone and the published CWRU BPFO (107.4 Hz) | CNC-04 vibration, current and temperature come from a deterministic physical model (`lib/engine/sim.ts`) |
| Ball screw | Backlash is recovered from the signals exactly (6.0 µm normal, 48.0 µm degraded) | The axis, play, servo lag and friction are a model |
| Diagnosis | A deterministic, inspectable pipeline | Bearing geometry is an assumption; thresholds have not been validated on field failures |
| Real datasets | CWRU healthy and outer-race recordings analysed by the same pipeline | |
| Twins | Bearing and ball-screw channels come from the engine | Lathe, compressor and PV channels are model-based with stated physics |
| Decisions | Explicit formulas and sensitivity | All rupee inputs are hypothetical until the owner enters their own |
| Agents | Every number comes from the engine or a twin | The activity-feed agents are scripted |
| Ask your plant | Answers only from engine facts, each claim cited; Claude Opus 5.5 when `ANTHROPIC_API_KEY` is set | Without a key, an offline matcher quotes the same facts |
| Roles and approvals | Signed HttpOnly session; the server refuses approvals from anyone but the owner | Demo PINs are public on the hosted prototype |
| WhatsApp alerts | WhatsApp Business Cloud API send and signed webhook; the owner's tap updates the work order | Without credentials, a preview and a wa.me link |
| Prognosis | Least-squares trend fits with 90% slope ranges | Labelled experimental; not a validated remaining-useful-life model |
| Phone sensor and telemetry API | Real samples, server-side DSP | Uncontrolled mounting; phone sample rates cannot reach bearing frequencies |
| Solar | OSM footprints, NOAA sun position, shadow geometry, PVGIS 5.3 | Module spec, missing building heights, cost and tariff are editable demo values |
| Procurement | | A demo catalogue; nothing is ordered |
| Landing figures | Quoted from the named sources below | |

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[Workspaces<br/>React 19 + Tailwind + Motion]
    R3F[3D twins and plant<br/>R3F + drei + postprocessing]
    Engine[Engine<br/>sim · dsp · analyze · decision<br/>prognosis · flow · twins · agents]
    Store[Zustand store<br/>localStorage]
    Sync[Sync client<br/>outbox + poll]
  end
  subgraph Server[Next.js route handlers]
    API["/api/sync · /api/telemetry · /api/health"]
    DB[(Plant store<br/>Postgres or memory)]
    Proxy["/api/pvgis · geocode · buildings"]
  end
  Device[ESP32 · logger · phone] --> API
  UI --> Engine
  R3F --> Engine
  UI --> Store <--> Sync <--> API --> DB
  UI --> Proxy --> Ext[PVGIS · Nominatim · Overpass]
```

- **The engine is pure, isomorphic TypeScript.** The same code runs in the browser, on the server for device telemetry, and in Node for the engine checks.
- **It is deterministic.** Seeded randomness makes every demo and test repeatable.
- **The 3D is procedural.** Every machine is code with addressable components. Lighting is image-based with HDRI, and there is adaptive quality with a low-end fallback.

The full detail is in [docs/context/04-architecture.md](docs/context/04-architecture.md).

**Stack:**
- Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4
- Three.js, React Three Fiber, drei, @react-three/postprocessing
- GSAP ScrollTrigger, Lenis, Motion
- Zustand, Zod, Neon serverless Postgres
- MapLibre GL, Tesseract.js, Papa Parse
- Playwright
- Fonts: Geist, Geist Mono, Barlow Condensed and Mukta (Hindi)

## Run it

```bash
npm install
npm run dev              # http://localhost:3000
npm run check:engine     # DSP, diagnosis, prognosis, line model and twin scenario checks
npm run build && npm test  # production build and 27 Playwright smoke tests
```

**Deploy to Vercel:** import the repository as a Next.js project. Nothing is required to run it.

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` (or `POSTGRES_URL`) | No | Postgres for a durable plant record, for example Neon through the Vercel Marketplace. Without it, the shared record lives in server memory, and the UI says which mode is active. |

Maps, geocoding, buildings and PVGIS use public services that need no key.

## Trust, roles, alerts and real hardware

- **`/validation`**: the engine's measured accuracy in the app: 99.4% on 180 unseen simulated runs (97.8% with feed varied, 86.7% in a stricter drift test), 14 of 14 real CWRU windows separated, OEE classifier agreement, and a button that runs 30 fresh tests in your browser. Regenerate with `npx tsx scripts/eval-accuracy.ts`.
- **Roles (`/signin`)**: owner, supervisor and mistri. Only the owner can approve, defer or reject, and the server enforces it. Demo PINs on the hosted prototype: owner 2036, supervisor 1111, mistri 2222.
- **WhatsApp alerts**: from the repair screen, the supervisor sends the decision to the owner with Approve / Defer / Reject buttons; the owner's tap updates every screen. Configure the WhatsApp Business Cloud API in `.env` (see `.env.example`).
- **Ask your plant**: a side panel (top bar, "Ask") that answers in English or Hindi, by text or voice, only from the engine's facts, citing each one. Uses Claude Opus 5.5 with server-side refusal fallback when `ANTHROPIC_API_KEY` is set.
- **Real hardware**: ESP32 firmware in `firmware/esp32-karkhana/`, wiring, calibration and a proof-clip shot list in [docs/hardware](docs/hardware/README.md), and `scripts/device-sim.ts` to stream real CWRU bearing windows into `/live` without hardware.

## Real data path and operations

Real devices now drive the product end to end ([details](docs/context/13-backend.md)):

- **Device ingest** `POST /api/v1/ingest` with a per-device key (shown once, stored hashed, revocable): batched vibration, current and temperature windows plus device health.
- **Server pipeline**: per-machine baselines for each operating state, robust z-scores, a debounced tag state machine with hysteresis, prognosis on stored history, OEE time-in-state and energy from the current clamp, and a 15-minute demand guard.
- **Alerts and work**: escalations raise alerts, draft a priced work order and message the owner on WhatsApp; **Jobs** covers assignment, checklists, completion with parts taken from the spares shelf, and MTBF/MTTR.
- **Machines & devices** page with live tags, baseline progress, 72-hour history charts and device health; **Alerts**, **Jobs**, **Settings** (plant, people, audit chain, metrics) and **Developers** (OpenAPI).
- **Trust**: named accounts (phone + scrypt-hashed PIN), server-side role checks, a hash-chained audit log with verification, Ed25519-signed health records, rate limits.
- **Realtime and ops**: Server-Sent Events, daily cron (offline sensors, retention, WhatsApp morning summary), metrics, versioned Postgres migrations, CI with an accuracy guard and end-to-end backend tests.
- **Firmware v2** with the device key, NTP timestamps, an offline queue on flash and over-the-air updates; `npm run sim` streams real CWRU bearing data through the whole path without hardware.

## Backend and APIs

| Route | What it does |
|---|---|
| `GET /api/sync?since=N` | Work orders, timeline events and control markers changed after version N |
| `POST /api/sync` | `{ ops: [...] }`: upsert work orders and events, or reset (Zod-validated). Approve, defer and reject require an owner session. |
| `GET/POST/DELETE /api/session` | Role sign-in (owner, supervisor, mistri) with a PIN; sets a signed HttpOnly cookie |
| `POST /api/ask` | "Ask your plant": a question plus the engine's facts; returns a cited answer (Claude Opus 5.5, or offline) |
| `POST /api/whatsapp/notify` | Sends the repair decision to the owner on WhatsApp with Approve / Defer / Reject buttons |
| `GET/POST /api/whatsapp/webhook` | Meta verification and the owner's button tap (signature and sender checked) |
| `POST /api/telemetry` | One device packet (up to 65,536 samples). The server runs the product's DSP and stores the channel's latest summary. |
| `GET /api/telemetry` | Latest summary per machine and channel |
| `GET /api/health` | Liveness, storage mode, last ingest age, integrations |
| `/api/v1/*` | Machines, devices, ingest, alerts, work orders, parts, reliability, plant, users, audit, records, stream, metrics: see `/developers` or `public/openapi.json` |
| `GET /api/pvgis`, `/api/geocode`, `/api/buildings` | Proxies for PVGIS, Nominatim and Overpass, with fallbacks |

```bash
curl -X POST http://localhost:3000/api/telemetry -H "content-type: application/json" \
  -d '{"machineId":"cnc-04","channel":"vib_x","unit":"g","fs":12800,"rpm":6000,"samples":[0.01,-0.02,0.03]}'
```

An approval on the owner's phone reaches the desk on any device within a few seconds. The browser keeps working offline and flushes its queue when the server returns.

## Datasets, sources and assets

**Datasets and services:**

| Item | Source | Licence | Used for |
|---|---|---|---|
| CWRU Bearing Data Center, files 97 and 130 | engineering.case.edu/bearingdatacenter | Public research data; cite CWRU | Real healthy and outer-race recordings |
| OpenStreetMap buildings, Indore demo area | openstreetmap.org via Overpass | ODbL | Roof footprints (1,476) and live search |
| OpenFreeMap "liberty" | openfreemap.org | Free; OSM ODbL | Base map |
| Nominatim | nominatim.openstreetmap.org | Usage policy | Location search |
| PVGIS 5.3 | EC Joint Research Centre | Free public API | Solar yield (cached fallback 1,532 kWh/kWp/yr) |
| HDRIs and PBR textures | Poly Haven (Sergej Majboroda, Greg Zaal, Rob Tuytel, Amal Kumar) | CC0 | 3D lighting and materials (`public/assets/ASSETS.json`) |

**Research sources** (full list in the planning workspace):

1. World Bank, World Development Report 2024: the middle-income trap
4. India Briefing / S&P Global; World Bank via Deccan Herald: export shares
5. PIB backgrounder on manufacturing
6. Rhodium Group, *Can India Finally Realize Its Manufacturing Ambitions*
8. Swarajya, "India's productivity problem lies in its smallest factories"
9. MoSPI ASUSE 2023-24 press note
12. PIB MSME factsheet, 2026
15. TERI MSME cluster mapping; BEE sector energy mapping reports
16. IEA 4E Electric Motor Systems policy brief, 2025
18. Analytics India Magazine on MSME AI adoption
20. TechCrunch on Infinite Uptime
21. Opsio predictive maintenance pricing, India
22. Analytics India Magazine on Leanworx; IndiaMART monitoring kit listings
23. Siemens Industrial Copilot maintenance offering

**3D:** the machines, the shed and every prop are procedural geometry written for this project. The PV cell sheet, hazard stripes and HMI screens are generated in code.

## Project structure

```
app/                    routes, one per workspace; app/api/* route handlers
components/
  landing/              scroll story, hero scene, live-instrument bento
  three/                VMC model, plant scene, kit (canvas, quality, textures, parts, rig)
  three/models/         lathe, compressor, PV array
  three/plant/          the factory building, services, people, heat map
  twins/                twin viewer
  shell/                top bar, command palette, agent feed, sync
  floor/ live/ inspect/ signals/ diagnosis/ maintenance/ owner/ flow/ energy/ growth/ onboard/ data/ vision/
lib/
  engine/               sim, dsp, analyze, decision, prognosis, flow, agents, trend
  twins/                scenario framework and 13 scenarios
  agents/               agent activity feed
  server/               plant store, API contracts, server-side telemetry DSP
docs/context/           eleven context documents and before/after screenshots
scripts/                engine checks, data and asset fetch
tests/ shots/           Playwright smoke tests and screenshot sweeps
```

## Limitations and roadmap

**Limitations, stated plainly:**
- The demo plant, suppliers and prices are synthetic.
- The 3D models are proportioned like real machines but are not CAD-accurate.
- Fault thresholds have not been validated on field failures.
- There are no user accounts yet; anyone with the link can approve or reset.
- Sync polls every 2.5 seconds rather than pushing.

**Next** (detail in [docs/context/10-changelog-and-roadmap.md](docs/context/10-changelog-and-roadmap.md) and the ideation in [docs/context/11-ideation.md](docs/context/11-ideation.md)):
- A real ESP32 pilot posting to the ingest API.
- Field validation with owners in Indore and Pithampur.
- WhatsApp approvals.
- Unify the Energy Sankey with the shift simulation.
- Carbon accounting for export buyers.
- OEE and shift planning.
- Authentication and roles.
