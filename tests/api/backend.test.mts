/*
  Backend tests. Run: npm run test:api
  (node --conditions=react-server --import tsx --test tests/api/*.test.mts)

  Unit tests for the pipeline maths and security helpers, then an end-to-end run through the real
  route handlers: sign in, create a device, stream healthy then faulty bearing windows, and check
  that the baseline is learned, the tag escalates, an alert and a work order appear, role rules hold
  and the audit chain verifies.
*/
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

process.env.BASELINE_WINDOWS = "6";
delete process.env.DATABASE_URL;
delete process.env.POSTGRES_URL;

const pipeline = await import("../../lib/server/pipeline");
const security = await import("../../lib/server/security");
const session = await import("../../lib/server/session");
const { plantStore } = await import("../../lib/server/db");

/* ---------------- pipeline maths ---------------- */

test("robust stats ignore one outlier", () => {
  const s = pipeline.robustStats([1, 1.1, 0.9, 1.05, 0.95, 50]);
  assert.ok(Math.abs(s.median - 1.025) < 0.05, `median ${s.median}`);
  assert.ok(pipeline.zScore(50, s) > 50);
  assert.ok(Math.abs(pipeline.zScore(1.0, s)) < 1);
});

test("squash and bearing strength", () => {
  assert.equal(pipeline.squash(2), 0);
  assert.ok(pipeline.squash(15) > 0.9);
  assert.equal(pipeline.bearingStrength({ envRatio: 0, kurtosis: 0, rms: 0 }), 0);
  assert.ok(pipeline.bearingStrength({ envRatio: 40, kurtosis: 20, rms: 10 }) > 0.85);
});

test("tag state machine: debounce up, hysteresis down", () => {
  assert.equal(pipeline.nextState("ok", [0.9, 0.1, 0.1, 0.1, 0.1]), "ok", "one spike is not enough");
  assert.equal(pipeline.nextState("ok", [0.1, 0.8, 0.8, 0.8]), "attention");
  assert.equal(pipeline.nextState("attention", [0.8, 0.8, 0.65, 0.65, 0.65]), "attention", "just below the threshold holds");
  assert.equal(pipeline.nextState("attention", [0.5, 0.5, 0.5, 0.5, 0.5]), "inspect", "steps down one level when clearly below");
  assert.equal(pipeline.nextState("attention", [0.9, 0.9, 0.9, 0.9, 0.9], 40), "attention", "STOP needs heat");
  assert.equal(pipeline.nextState("attention", [0.9, 0.9, 0.9, 0.9, 0.9], 70), "stop");
});

test("prognosis finds the crossing of an exponential trend", () => {
  const t0 = Date.UTC(2026, 0, 1);
  const pts = Array.from({ length: 20 }, (_, i) => ({ ts: t0 + i * 86_400_000, v: 2 * Math.exp(0.1 * i) }));
  const p = pipeline.prognosis(pts, 2 * Math.exp(0.1 * 29));
  assert.ok(p && Math.abs(p.daysToAlarm - 10) < 0.5, JSON.stringify(p));
  assert.equal(pipeline.prognosis(pts.map((x) => ({ ...x, v: 2 })), 10), null, "flat history has no trend");
});

/* ---------------- security ---------------- */

test("PIN hashing", () => {
  const h = security.hashPin("2580");
  assert.ok(h.startsWith("scrypt$"));
  assert.ok(security.verifyPin("2580", h));
  assert.ok(!security.verifyPin("2581", h));
});

test("device keys are random and only hashed", () => {
  const a = security.newDeviceKey(), b = security.newDeviceKey();
  assert.match(a.key, /^kk_live_[0-9a-f]{8}_/);
  assert.notEqual(a.key, b.key);
  assert.equal(a.hash, security.sha256(a.key));
});

test("rate limit", () => {
  const key = `t-${Math.random()}`;
  for (let i = 0; i < 3; i++) assert.ok(security.rateLimit(key, 3).ok);
  assert.ok(!security.rateLimit(key, 3).ok);
});

test("records: Ed25519 sign and verify, tamper detected", async () => {
  const body = { machine: "cnc-04", uptime: 0.97, nested: { b: 2, a: 1 } };
  const { signature } = await security.signBody(body);
  assert.ok(await security.verifyBody({ nested: { a: 1, b: 2 }, uptime: 0.97, machine: "cnc-04" }, signature), "key order does not matter");
  assert.ok(!(await security.verifyBody({ ...body, uptime: 0.99 }, signature)), "an edit breaks the signature");
});

/* ---------------- end to end through the route handlers ---------------- */

const owner = session.issue("owner", "Test Owner");
const mistri = session.issue("mistri", "Test Mistri");
const cookie = (s: { value: string }) => ({ cookie: `kk_session=${s.value}` });
const req = (path: string, init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}) =>
  new Request(`http://localhost${path}`, { method: init.method ?? "GET", headers: { "content-type": "application/json", ...(init.headers ?? {}) }, body: init.body === undefined ? undefined : JSON.stringify(init.body) });

