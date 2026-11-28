# 11. Ideation: beyond predictive maintenance

Predictive maintenance is the wedge, not the product. A small Indian factory owner does not want a vibration dashboard; they want fewer surprises, lower bills, on-time deliveries, cheaper money and new customers. This document lists where Karkhana AI can go, how the showcase layer (the way data is presented) should evolve, and what has been built in this round. Each idea keeps the project's rules: numbers come from engines, never from a language model; everything is labelled for provenance; and nothing is ordered or sent without a human.

Status: **Built** (in the prototype now), **Next** (high value, buildable with open data), **Later** (needs partners, hardware or field data).

## A. Evolving the showcase layer

The goal is that data should feel like the plant, not like a spreadsheet. Principles:
- **Put data where it lives.** Show values on the machine, in the room and on the roof, not only in a panel.
- **Show time as a dimension.** Faults are stories over days, so let the user scrub, replay and compare.
- **Turn every alert into a narrative.** What is happening, why, and what to do, with one click to the evidence.
- **Use sound and voice.** Owners on a shop floor listen better than they read.

| # | Idea | What it looks like | Status |
|---|---|---|---|
| A1 | **3D spectral waterfall** | 30 days of envelope spectra as a lit 3D terrain. The BPFO ridge rises out of the noise floor day by day, so the fault becomes a landscape you can orbit. Built from the engine's daily simulated recordings. | **Built** (`/signals`, `/diagnosis`) |
| A2 | **Flowing energy Sankey** | Kilowatt-hours drawn as moving particles whose density is proportional to power. Losses (idle running, air leaks) visibly leak out of the stream. | **Built** (`/energy`) |
| A3 | **Spoken shift briefing** | A 40-second briefing in Hindi or English, generated from engine values and read aloud by the browser's speech synthesis, with live captions. "CNC-04 की बेयरिंग में खराबी के संकेत..." | **Built** (Agents drawer) |
| A4 | Spatial alerts in the plant | When an agent raises an alert, the plant camera flies to the machine, the floor halo pulses, and a 3D callout draws a leader line to the failing part. | **Built** |
| A5 | Twin "ghost" comparison | Overlay the healthy baseline twin as a translucent ghost over the current state; vibration amplitude shown as motion trails. | Next |
| A6 | Acoustic view | Sonify the vibration signal: play the bearing's envelope as audio so a mistri can hear the defect frequency. Real data, Web Audio API. | **Built** |
| A7 | Day-in-the-plant timelapse | One scrubbable 24-hour clock driving everything at once: machine states, energy flows, solar output on the roof, workers and material flow. | Next |
| A8 | AR on a phone | Point the phone at a machine nameplate to see its tag, health and work order over the camera view (WebXR where supported, otherwise a camera overlay with OCR). | Later |
| A9 | Big-screen "andon" mode | A kiosk view for a TV on the shop floor: large states, the current incident story and rotating agent messages. Readable from 10 m. | **Built** |

## B. Features beyond predictive maintenance

### Operate
| # | Feature | Why it matters to an MSME | How (open methods) | Status |
|---|---|---|---|---|
| B1 | **OEE from a current clamp** | Availability, performance and quality per machine without a PLC: the first number every buyer audit asks for | Classify spindle current into off, idle, cutting and overload; count parts from cycle signatures | **Built** |
| B2 | **Shift and job planner** | Assign jobs to machines knowing which one is at risk this week | The discrete-event line model already exists; add a job list and a greedy scheduler with breakdown risk | Next |
| B3 | **Tool-life counter** | Inserts are a top consumable cost | Spindle-load integral per tool; the lathe twin's wear model | Next |
| B4 | Digital work instructions | Fewer setup errors from new operators | Step cards with photos and voice, in Hindi; QR code on the machine | Later |

### Save
| # | Feature | Why | How | Status |
|---|---|---|---|---|
| B5 | **Demand-charge guard** | Indian industrial tariffs charge for peak kVA; one bad start-up overlap can cost a month's savings | Sum machine current clamps live; warn before the contract demand is crossed; suggest staggered starts | **Built** |
| B6 | **Compressed-air leak hunt** | Leaks are often a large share of compressor energy | Compressor duty and pressure decay at no-load (the COMP-06 twin already models this) plus a phone-microphone ultrasonic hint | Next |
| B7 | **Power-factor and harmonics check** | PF penalties appear on the bill | Phase-angle estimate from current and a voltage tap; capacitor bank sizing | Later |
| B8 | Solar plus storage sizing | Solar lowers the bill; a battery shaves peaks | Growth Lab and B5 combined with tariff slots | Next |

### Sell and comply
| # | Feature | Why | How | Status |
|---|---|---|---|---|
| B9 | **Carbon ledger per part** | Export buyers ask for product carbon footprints, and EU CBAM pressure flows down the supply chain | kWh per machine per part × grid emission factor (an editable CEA baseline value) + solar offset | **Built** |
| B10 | **Buyer-ready quality pack** | SPC charts and measurement records win audits and repeat orders | Vision screening plus manual gauge entry, Cpk and control charts | Next |
| B11 | ZED readiness tracker | The government's Zero Defect Zero Effect certification brings subsidies | A checklist mapped to evidence the system already collects | Later |

