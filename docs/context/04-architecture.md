# 04. Architecture

## Layers

```mermaid
flowchart TB
  subgraph Browser
    UI["Workspaces (components/*)<br/>React 19, Tailwind, Motion"]
    R3F["3D scenes (components/three, landing, twins)<br/>R3F + drei + postprocessing"]
    Store["useKarkhana (lib/store.ts)<br/>Zustand + localStorage"]
    Engine["Engine (lib/engine/*)<br/>sim, dsp, analyze, decision,<br/>prognosis, flow, agents"]
    Sync["Sync client (lib/sync.ts)<br/>outbox + poll"]
    Worker["Web Worker (lib/ingest.worker.ts)<br/>CSV/JSON validation"]
  end
  subgraph Server["Next.js route handlers (app/api)"]
    SyncAPI["/api/sync"]
    Tel["/api/telemetry<br/>(server DSP: lib/server/telemetry.ts)"]
    Health["/api/health"]
    Proxies["/api/pvgis, /api/geocode, /api/buildings"]
    DB[("plantStore (lib/server/db.ts)<br/>Postgres via Neon, or memory")]
  end
  Ext["PVGIS, Nominatim, Overpass,<br/>OpenFreeMap tiles"]
  Device["Devices: ESP32, logger,<br/>gateway, phone"]

  UI --> Store
  UI --> Engine
  R3F --> Engine
  Store <--> Sync
  Sync <--> SyncAPI
  SyncAPI --> DB
  Tel --> DB
  Device --> Tel
  UI --> Tel
  UI --> Proxies --> Ext
  UI --> Worker
```

### Key decisions

- **The engine is isomorphic, pure TypeScript.** `lib/engine/*` has no DOM or React imports, so the same code runs in the browser (live interaction), on the server (telemetry analysis) and in Node scripts (`scripts/engine-check.ts`).
- **Determinism.** All randomness goes through `mulberry32(seed)`, so the same inputs always give the same signals, diagnosis and line runs. Demos and tests are repeatable.
- **Client-only rendering for computed workspaces.** Pages whose output comes from floating-point simulation are wrapped in `ClientOnly` (`useSyncExternalStore`), so the server never prerenders numbers that could differ by a digit (hydration safety).
- **The store is the source of truth locally; the server is the shared record.** Each write is applied locally first (optimistic), then queued for the server. Remote documents are merged by id, and a `control/reset` document wipes connected clients.
- **No LLM.** The "agents" are a scripted sequence (`lib/engine/agents.ts`) that narrates engine output with links to its inputs.

## Diagnosis data flow

```mermaid
sequenceDiagram
  participant UI as Workspace
  participant S as useAnalysis (lib/useAnalysis.ts)
  participant Sim as sim.ts
  participant A as analyze.ts
  participant D as decision.ts
  UI->>S: sim params from store (deferred)
  S->>Sim: simulateSpindle(p), simulateAxis(p)
  Sim-->>S: VibTrace, AxisTrace
  S->>A: analyze(p, vib, axis)
  A->>A: quality, state, features, baseline (8 healthy runs, cached), robust z
  A-->>S: Analysis {tag, hypotheses[], evidence[], sf, af, z, spectra}
  UI->>D: decide(decision inputs)
  D-->>UI: planned vs breakdown, sensitivity
```

`useAnalysis()` keeps a module-level cache of the last six runs, keyed by `JSON.stringify(params)`, so every component on a page shares one computation.

## Approval and sync flow

```mermaid
sequenceDiagram
  participant Phone as /owner (device A)
  participant StoreA as useKarkhana (A)
  participant API as /api/sync
  participant DB as plantStore
  participant StoreB as useKarkhana (B)
  participant Desk as /maintenance (device B)
  Phone->>StoreA: usePlan().approve("phone")
  StoreA->>StoreA: upsertWorkOrder + log + setTagTorn
  StoreA->>API: POST ops [workorder, event, event]
  API->>DB: put() with next version numbers
  loop every 2.5 s
    StoreB->>API: GET ?since=v
    API-->>StoreB: docs after v
    StoreB->>StoreB: mergeRemote()
  end
  StoreB-->>Desk: tag shows Scheduled, timeline updates
```

## Telemetry ingest

1. A device sends `POST /api/telemetry` with `{machineId, channel, unit, fs, samples[], rpm?, bearing?, source?}`, validated by `TelemetryZ`.
2. `summarise()` in `lib/server/telemetry.ts` runs `assessQuality`, `timeFeatures`, the FFT peaks and, when rpm and geometry are given, the envelope amplitudes at BPFO and BPFI against the noise floor. It also builds a 400-point min/max preview.
3. The summary is stored as the document `telemetry:<machineId>:<channel>`.
4. `GET /api/telemetry` lists the latest summaries. The Live console shows them.

## 3D architecture

- Every machine model is procedural: R3F JSX built from three.js geometry. Components carry `componentId`s that match the plant manifest (`lib/plant.ts`), so evidence, sensors and work orders point at real meshes.
- The VMC model (`components/three/VMC.tsx`) reads a context (mode, highlight, thermal map, explode factor) and drives moving parts from the shared `playhead` singleton (`lib/playhead.ts`). The playhead holds no React state, so nothing re-renders at 60 fps.
- Scenes (`MachineScene`, `FloorScene`, the landing `StoryScene`) own lighting, environment, camera rig and labels.
- Phase 2 adds a shared scene kit (environment map, PBR texture sets, post-processing, adaptive quality). See [07-digital-twins.md](07-digital-twins.md).

## Directory map

```
app/                  routes; app/api/* route handlers
components/
  shell/              TopRail, CommandPalette, StoreSync, SyncBadge, ClientOnly
  world/              Plate, InspectionTag, ProvenanceMark, KeyButton, RulingLayer
  ui/controls.tsx     Keys, Slide, PanelHead, GhostButton
  charts/             Waveform, Spectrum, Spectrogram, AxisChart, TrendChart, useCanvas
  three/              VMC, ShopProps, FloorScene, MachineScene, materials
  landing/ floor/ inspect/ signals/ diagnosis/ maintenance/ owner/ live/ flow/
  energy/ growth/ onboard/ data/ vision/ register/
lib/
  engine/             pure simulation, DSP, diagnosis, decision, prognosis, flow, agents
  server/             db (plant store), contracts (Zod), telemetry (server DSP)
  store.ts sync.ts approval.ts useAnalysis.ts playhead.ts plant.ts schema.ts ...
public/data/          cached real datasets and demo fallbacks
public/vendor/        maplibre worker
scripts/              engine-check.ts, make-sample.ts, fetch_data.py
tests/                Playwright smoke tests
shots/                Playwright screenshot sweep (before/after)
docs/context/         these documents
```
