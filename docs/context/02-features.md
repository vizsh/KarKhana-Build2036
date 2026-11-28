# 02. Features

Status key: **Done** (works, tested), **Partial** (works with known gaps), **Planned** (not built).

All routes are under `app/`. Each workspace page is a thin wrapper, usually `<ClientOnly><XWorkspace/></ClientOnly>`, around a component in `components/<area>/`.

## Shell and cross-cutting

| Feature | What it does | Code | Status |
|---|---|---|---|
| Top bar | Grouped dropdown navigation (Plant, Diagnose, Decide, Grow) with icons and descriptions; a mobile sheet; scenario pill; sync badge; Agents button with an unseen count; Ctrl K; reset. Hidden on `/` and `/owner`. | `components/shell/TopRail.tsx` | Done |
| Shift briefing | Spoken plant briefing in English or Hindi, written from engine, decision and twin values and read by the Web Speech API, with sentence captions. On devices without a Hindi voice it falls back to text. | `lib/agents/briefing.ts`, `components/shell/Briefing.tsx` (inside the Agents drawer) | Done |
| 3D spectral waterfall | 30 daily envelope spectra from the engine on a lit, orbitable terrain, with BPFO harmonic ticks and an animated day cursor | `components/charts/Waterfall3D.tsx` (on `/diagnosis` and `/signals`) | Done |
| Agent activity feed | A drawer of scripted agents reporting every few seconds. CNC-04 values come from the store's engine analysis; LATHE-05, COMP-06 and PV-ROOF from their twin scenarios on a 10-minute plant clock. There are filters for all, needs action, and the plant timeline. Every message links to its evidence. No language model. | `lib/agents/feed.ts`, `components/shell/AgentFeed.tsx` | Done |
| Command palette | Ctrl/Cmd K: go to any workspace, set the scenario, set the inspect view, reset. Keyboard navigable. | `components/shell/CommandPalette.tsx` (`openPalette()` dispatches `karkhana:palette`) | Done |
| Persisted demo state | Zustand store saved in localStorage (`karkhana-demo-v1`): scenario, sim params, inspect mode, decision inputs, suppliers, work orders, timeline, onboarded machines. | `lib/store.ts` (`useKarkhana`) | Done |
| Cross-tab and cross-device sync | Writes go to an outbox and then to `POST /api/sync`. A poll of `GET /api/sync?since=N` merges other devices' writes. Storage events keep tabs in step. It works offline. | `lib/sync.ts`, `components/shell/StoreSync.tsx`, `components/shell/SyncBadge.tsx` | Done (polling, not push) |
| Provenance marks | Observed, Calculated, Inferred and Simulated marks on every value | `components/world/Marks.tsx` | Done |

## Workspaces

