# Karkhana AI

Industrial intelligence for factories that cannot afford to operate blind. This is a BUILD 2036 prototype: a working web application that takes a small Indian machining shop from "a tag on a machine" to evidence, a costed decision, an approved work order and a rooftop-solar plan.

**Everything runs without an LLM key, physical sensors, a PLC, a paid API or a live supplier.** Simulated values are labelled **Simulated** wherever they appear. Every value carries one of four provenance marks: Observed, Calculated, Inferred, Simulated.

## Start here

New to the codebase, or picking it up in a fresh session? Read [docs/context/00-INDEX.md](docs/context/00-INDEX.md). It links the overview, features, tech stack, architecture (with diagrams), frontend, backend and data, digital twins, setup and deploy, UI audit, and changelog and roadmap, in reading order.

## Run it

```bash
npm install
npm run dev            # http://localhost:3000
npm run build && npm test   # production build + Playwright smoke tests
npm run check:engine   # DSP and diagnosis sanity checks
```

**Deploy to Vercel:** import the repository as a Next.js project. Nothing is required to run it. Add a Postgres database to make the plant record durable.

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` (or `POSTGRES_URL`) | No | Postgres connection string, for example from Neon through the Vercel Marketplace. The table and sequence are created on first use. Without it, the shared record lives in server memory, which can reset when a serverless instance is recycled; the UI says which mode is active. |

Maps, geocoding, buildings and PVGIS use public services that need no key.

## Backend

Route handlers in `app/api/`, storage in `lib/server/`:

| Route | What it does |
|---|---|
| `GET /api/sync?since=N` | Work orders, timeline events and control markers changed after version N. |
| `POST /api/sync` | `{ ops: [...] }`: upsert work orders and events, or reset. Validated with Zod (`lib/server/contracts.ts`). |
| `POST /api/telemetry` | One packet from a device (up to 65,536 samples). The server runs the product's DSP (quality, RMS, kurtosis, FFT peaks, envelope at the bearing defect frequencies when rpm and geometry are given) and stores the channel's latest summary. |
| `GET /api/telemetry` | Latest summary per machine and channel. |
| `GET /api/health` | Liveness, storage mode and version. |
| `GET /api/pvgis`, `/api/geocode`, `/api/buildings` | Proxies for PVGIS, Nominatim and Overpass, with fallbacks. |

Every write takes the next version number, so clients poll for "what changed since N". The browser keeps working offline on local state and flushes its queue when the server returns (`lib/sync.ts`). An approval on the owner's phone reaches the desk on any device within a few seconds.

```bash
curl -X POST http://localhost:3000/api/telemetry -H "content-type: application/json"   -d '{"machineId":"cnc-04","channel":"vib_x","unit":"g","fs":12800,"rpm":6000,"samples":[0.01,-0.02, ...]}'
```

## The demo path (about 3 minutes)

The landing page (`/`) tells the story first: a scroll-driven 3D CNC-04 that moves through exterior, sensors, cutaway, thermal and exploded views; three sourced figures; a live engine lab (wear the bearing and watch the real DSP and diagnosis re-run); a cost dial; a rooftop with Indore's true sun path; and an index of every tool. **Enter the plant** goes to the floor. Inside the plant, **Ctrl K** opens a command palette.

1. **Floor** (`/floor`): a 3D shop with six machines. CNC-04 and the compressor carry inspection tags. Select a nameplate to fly to it.
2. **Inspect** (`/inspect`): the CNC-04 model.
   - Six modes: exterior, cutaway, exploded, motion, sensors and thermal.
   - Select a peak in the envelope spectrum. It is associated with the outer-race defect frequency, and the front spindle bearing highlights in the model with a leader line to the chart.
   - The ball-screw lab changes backlash, wear, feed, load and stroke. Axis position, error, load and vibration follow the model.
3. **Diagnosis** (`/diagnosis`): ranked hypotheses. Each shows its evidence against this machine's own baseline, alternatives, data limitations and the next inspection, plus a scripted agent investigation timeline.
   - An **experimental time-to-alarm band** extrapolates the outer-race envelope trend to the simulated end-of-wear level, and says when the planned repair window falls after it.
4. **Maintenance** (`/maintenance`):
   - Compare planned repair against a breakdown scenario using explicit formulas, adjustable inputs and a sensitivity chart.
   - Choose suppliers from the demo catalogue.
   - Tear the tag stub (drag it down) or press Approve. State commits first, then the stub falls. A work order is created and the timeline updates.
   - Record the repair outcome to close the loop.
   - **Owner phone** (`/owner`): open it in a second tab or a narrow window. It shows the pending tag, the cost comparison, the evidence and the urgency estimate, in English or Hindi. Approving there (button or stub tear) updates the desk tab within a moment, through browser storage events.
5. **Growth Lab** (`/growth`):
   - Indore industrial area with OpenStreetMap buildings in 3D, and the largest nearby roof pre-selected.
   - Panel layout with setbacks, tilt, row spacing and drawable exclusions.
   - Real sun position for any date and time, with ground shadows and neighbour shading on panels.
   - PVGIS yield, a daily profile and a 25-year ROI.
   - An exploratory floor-layout planner.

Twins: `/twins/cnc-04`, `/twins/lathe-05`, `/twins/comp-06` and `/twins/pv-roof` replay 13 failure scenarios from first symptom to repair, with x-ray, exploded and thermal views. The plant floor links to each twin. In the plant, the Agents button opens a live agent feed, and Diagnosis has a guided incident walkthrough.

Other workspaces:
- **Live console** (`/live`): rolling vibration for every machine, a streaming oscilloscope on CNC-04 (timebase, gain, edge trigger, run/stop, live Vpp, RMS and frequency), and the device ingest panel with a working example request.
- **Line flow** (`/flow`): a seeded discrete-event model of the five-station bracket line with buffers, random cycle times and breakdowns. It finds the bottleneck by experiment (each station 10% faster in its own run), animates the run, and prices a CNC-04 breakdown in lost parts.
- **Signals** (`/signals`): full workbench on the simulation, two real CWRU recordings, or imported data. On a phone, **Phone sensor** records 10 seconds from the accelerometer (DeviceMotion, HTTPS only) and loads it as an imported recording. Envelope and bearing-frequency views are hidden below 2 kHz sampling.
- **Energy** (`/energy`): Sankey flow, idle and leak losses, opportunities.
- **Add machine** (`/onboard`): six steps, with real in-browser OCR of a nameplate photo (Tesseract.js) and confirmation of every field.
- **Import** (`/data`): CSV/JSON workbench with column mapping and validation in a Web Worker.
- **Vision** (`/vision`): classical defect screening.

Use **Normal / Degraded** in the top rail to switch the scenario, and the reset button to restore the demo.

## What is real and what is simulated

| Area | Real | Simulated or assumed |
|---|---|---|
| Signal processing | FFT (radix-2, Hann, scalloping-corrected), Hilbert envelope, band-pass FIR, STFT, RMS, peak, crest, kurtosis, defect frequencies from bearing geometry. Checked against a known tone and the published CWRU BPFO (107.4 Hz). | CNC-04 vibration, current and temperature come from a deterministic physical model (`lib/engine/sim.ts`). |
| Ball screw | Backlash is recovered from the signals (`err(+) - err(-) - 2 v tau`): 6.0 µm normal, 48.0 µm degraded, exactly as set. | Axis command, play, servo lag and friction are a model, not a measurement. |
| Diagnosis | Deterministic pipeline: validate, operating state, features, baseline (8 healthy windows at matched speed, load and feed), robust z-scores, rule-weighted hypotheses, evidence, limitations. | Bearing geometry for CNC-04 is an assumption. Evidence strength is not a probability and has not been validated on field data. |
| Real datasets | CWRU healthy and outer-race recordings analysed by the same pipeline. The fault shows a BPFO envelope peak about 237x the floor. | |
| Decisions and costs | Explicit formulas and sensitivity. | All rupee inputs are hypothetical until the owner enters their own. |
| Agents | | Scripted, deterministic event sequence. Every number comes from the engine; no language model is called. |
| Time to alarm | Least-squares fits (exponential and power law) to the last 12 days of the envelope trend, with 90% slope ranges. | The history is 30 simulated days and the alarm level is the simulator's full-wear value. It is a trend extrapolation, labelled experimental, not a validated remaining-useful-life model. |
| Phone sensor | Real accelerometer samples, measured rate and jitter, resampled to a uniform grid. | Mounting is uncontrolled. Phones sample at tens to hundreds of hertz, so bearing frequencies are out of reach. |
| Owner phone | Same record as the desk, shared through the plant API with any device. | Without `DATABASE_URL` the record is in server memory. Nothing is sent to a technician or supplier. |
| Telemetry API | Real validation and server-side DSP on whatever a device posts. | The console's test packet is the simulated CNC-04 signal, labelled as such. |
| Line flow | Discrete-event simulation and the bottleneck experiment. | The routing, cycle times, buffers and failure rates are plausible demo values. |
| Landing figures | Quoted from Swarajya (establishment size), the PIB MSME factsheet 2026 (exports and output) and Analytics India Magazine (AI adoption). | |
| Procurement | | Demo catalogue with placeholder suppliers. Nothing is ordered. |
| Solar | OSM footprints, sun position (NOAA algorithm), panel tiling, shadow geometry, PVGIS 5.3 yield (live, with a cached fallback labelled as such). | Module size (550 Wp demo spec), building heights when OSM has none (8 m), cost, tariff and export rate (demo values, editable). Not a structural assessment. |
| Energy | Calculations. | The plant's loads, hours and load factors are stated assumptions. |
| OCR | Tesseract.js reads the photo in the browser. | Field extraction is regex-based and always asks for confirmation. |
| Vision | Classical image difference and local contrast, computed in the browser. | Sample parts are synthetic renderings. No trained defect model is integrated. |
| Controller data | | Tags are simulated from the CNC-04 model. |

## Dataset and source registry

| Dataset or service | Source | Licence or terms | Used for | Limitations |
|---|---|---|---|---|
| CWRU Bearing Data Center, files 97 and 130 (drive end, 12 kHz, 0 hp) | engineering.case.edu/bearingdatacenter | Publicly provided for research; cite CWRU | Real healthy and outer-race recordings (`public/data/cwru-*.json`, first 16,384 samples) | Laboratory test rig, seeded faults, one load. |
| OpenStreetMap buildings (Overpass API), Indore demo area | openstreetmap.org | ODbL, attribution required | Building footprints (`public/data/osm-buildings-demo.json`, 1,476 footprints) and live search | Heights are often missing; footprints are crowd-mapped. |
| OpenFreeMap "liberty" style | openfreemap.org | Free, OSM data (ODbL), attribution shown on the map | Base map | Vector base map, no satellite imagery. |
| Nominatim | nominatim.openstreetmap.org | Usage policy: identified User-Agent, low volume, cached | Location search (`/api/geocode`) | Rate limited; one request per search. |
| PVGIS 5.3 PVcalc | re.jrc.ec.europa.eu (European Commission JRC) | Free public API | Yield per roof (`/api/pvgis`), cached fallback for the demo location (`public/data/pvgis-demo.json`, 1,532 kWh/kWp/yr) | Neighbour shading is not included in PVGIS figures. |
| Sample CSV | Generated by `scripts/make-sample.ts` from the simulation | Project file | Import workbench demo | Simulated; three blanks and one duplicate row are planted on purpose. |

`npm run data:fetch` regenerates the cached files (`scripts/fetch_data.py`, Python 3 with numpy and scipy).

**Sample CSV schema:**

| Column | Meaning |
|---|---|
| `time_s` | seconds from recording start, 9 decimals |
| `vib_x_g`, `vib_y_g` | spindle housing acceleration, g |
| `motor_amp` | spindle drive phase current, A |
| `temp_brg_c` | bearing housing temperature, °C |
| `rpm` | spindle speed |

## 3D assets

The machines, shed and props are **procedural geometry written for this project** (`components/three/`). The CNC model has separately addressable components so evidence, sensors and charts can point at real meshes. Textures are generated in code. No third-party 3D models are bundled. (The CC0 "Machine Shop" pack referenced in early research could not be found on 3DAssets.dev, so it was not used.)

## Stack

- Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4
- Motion, Zustand, Zod, Phosphor icons
- Three.js with React Three Fiber, Drei and Rapier
- MapLibre GL 6, Papa Parse, Tesseract.js, Playwright

Fonts: Barlow, Barlow Condensed, Martian Mono and Mukta via `next/font`.

The MapLibre worker is served from `public/vendor/maplibre-gl-worker-6.20.0.mjs`, because bundlers cannot resolve its worker URL. Update it with the package.

## Project structure

```
app/                 routes (one per workspace) and API routes: sync, telemetry, health, pvgis, geocode, buildings
components/
  world/             Plate, InspectionTag, ProvenanceMark, RulingLayer (the design system)
  three/             VMC model, shop props, floor and machine scenes
  charts/            Waveform, Spectrum, Spectrogram, AxisChart, TrendChart (canvas/SVG)
  landing/           scroll story, live engine lab, rooftop sun
  floor/ live/ inspect/ signals/ diagnosis/ maintenance/ flow/ growth/ energy/ onboard/ data/ vision/ owner/
lib/
  engine/            sim, dsp, analyze, associate, decision, agents, trend, prognosis, flow
  server/            plant store (Postgres or memory), API contracts, telemetry analysis
  sync.ts            outbox and polling sync with the plant API
  approval.ts        the repair plan and the owner's approve, defer and reject (desk and phone)
  phone.ts           accelerometer resampling
  geo.ts solar.ts    rooftop geometry, sun position, finance
  ingest.ts          CSV/JSON parsing and validation (+ Web Worker)
  vision.ts          classical inspection
  store.ts           persisted demo state (localStorage), reset
scripts/             data fetch, sample generation, engine checks
tests/               Playwright smoke tests
```

## Known limitations

- The 3D models are simplified procedural geometry. They are proportioned like an 850-class VMC but are not CAD-accurate.
- Fault scoring thresholds are engineering judgement on simulated data, not validated on field failures.
- There are no user accounts: anyone who can open the deployment can approve or reset. Add authentication before real use.
- Sync is polling (every 2.5 s while visible), not push.
- Satellite imagery is not shown. A licensed imagery source would need a key.
- Desktop is the primary target. Narrow screens stack the layouts, and the floor plan scrolls sideways.
