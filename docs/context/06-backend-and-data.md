# 06. Backend and data

## API routes (`app/api/*/route.ts`)

| Method and path | Request | Response | Notes |
|---|---|---|---|
| `GET /api/sync?since=N` | | `{mode, version, docs: Doc[]}` | Docs of kind `workorder`, `event` or `control` with `version > N`, at most 2000 |
| `POST /api/sync` | `{ops: Op[]}`, 1 to 100 ops, at most 256 KB | `{mode, version}` | `Op` = `{kind:"workorder", body: WorkOrder}`, `{kind:"event", body: TimelineEvent}` or `{kind:"reset"}` |
| `POST /api/telemetry` | `TelemetryIn` (see below), at most 1.5 MB | `{ok, version, mode, summary}` | Validated, analysed on the server and stored as `telemetry:<machine>:<channel>` |
| `GET /api/telemetry` | | `{mode, version, items: TelemetrySummary[]}` | Latest per channel, newest first |
| `GET /api/health` | | `{ok, store, version, latencyMs, time}` | |
| `GET /api/pvgis?lat&lon&kwp&angle&aspect&loss` | | PVGIS monthly and yearly yield | Validates ranges (400 on bad input). Falls back to `public/data/pvgis-demo.json`, labelled. |
| `GET /api/geocode?q=` | | Nominatim results | Identified User-Agent, low volume |
| `GET /api/buildings?bbox=` | | OSM building footprints | Overpass, with a cached demo fallback |

Error codes: 400 for invalid input (with Zod issues), 413 for a payload that is too large, 503 when the store is unavailable.

## Schemas (`lib/server/contracts.ts`)

- `WorkOrderZ` has `id`, `machineId`, `hypothesisId`, `fault`, `componentId`, `action`, `parts[]`, `costPlanned`, `downtimeH`, `window` and `status`.
  - `parts[]` items are `{partId, name, supplier, price, leadDays}`.
  - `status` is one of `draft`, `approved`, `rejected`, `deferred`, `in-progress` or `completed`.
  - Also `createdAt`, plus optional `approvedAt`, `outcome {finding, result, at}` and `purchaseRequested`.
- `EventZ` has `id`, `at`, `machineId`, `kind`, `text` and `simulated`.
  - `kind` is one of detection, inspection, simulation, decision, approval, procurement, repair, note or onboarding.
- `TelemetryZ` has:
  - `machineId` (`^[a-z0-9-]{1,40}$`) and `channel` (`^[a-z0-9_-]{1,32}$`)
  - `unit`, `fs` (at most 200 kHz) and `samples` (64 to 65,536 finite numbers)
  - optional `rpm`, `bearing {n, d, D, contactDeg}` and `source`
- `TelemetrySummary` has:
  - quality `{verdict, notes, clipped, flatline}`
  - features `{rms, peak, crest, kurtosis}`
  - `peaks[{hz, amp}]` and optional `defect {bpfoHz, bpfoEnv, bpfiHz, bpfiEnv, floor}`
  - `preview` (min/max pairs)

The plant manifest schema (machines, components, sensors) is in `lib/schema.ts`. The demo plant is in `lib/plant.ts`: six machines CNC-01 to CNC-04, LATHE-05 and COMP-06; CNC-04 is the hero with its components and sensors.

## Storage (`lib/server/db.ts`)

The `PlantStore` interface has `since(version, kinds?)`, `put(docs)` and `reset()`. `plantStore()` picks the backend once:

- **Postgres** when `DATABASE_URL` or `POSTGRES_URL` is set. It uses the Neon serverless driver over HTTP and creates the following on first use:

  ```sql
  create sequence karkhana_version;
  create table karkhana_docs (kind text, id text, body jsonb, version bigint, updated_at timestamptz, primary key (kind, id));
  create index karkhana_docs_version on karkhana_docs (version);
  ```

  Every upsert takes `nextval('karkhana_version')`.
- **Memory** otherwise: `globalThis.__karkhanaMem`. It can reset when a serverless instance is recycled, and the UI shows "Synced · server memory".

