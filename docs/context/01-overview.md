# 01. Overview

## One line

Karkhana AI is an agentic operating layer for Indian MSME factories. It watches the machines a small shop already owns, explains what is going wrong with evidence, prices the repair against the breakdown, and waits for the owner's approval. Then it helps the shop grow, starting with rooftop solar.

It is a prototype built for **BUILD 2036** (Hack2skill, TiE Global Summit 2026). The frontiers it covers are Manufacturing Renaissance, Applied and Agentic AI, and Rise of New India (MSME digitisation).

## The problem

- India's manufacturing is extremely fragmented, with a long tail of micro units that have no data and no maintenance discipline.
- Machines fail without warning. Diagnosis is done by ear by a local technician (mistri). Spares are ordered after the breakdown, at express prices, while the shop misses deliveries.
- Global predictive-maintenance products are aimed at large companies:
  - Siemens Senseye, Augury and Tractian sell dashboards to reliability engineers at enterprise prices.
  - Indian vendors sell cheap OEE counters that are descriptive only.
- The missing pieces are **interpretation** (what is wrong, with evidence), **decision** (is it worth stopping for, in rupees) and **action** (window, part, supplier, approval).

Figures used on the landing page, each quoted from its source:

| Figure | Source |
|---|---|
| 75% of Indian manufacturing establishments have fewer than five paid workers; 38% in the US | Swarajya, "India's productivity problem lies in its smallest factories" |
| MSMEs produce 48.6% of India's exports and 35.4% of manufacturing output | PIB MSME factsheet, 2026 |
| About 15% of Indian MSMEs use AI, against 35 to 40% in manufacturing in China, Germany and the US | Analytics India Magazine, MSME AI adoption |

The full research and source list lives in the planning workspace (`Karkhana_AI_Plan.md`, sources S1 to S23). It is not in this repository.

## Users

| User | Context | What they need from Karkhana |
|---|---|---|
| **Shift supervisor** (primary) | Desktop "factory command" view, during the shift | Which machine is at risk, why, and what to do before it costs a delivery |
| **Owner** (secondary) | Phone, often in Hindi; approvals currently happen on WhatsApp | A tag to approve or defer, the rupee comparison, the evidence in one screen |
| **Technician (mistri)** | On the floor | The next inspection step and the part to fit (work order) |
| **Evaluators** | A 3-minute demo plus the deployed prototype | A clear story and honest labelling |

## Value proposition

1. **Actions, not dashboards.** Every alert ends in a recommended, costed action that a human approves.
2. **Explainable by evidence.** Every diagnosis shows the signal that proves it, against the machine's own baseline, with alternatives and limitations.
3. **Panel-first and legacy-friendly.** It starts from a current clamp, a clip-on accelerometer and a thermocouple, at less than ₹40,000 of hardware per machine at Indian listings.
4. **The human approves spending and stops.** The owner tears the stub of the inspection tag.
5. **It proves the return in rupees.** Planned repair is compared with breakdown cost using explicit formulas and sensitivity.

## Core idea: the tag

The design centres on the physical **inspection tag** that Indian shops already hang on machines. A die-cut, perforated tag carries the state (OK, Inspect, Attention, Stop, Scheduled). The owner approves a repair by tearing its stub.

The visual language ("Plate & Tag") is engraved aluminium nameplates, paper tags, graphite instrument panels, and brass and signal accents.

## What makes it different

- A deterministic, inspectable diagnosis pipeline: validate, operating state, features, baseline, robust scores, hypotheses, evidence, risk, decision, approval. It runs in the browser and on the server (`lib/engine/`).
- A digital twin where evidence points at real component meshes. Select a spectral peak and the bearing lights up in 3D.
- The cost of waiting is computed, not asserted (`lib/engine/decision.ts`), and connected to line throughput (`lib/engine/flow.ts`).
- Honesty is designed in. Four provenance marks appear on every value, and a "what is real" table is in the README and on the landing page.
- It is India-specific: Hindi on the owner phone, rupee formatting (`en-IN`), Indore industrial-area solar on real OpenStreetMap buildings with PVGIS yield, and a phone accelerometer as a zero-cost sensor.

## Scope boundaries

- No LLM is called; the agent timeline is scripted over real engine output.
- There are no live suppliers, no PLC connection and no technician dispatch. These are labelled as simulated.
- The demo plant ("Demo Plant 01", six machines, hero machine **CNC-04**, a VMC 850-class) is synthetic.