test("end to end: device → baseline → escalation → alert → work order → audit", async () => {
  const devices = await import("../../app/api/v1/devices/route");
  const ingest = await import("../../app/api/v1/ingest/route");
  const machines = await import("../../app/api/v1/machines/route");
  const alerts = await import("../../app/api/v1/alerts/route");
  const wos = await import("../../app/api/v1/workorders/[id]/route");
  const verify = await import("../../app/api/v1/audit/verify/route");

  // roles: a mistri cannot create device keys
  let r = await devices.POST(req("/api/v1/devices", { method: "POST", body: { machineId: "cnc-04", name: "test node" }, headers: cookie(mistri) }));
  assert.equal(r.status, 403);
  r = await devices.POST(req("/api/v1/devices", { method: "POST", body: { machineId: "cnc-04", name: "test node" }, headers: cookie(owner) }));
  assert.equal(r.status, 201);
  const { key } = (await r.json()) as { key: string };

  // no key, wrong key
  r = await ingest.POST(req("/api/v1/ingest", { method: "POST", body: { packets: [] } }));
  assert.equal(r.status, 401);
  r = await ingest.POST(req("/api/v1/ingest", { method: "POST", body: { packets: [] }, headers: { authorization: "Bearer kk_live_00000000_nope" } }));
  assert.equal(r.status, 401);

  const healthy = JSON.parse(readFileSync("public/data/cwru-normal-0hp.json", "utf8"));
  const faulty = JSON.parse(readFileSync("public/data/cwru-or007-0hp.json", "utf8"));
  const pkt = (rec: { fs: number; rpm: number; samples: number[]; bearing: { n: number; d_in: number; D_in: number } }, k: number) => ({
    channel: "vib_x", unit: "g", fs: rec.fs, rpm: rec.rpm, bearing: { n: rec.bearing.n, d: rec.bearing.d_in, D: rec.bearing.D_in, contactDeg: 0 },
    samples: rec.samples.slice((k * 1531) % 12000, ((k * 1531) % 12000) + 4096),
  });
  const send = async (rec: typeof healthy, k: number) => {
    const res = await ingest.POST(req("/api/v1/ingest", { method: "POST", body: { packets: [pkt(rec, k)], health: { firmware: "test", intervalS: 10 } }, headers: { authorization: `Bearer ${key}` } }));
    assert.equal(res.status, 200, await res.clone().text());
    return (await res.json()) as { tag: { state: string; strength: number; baseline: { status: string } } };
  };

  let last;
  for (let k = 0; k < 6; k++) last = await send(healthy, k);
  assert.equal(last!.tag.baseline.status, "ready", "baseline learned after BASELINE_WINDOWS");
  for (let k = 0; k < 3; k++) last = await send(healthy, k + 10);
  assert.equal(last!.tag.state, "ok", "healthy windows stay OK");
  for (let k = 0; k < 4; k++) last = await send(faulty, k);
  assert.ok(["attention", "stop"].includes(last!.tag.state), `faulty bearing escalates, got ${last!.tag.state} at ${last!.tag.strength}`);

  const a = (await (await alerts.GET(req("/api/v1/alerts?open=1"))).json()) as { alerts: { kind: string; machineId: string; severity: string }[] };
  assert.ok(a.alerts.some((x) => x.kind === "tag" && x.machineId === "cnc-04" && x.severity !== "info"), "an alert is raised");

  const m = (await (await machines.GET()).json()) as { machines: { id: string; live: boolean }[] };
  assert.ok(m.machines.find((x) => x.id === "cnc-04")!.live, "machine reports live");

  const wo = (await plantStore().list<{ id: string; machineId: string; status: string }>("workorder")).find((w) => w.machineId === "cnc-04" && w.status === "draft");
  assert.ok(wo, "a draft work order is created");
  const ctx = { params: Promise.resolve({ id: wo!.id }) };
  r = await wos.PATCH(req(`/api/v1/workorders/${wo!.id}`, { method: "PATCH", body: { action: "approve" }, headers: cookie(mistri) }), ctx);
  assert.equal(r.status, 403, "only the owner approves");
  r = await wos.PATCH(req(`/api/v1/workorders/${wo!.id}`, { method: "PATCH", body: { action: "approve" }, headers: cookie(owner) }), ctx);
  assert.equal(r.status, 200);
  r = await wos.PATCH(req(`/api/v1/workorders/${wo!.id}`, { method: "PATCH", body: { action: "start" }, headers: cookie(mistri) }), ctx);
  assert.equal(r.status, 200);
  r = await wos.PATCH(req(`/api/v1/workorders/${wo!.id}`, { method: "PATCH", body: { action: "complete", finding: "spall", result: "replaced", timeSpentMin: 180 }, headers: cookie(mistri) }), ctx);
  assert.equal(r.status, 200);

  const v = (await (await verify.GET(req("/api/v1/audit/verify", { headers: cookie(owner) }))).json()) as { ok: boolean; checked: number };
  assert.ok(v.ok && v.checked > 5, JSON.stringify(v));
});