| Route | Feature | What it does | Code | Status |
|---|---|---|---|---|
| `/` | Landing | Pinned cinematic 3D hero (GSAP scrub: exterior, x-ray, fault, exploded), marquee, word-scrub statement with sources, pinned horizontal twin gallery, gapless live-instrument bento, stacked decision cards, CTA and footer | `components/landing/{Landing,HeroScene,Bento}.tsx` | Done |
| `/floor` | Factory floor | A detailed steel-portal shed with services, racking, workers and a tote trolley on the real routing. Machines are the twin models, with status halos and beacons, a floor heat map, a fly-through tour, click-to-fly with an "Open the digital twin" panel, and a Plan view | `components/floor/FloorWorkspace.tsx`, `components/three/FloorScene.tsx`, `components/three/plant/Factory.tsx`, `components/register/PlantRegister.tsx` | Done |
| `/inspect` | CNC-04 twin | Six modes (exterior, cutaway, exploded, motion, sensors, thermal) and camera shots. Select a spectral peak to highlight the component (ruling line from chart to 3D label). Ball-screw lab: backlash, wear, feed, load, stroke, with a synchronised playhead. | `components/inspect/InspectWorkspace.tsx`, `components/three/VMC.tsx`, `MachineScene.tsx`, `lib/playhead.ts`, `lib/engine/associate.ts` | Done; visual fidelity being upgraded (Phase 4) |
| `/twins/[machine]` | Digital twins | Four high-detail twins (CNC-04, LATHE-05, COMP-06, PV-ROOF) with 13 failure scenarios. Timeline replay through normal, degrading, fault and recovery; x-ray, exploded and thermal views; selectable parts with health and temperature; live channel traces; what/why/do stories. | `components/twins/TwinViewer.tsx`, `lib/twins/*`, `components/three/models/*`, `components/three/kit/*` | Done |
| (in `/signals`) | Listen | Play the vibration as raw audio or as the demodulated envelope (stethoscope) with Web Audio | `components/signals/Listen.tsx` | Done |
| (in `/floor`) | Follow alerts | Agent action messages fly the plant camera to the machine, with a toast | `components/floor/FloorWorkspace.tsx` | Done |
| `/signals` | Signal workbench | Simulation, two real CWRU recordings, imported data or the phone accelerometer. Waveform with window selection, FFT, envelope spectrum, spectrogram, features, data quality, 30-day trend. | `components/signals/SignalsWorkspace.tsx`, `PhoneRecorder.tsx`, `components/charts/*` | Done |
| `/diagnosis` | Diagnosis | Ten-step pipeline strip, ranked hypotheses with evidence (z vs baseline), alternatives, limitations, next check. Experimental time-to-alarm band compared with the repair window. Scripted agent timeline. **Guided incident walkthrough**: what happened, the evidence, where it is, why this fault, what it costs, what to do, with keyboard steps and links into each tool. | `components/diagnosis/*` (including `Walkthrough.tsx`), `lib/engine/analyze.ts`, `prognosis.ts`, `agents.ts` | Done |
| `/maintenance` | Repair decision | Ten editable inputs, planned vs breakdown totals with formulas, sensitivity, supplier quotes (demo catalogue), work-order draft. Tear-tag approval, defer and reject; start repair, record the outcome, close the loop. | `components/maintenance/*`, `lib/approval.ts` (`usePlan`), `lib/engine/decision.ts` | Done |
| `/owner` | Owner phone | One column: pending tag, rupee comparison, evidence, urgency estimate; approve, defer or reject; EN/हिं labels; recent activity. Synced across devices. | `components/owner/OwnerView.tsx` | Done |
| `/live` | Live console | Rolling vibration strips for six machines, a streaming oscilloscope on CNC-04 (timebase, gain, edge trigger, run/stop, Vpp/RMS/f), and the device ingest panel with an example request and the server-analysed packets. | `components/live/*` | Done |
| `/flow` | Line flow | Seeded discrete-event model of a five-station line with buffers, random cycles and breakdowns. Playback, editable stations, bottleneck by experiment, cost of a CNC-04 breakdown in parts and rupees. | `components/flow/FlowWorkspace.tsx`, `lib/engine/flow.ts` | Done |
| `/oee` | OEE from a current clamp | Plant and per-machine OEE (availability × performance × quality) classified from spindle current alone; a replayable day ribbon with a ground-truth overlay; the current trace with thresholds; six big losses | `components/oee/OeeWorkspace.tsx`, `lib/engine/shift.ts` | Done |
| `/carbon` | Carbon ledger | Scope 2 CO₂e per bracket by operation; utilities allocated; editable grid factor and solar offset; fingerprinted JSON and CSV export | `components/carbon/CarbonWorkspace.tsx`, `lib/fingerprint.ts` | Done |
| `/record` | Machine health record | Consent-based sections; issue with a SHA-256 fingerprint; verify by upload; detects edits | `components/record/RecordWorkspace.tsx`, `lib/fingerprint.ts` | Done |
| `/andon` | Andon board | Full-screen shop-floor TV view: state tiles, OEE, incident, agent ticker | `components/andon/AndonBoard.tsx` | Done |
| `/energy` | Energy | Sankey from grid/solar to machines and losses, with particles proportional to power flowing along every link (SVG `animateMotion`; losses in warning colours; off under reduced motion); idle and leak losses; opportunities | `components/energy/EnergyWorkspace.tsx`, `lib/energy.ts` | Done (static assumptions) |
| `/growth` | Growth Lab | MapLibre with OSM buildings in 3D, roof selection, panel tiling with setbacks and exclusions, sun and shadows, PVGIS yield, daily profile, 25-year ROI, scenario save. An exploratory floor-layout planner. | `components/growth/*`, `lib/geo.ts`, `lib/solar.ts`, `app/api/{pvgis,geocode,buildings}` | Done |
| `/onboard` | Add machine | Six-step wizard. Tesseract.js OCR of a nameplate photo, regex field extraction, every field confirmed. | `components/onboard/OnboardWorkspace.tsx`, `lib/nameplate.ts` | Done |
| `/data` | Import | CSV/JSON workbench: column mapping, validation in a Web Worker (gaps, duplicates, sample-rate estimate, clipping, units). Sends the result to Signals. | `components/data/DataWorkspace.tsx`, `lib/ingest.ts`, `lib/ingest.worker.ts`, `lib/imported.ts` | Done |
| `/vision` | Visual inspection | Classical reference-difference and local-contrast screening on synthetic part images | `components/vision/VisionWorkspace.tsx`, `lib/vision.ts` | Done (no trained model) |

## Engine features (`lib/engine/`)

| Module | Provides |
|---|---|
| `sim.ts` | `SimParams`, the `NORMAL` and `DEGRADED` presets, `simulateSpindle` (vibration x/y/z, current, temperature, BPFO impacts, 3.2 kHz housing resonance), `simulateAxis` (ball-screw command, backlash play, servo lag, error, load), `mulberry32`, `SPINDLE_BEARING` |
| `dsp.ts` | radix-2 FFT, Hann, amplitude spectrum, Hilbert envelope, FIR band-pass, time features, peaks, noise floor, spectrogram, robust statistics, bearing defect frequencies |
| `analyze.ts` | `analyze(params, vib, axis)`: quality, operating state, features, baseline, robust z, hypotheses with evidence and provenance, tag state |
| `associate.ts` | Maps a selected frequency to a component and evidence id |
| `decision.ts` | `decide(inputs)`: planned vs breakdown cost with sensitivity; `PARTS` and `QUOTES` demo catalogue; `inr()` |
| `agents.ts` | `investigation()`: a scripted agent timeline over engine output |
| `trend.ts` | `wearTrend()`: 30 simulated days of features |
| `prognosis.ts` | `timeToAlarm()`: exponential and power-law extrapolation band, labelled experimental; `alarmLevel()` |
| `flow.ts` | `simulateLine()`, `speedupGains()`, `DEFAULT_LINE` |

## Planned or in progress (this session)

See [10-changelog-and-roadmap.md](10-changelog-and-roadmap.md) for the live list: high-end landing, twins and plant; more machines and scenarios; a live agent activity feed; and a guided incident walkthrough.