Reset deletes all non-control documents and writes `control/reset` with a new version. Clients that see a newer reset marker wipe their local work orders and events (`lib/sync.ts`, `apply()`), except on first contact.

## Client sync (`lib/sync.ts`)

- `startSync()` is called once from `StoreSync` after rehydration.
- **Outbox:** queued ops are POSTed in batches of up to 100, retried after 1.5 s while offline. A reset clears the queue.
- **Poll:** every 2.5 s while the tab is visible, 12 s while hidden, and immediately on becoming visible.
- **First contact:** it uploads local work orders and events the server lacks; the seed events `t0` to `t2` are skipped.
- **Status:** `useSync` holds `{status, mode, version, lastOkAt, pending}`.

## Data sources: real vs simulated

| Data | Real or simulated | Where |
|---|---|---|
| CNC-04 vibration, current, temperature | Simulated (deterministic physical model) | `lib/engine/sim.ts` |
| Ball-screw axis | Simulated; backlash is recovered exactly by the estimator | `sim.ts`, `analyze.ts` (`axisFeatures`) |
| CWRU bearing recordings | Real (laboratory) | `public/data/cwru-*.json` |
| Imported CSV/JSON | Real, whatever the user brings | `/data`, `lib/ingest.ts` |
| Phone accelerometer | Real (DeviceMotion) | `components/signals/PhoneRecorder.tsx`, `lib/phone.ts` |
| Device telemetry | Real, whatever is posted | `/api/telemetry` |
| Suppliers, prices, parts | Demo catalogue | `lib/engine/decision.ts` (`PARTS`, `QUOTES`) |
| Plant machines, loads, energy | Synthetic assumptions | `lib/plant.ts`, `lib/energy.ts` |
| OSM buildings, sun position, PVGIS | Real (public data and algorithms) | `/growth` |
| Line flow stations | Plausible demo routing | `lib/engine/flow.ts` (`DEFAULT_LINE`) |

## Engine details

- **Simulation:** spindle bearing (7014-class geometry, `SPINDLE_BEARING`) with BPFO impacts that excite a 3.2 kHz housing resonance; the amplitude grows with `bearingWear`. The axis model is command, then a backlash play operator, then servo lag (`SERVO_TAU = 0.0015 s`), then friction and load.
- **Analysis:**
  - Quality checks: missing samples, clipping, flatline, noise floor.
  - Operating state.
  - Spindle features: RMS, peak, crest, kurtosis, 1x and 2x amplitudes, envelope at BPFO, current RMS, temperature.
  - Axis features: lost motion, reversal knock, load.
  - Baseline: 8 healthy windows at matched speed, load and feed, giving a median and MAD.
  - Robust z-scores against that baseline.
  - Rule-weighted hypotheses: `h-bearing`, `h-backlash`, `h-imbalance`, `h-sensor`.
  - Strength is a saturating score of the z-scores and is **not** a probability. The tag state comes from the top hypothesis strength.
- **Decision:**
  - planned = parts + labour + planned downtime × overlap × contribution
  - breakdown = express parts + emergency labour + unplanned downtime × contribution + secondary damage + penalty
  - Sensitivity sweeps each input.
- **Prognosis (experimental):** exponential and power-law fits over the last 12 days of the BPFO envelope trend, with 90% slope ranges. The band spans both models. The alarm level is the simulator's output at full wear.
- **Flow:** a 1-second time-stepped discrete-event simulation. Downstream stations update first. Cycle times are normal with a coefficient of variation (CV), clipped at 30% of the mean. Failures come from exponential MTBF on operating time, with exponential repair times. `speedupGains()` reruns with each station 10% faster.
- **Agents:** `investigation(analysis, decision, ctx)` returns `AgentStep[]`:
  - The steps run signal analyst, machine specialist, diagnostic, risk, planner, procurement, owner.
  - Each step has a status (`done`, `needs-verification`, `awaiting-approval` and others), and its text quotes engine numbers.
