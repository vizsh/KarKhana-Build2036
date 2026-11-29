# 13. Backend: from a sensor to an approved repair

This document describes the server that turns device data into tags, alerts and work, and the trust and operations features around it. Code lives in `lib/server/*` and `app/api/**`.

## The data path

```
ESP32 / logger / device-sim
   │ POST /api/v1/ingest  (Authorization: Bearer kk_live_…, batched windows, health)
   ▼
auth (device key → machine binding) → rate limit (30/min/device) → Zod validation
   ▼
summarise()  same DSP as the app: quality, RMS, crest, kurtosis, FFT peaks, envelope at BPFO/BPFI
   ▼
processReading()  lib/server/pipeline.ts
   ├─ current → state (off / idle / cutting from rated amps), kW = √3·V·I·PF, kVA, energy and
   │            time-in-state per day, plant 15-minute demand with a contract alert
   ├─ temperature → kept on the tag (STOP needs > 60 °C)
   └─ vibration → baseline per machine × channel × operating state (learned from the first
                  BASELINE_WINDOWS windows, median/MAD) → robust z → bearing strength →
                  tag state machine → prognosis on stored history
   ▼
tag change → event + audit entry; ATTENTION/STOP → alert + draft work order (priced by decide())
           + WhatsApp approval request to the owner
   ▼
store version bumps → /api/v1/stream pushes it (Server-Sent Events) → floor, andon, alerts update
```

### Detection maths

| Step | Formula | Why |
|---|---|---|
| Baseline | median and MAD of each feature over the learning windows, MAD floored at 3% of the median | Robust to a bad window; a quiet machine does not turn noise into huge z-scores |
| Robust z | z = (x − median) ÷ (1.4826 · MAD) | 1.4826·MAD equals the standard deviation for normal data |
| Squash | s(z) = 0 for z ≤ 3, else 1 − e^−(z−3)/4 | Nothing until three robust deviations; saturates by z ≈ 15 |
| Bearing strength | 0.55·s(z_env) + 0.25·s(z_kurt) + 0.20·s(z_rms) | Envelope at BPFO is the direct evidence; kurtosis and RMS corroborate |
| Escalate | ≥ 3 of the last 5 windows above the level's threshold (0.40 / 0.72 / 0.85) | One impact or a bump does not page anyone |
| STOP | ATTENTION evidence and bearing temperature > 60 °C | Heat confirms damage is progressing |
| De-escalate | all of the last 5 windows below threshold − 0.10, one level at a time | Hysteresis: no flapping between states |
| Prognosis | least squares on ln(envelope ratio) vs days over 14 days; R² ≥ 0.5 | Days to reach median + 12·1.4826·MAD, with a band that widens as R² falls |
| Demand | rolling mean of the plant's total kVA over 15 minutes | Indian HT tariffs bill the highest 15-minute demand; alert at 90% of the contract |

A finished repair (`workorder.complete`) deletes the machine's baselines, so it learns its new normal.

## Data model

| Store | What | Where |
|---|---|---|
| Documents | plant, user, machine, device, tag, alert, part, baseline, daily, record, work order, event, kv | `karkhana_docs` (kind, id, body jsonb, version) |
| Readings | one row per analysed window: features, envelope ratio, state, kW, kVA | `karkhana_readings` indexed by (machine, channel, ts) |
| Audit | hash-chained log: each entry stores SHA-256(previous hash + entry) | `karkhana_audit` |

Migrations are versioned in `lib/server/migrations.ts`, applied on first use or with `npm run migrate`. Without `DATABASE_URL` the same interface runs in memory (fine for demos; resets with the server).

## Security

- **Accounts:** owner, supervisor and mistri. People sign in with phone + PIN (scrypt-hashed); role PINs from the environment remain for bootstrap and the demo. Sessions are HMAC-SHA256 signed HttpOnly cookies.
- **Authorisation:** every write route checks the role server-side (`lib/server/http.ts` `guard`). Only the owner approves, defers or rejects; `/api/sync` refuses the same transitions from anyone else.
- **Device keys:** `kk_live_<prefix>_<secret>`, shown once, stored as SHA-256, compared in constant time, revocable and rotatable. The machine comes from the key, never from the body.
- **Rate limits:** token buckets on sign-in, ingest, the open demo endpoint, record verification.
- **Audit chain:** sign-ins, device keys, machines, approvals (app and WhatsApp), work-order actions, stock moves and tag changes. `/api/v1/audit/verify` recomputes the chain.
- **Signed records:** health records are signed with Ed25519 (`RECORD_SIGNING_KEY`, or a generated key kept in the store); anyone can verify with the public key.
- **WhatsApp webhook:** signature checked with the app secret; only the owner's number can approve.

## Operations

- **Realtime:** `/api/v1/stream` (SSE, ~50 s per connection, resumes from Last-Event-ID); the browser falls back to polling.
- **Cron:** `vercel.json` runs `/api/cron/maintenance?digest=1` daily at 08:00 IST: offline-sensor alerts, retention (`RETENTION_DAYS`, default 90; daily totals kept), and a WhatsApp morning summary.
- **Observability:** JSON log lines (`evt`), `/api/v1/metrics` (counters, p50/p95 pipeline latency, fleet), `/api/health` (store, last ingest age, integrations).
- **CI:** `.github/workflows/ci.yml` runs types, lint, engine checks, an accuracy guard (`npm run eval` fails below 97% or if CWRU windows stop separating), backend tests and the build.

## Tests

`npm run test:api` runs `tests/api/backend.test.mts`: robust statistics, the tag state machine (debounce and hysteresis), prognosis, PIN hashing, device keys, rate limits, Ed25519 tamper detection, and an end-to-end run through the real route handlers: role refusals, a device key, healthy windows until the baseline is learned, faulty CWRU windows until the tag escalates, the alert and the draft work order, owner-only approval, start and complete, and a verified audit chain.

## Try it without hardware

1. Sign in as the owner (`/signin`, demo PIN 2036), open **Machines & devices**, and create a device key on CNC-04.
2. Run `npm run sim -- --url http://localhost:3000 --key <key> --scenario degrade`.
3. Watch CNC-04 learn its baseline, stay OK on the healthy windows, then move to INSPECT and ATTENTION on the floor, the andon and **Alerts**, with a draft job on **Jobs**.