### Finance and grow
| # | Feature | Why | How | Status |
|---|---|---|---|---|
| B12 | **Verified machine-health record for lenders** | Cash-flow lending (for example through OCEN rails) and equipment finance need trustworthy operating data | A signed, exportable history of uptime, maintenance and energy; the owner chooses what to share | **Built** |
| B13 | Maintenance and insurance pricing | Insurers can price breakdown cover on evidence | The same record; consent-based | Later |
| B14 | **Supplier marketplace for spares** | Faster, cheaper parts in industrial clusters | Real quotes from local suppliers in place of the demo catalogue; WhatsApp ordering after approval | Later |
| B15 | Expansion planner | Where the next machine goes, and whether the floor, power and air supply can take it | The Growth Lab layout planner plus a power and air capacity check | Next |

### People
| # | Feature | Why | How | Status |
|---|---|---|---|---|
| B16 | **WhatsApp approvals and alerts** | Owners already approve on WhatsApp | WhatsApp Business API: the tag, rupee comparison and approve link | Next (needs an account) |
| B17 | Voice-first technician mode | Hands are busy and literacy varies | Speech recognition for "close the work order"; spoken next steps | Next |
| B18 | Skill matrix and remote expert | Scarce skills are shared across a cluster | Video call with the twin and evidence attached | Later |

## C. Suggested order

1. B1 OEE and B5 demand-charge guard: same sensor, immediate rupee value.
2. B9 carbon ledger: a differentiator for exporters, with low effort on top of energy.
3. A4 spatial alerts and A9 andon mode: showcase strength for demos and shop floors.
4. B16 WhatsApp approvals: adoption.
5. B12 verified health record: the long-term moat, unlocking finance.

## E. Built in round 2 (branch `feat/ideation-round-1`)

- **Shift simulation engine** (`lib/engine/shift.ts`). A seeded two-shift day (06:00 to 22:00) at 5-second steps.
  - It simulates setups, breaks, restarts (warm-up cycles and the compressor refilling the receiver), cutting cycles with loading gaps, micro-stops, CNC-04 investigation stops (degraded) and LATHE-05 waiting for bar stock.
  - A classifier that sees **only the spindle-drive current** derives off, idle and cutting with thresholds at 3% and 30% of rated and debouncing (cuts under 20 s are idle; idle blips under 10 s inside a cut are cutting).
  - From that it derives parts, OEE and the six big losses.
  - Agreement with the hidden ground truth is reported: about 90 to 94%.
- **B1, OEE** (`/oee`, `components/oee/OeeWorkspace.tsx`):
  - animated OEE rings with A/P/Q bars
  - a day ribbon you can replay, with a "check against truth" overlay
  - the clamp current with thresholds and classified shading
  - a six-big-losses waterfall
- **B5, demand guard** (on `/energy`, `components/energy/DemandGuard.tsx`):
  - The 15-minute block-average maximum demand, against the contract demand, with a stagger slider.
  - In the degraded scenario, a 6-minute stagger takes the peak from 92.2 to 80.2 kVA.
  - Demand charge and the multiplier above contract are editable.
- **B9, carbon ledger** (`/carbon`):
  - Scope 2 g CO₂e per bracket across turning, drilling and milling.
  - Utilities are allocated by machine energy share; the grid factor (editable) and solar offset are applied.
  - It exports a fingerprinted JSON and CSV statement.
  - It states plainly that material emissions are out of scope.
- **B12, machine health record** (`/record`):
  - The owner picks sections; the record is issued with a SHA-256 fingerprint over canonical JSON (`lib/fingerprint.ts`).
  - Any record can be checked by upload, and a one-digit edit is caught.
  - It states that this is not a legal signature.
- **A9, andon board** (`/andon`): a full-screen TV view with huge state tiles and OEE, the current incident, and a ticker of agent messages.
- **A6, acoustic view** (`components/signals/Listen.tsx` on `/signals`): "Raw" plays the accelerometer at its own sample rate; "Stethoscope" plays the demodulated envelope, so a spall is heard as a buzz at BPFO.
- **A4, spatial alerts** ("Follow alerts" on `/floor`): an agent's action message flies the camera to the machine and shows a toast.

## D. Built in round 1

- **A1, the 3D spectral waterfall** (`components/charts/Waterfall3D.tsx`). It is computed from 30 engine recordings, one per simulated day: envelope spectra on a log-amplitude surface, coloured by height. There is a BPFO marker ridge, the camera can orbit, and a day cursor moves along the surface.
- **A2, the flowing energy Sankey** (`components/energy/FlowParticles.tsx`). The existing Sankey links carry animated particles whose rate is proportional to each link's kW. Loss links animate in warning colours. It honours reduced motion.
- **A3, the spoken shift briefing** (`lib/agents/briefing.ts`, in the Agents drawer). It writes a briefing from the engine analysis, the decision model and the twin frames, in English or Hindi, and plays it with the Web Speech API. Captions highlight each sentence as it is read. If the browser has no voice for the language, the text still shows.
