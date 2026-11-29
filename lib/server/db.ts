import "server-only";
import { createHash } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { MIGRATIONS } from "./migrations";

/*
  The plant's shared record. Three parts behind one interface:

  1. Documents: versioned JSON (work orders, events, machines, devices, tags, alerts, parts,
     users, baselines, records...). Every write takes the next version number, so a client can
     ask "what changed since version N" and get exactly that (sync and the live stream use this).
  2. Readings: an append-only time series of analysed sensor windows (one row per window),
     queried by machine, channel and time.
  3. Audit log: an append-only, hash-chained log. Each entry stores the hash of the previous one,
     so any edit or deletion breaks the chain and /api/v1/audit/verify finds it.

  Two backends:
  - Postgres (Neon serverless driver over HTTP) when DATABASE_URL is set. Durable. Schema comes
    from versioned migrations (lib/server/migrations.ts), applied on first use or with
    `npx tsx scripts/migrate.ts`.
  - Server memory otherwise. Fine for a demo; on serverless hosting it can reset when an instance
    is recycled, and /api/health says so.
*/

export type DocKind =
  | "workorder" | "event" | "telemetry" | "control"
  | "plant" | "user" | "machine" | "device" | "tag" | "alert" | "part" | "baseline" | "record" | "daily" | "kv";
export type Doc = { kind: DocKind; id: string; body: unknown; version: number; updatedAt: number };
export type StoreMode = "postgres" | "memory";

export type Reading = {
  machineId: string;
  channel: string;
  ts: number;
  fs: number;
  n: number;
  unit: string;
  source: string;
  deviceId?: string;
  /** coarse operating state derived from current, when known */
  state?: string;
  features: { rms: number; peak: number; crest: number; kurtosis: number };
  /** envelope amplitude at the bearing defect frequencies over the noise floor */
  defect?: { bpfoHz: number; bpfoEnv: number; bpfiHz: number; bpfiEnv: number; floor: number };
  quality: { verdict: string; clipped: number; flatline: boolean };
  /** for current channels: estimated electrical load */
  kw?: number;
  kva?: number;
};

export type AuditEntry = {
  seq: number;
  ts: number;
  actor: string;
  role: string;
  action: string;
  entity: string;
  entityId: string;
  data: unknown;
  prevHash: string;
  hash: string;
};
export type AuditInput = Omit<AuditEntry, "seq" | "ts" | "prevHash" | "hash">;

export interface PlantStore {
  mode: StoreMode;
  since(version: number, kinds?: DocKind[]): Promise<{ version: number; docs: Doc[] }>;
  put(docs: { kind: DocKind; id: string; body: unknown }[]): Promise<number>;
  get<T = unknown>(kind: DocKind, id: string): Promise<T | null>;
  list<T = unknown>(kind: DocKind): Promise<T[]>;
  remove(kind: DocKind, id: string): Promise<void>;
  head(): Promise<number>;
  /** delete work orders, events and telemetry, then write a reset marker */
  reset(): Promise<number>;

  addReading(r: Reading): Promise<void>;
  readings(q: { machineId: string; channel?: string; since?: number; until?: number; limit?: number }): Promise<Reading[]>;
  /** remove raw readings older than `before`, returning how many were removed */
  pruneReadings(before: number): Promise<number>;
  countReadings(): Promise<number>;

  appendAudit(e: AuditInput): Promise<AuditEntry>;
  audit(q?: { limit?: number; entity?: string; entityId?: string }): Promise<AuditEntry[]>;
}

const RESET_KINDS: DocKind[] = ["workorder", "event", "telemetry", "tag", "alert", "daily"];

export function auditHash(prevHash: string, e: Omit<AuditEntry, "seq" | "hash" | "prevHash">) {
  return createHash("sha256").update(prevHash + JSON.stringify([e.ts, e.actor, e.role, e.action, e.entity, e.entityId, e.data])).digest("hex");
}

/* ---------------- memory ---------------- */

type Mem = { version: number; docs: Map<string, Doc>; readings: Map<string, Reading[]>; audit: AuditEntry[] };
const g = globalThis as unknown as { __karkhanaMem?: Mem };
const MAX_READINGS_PER_CHANNEL = 20_000;

function memoryStore(): PlantStore {
  const mem: Mem = (g.__karkhanaMem ??= { version: 0, docs: new Map(), readings: new Map(), audit: [] });
  // instances created by an older build may lack the newer fields
  const loose = mem as Partial<Mem>;
  loose.readings ??= new Map<string, Reading[]>();
  loose.audit ??= [] as AuditEntry[];
  const key = (k: DocKind, id: string) => `${k}:${id}`;
  return {
    mode: "memory",
    async since(v, kinds) {
      const docs = [...mem.docs.values()].filter((d) => d.version > v && (!kinds || kinds.includes(d.kind))).sort((a, b) => a.version - b.version);
      return { version: mem.version, docs };
    },
    async put(docs) {
      for (const d of docs) {
        mem.version += 1;
        mem.docs.set(key(d.kind, d.id), { ...d, version: mem.version, updatedAt: Date.now() });
      }
      return mem.version;
    },
    async get(kind, id) {
      return (mem.docs.get(key(kind, id))?.body ?? null) as never;
    },
    async list(kind) {
      return [...mem.docs.values()].filter((d) => d.kind === kind).map((d) => d.body) as never;
    },
    async remove(kind, id) {
      mem.docs.delete(key(kind, id));
      mem.version += 1;
    },
    async head() {
      return mem.version;
    },
    async reset() {
      for (const [k, d] of mem.docs) if (RESET_KINDS.includes(d.kind)) mem.docs.delete(k);
      mem.readings.clear();
      mem.version += 1;
      mem.docs.set(key("control", "reset"), { kind: "control", id: "reset", body: { at: Date.now() }, version: mem.version, updatedAt: Date.now() });
      return mem.version;
    },
    async addReading(r) {
      const k = `${r.machineId}:${r.channel}`;
      const arr = mem.readings.get(k) ?? [];
      arr.push(r);
      if (arr.length > MAX_READINGS_PER_CHANNEL) arr.splice(0, arr.length - MAX_READINGS_PER_CHANNEL);
      mem.readings.set(k, arr);
    },
    async readings({ machineId, channel, since = 0, until = Infinity, limit = 500 }) {
      const out: Reading[] = [];
      for (const [k, arr] of mem.readings) {
        const [m, c] = k.split(":");
        if (m !== machineId || (channel && c !== channel)) continue;
        for (const r of arr) if (r.ts >= since && r.ts <= until) out.push(r);
      }
      return out.sort((a, b) => a.ts - b.ts).slice(-limit);
    },
    async pruneReadings(before) {
      let n = 0;
      for (const [k, arr] of mem.readings) {
        const keep = arr.filter((r) => r.ts >= before);
        n += arr.length - keep.length;
        mem.readings.set(k, keep);
      }
      return n;
    },
    async countReadings() {
      let n = 0;
      for (const arr of mem.readings.values()) n += arr.length;
      return n;
    },
    async appendAudit(e) {
      const prev = mem.audit[mem.audit.length - 1];
      const base = { ...e, ts: Date.now() };
      const prevHash = prev?.hash ?? "genesis";
      const entry: AuditEntry = { ...base, seq: (prev?.seq ?? 0) + 1, prevHash, hash: auditHash(prevHash, base) };
      mem.audit.push(entry);
      return entry;
    },
    async audit({ limit = 200, entity, entityId } = {}) {
      return mem.audit.filter((a) => (!entity || a.entity === entity) && (!entityId || a.entityId === entityId)).slice(-limit);
    },
  };
}

/* ---------------- postgres ---------------- */

function postgresStore(url: string): PlantStore {
  const sql = neon(url);
  let ready: Promise<unknown> | null = null;
  const init = () =>
    (ready ??= (async () => {
      await sql`create table if not exists karkhana_migrations (id text primary key, applied_at timestamptz not null default now())`;
      const done = new Set(((await sql`select id from karkhana_migrations`) as { id: string }[]).map((r) => r.id));
      for (const m of MIGRATIONS) {
        if (done.has(m.id)) continue;
        for (const stmt of m.statements) await sql.query(stmt);
        await sql`insert into karkhana_migrations (id) values (${m.id}) on conflict do nothing`;
      }
    })());
  const row = (r: Record<string, unknown>): Doc => ({ kind: r.kind as DocKind, id: String(r.id), body: r.body, version: Number(r.version), updatedAt: new Date(String(r.updated_at)).getTime() });
  const headV = async () => Number(((await sql`select coalesce(max(version), 0) as v from karkhana_docs`)[0] as { v: string | number }).v);
  const toReading = (r: Record<string, unknown>) => ({ ...(r.data as Reading), ts: Number(r.ts) });
  const toAudit = (r: Record<string, unknown>): AuditEntry => ({ seq: Number(r.seq), ts: Number(r.ts), actor: String(r.actor), role: String(r.role), action: String(r.action), entity: String(r.entity), entityId: String(r.entity_id), data: r.data, prevHash: String(r.prev_hash), hash: String(r.hash) });

  return {
    mode: "postgres",
    async since(v, kinds) {
      await init();
      const rows = (kinds
        ? await sql`select * from karkhana_docs where version > ${v} and kind = any(${kinds}) order by version limit 2000`
        : await sql`select * from karkhana_docs where version > ${v} order by version limit 2000`) as Record<string, unknown>[];
      return { version: await headV(), docs: rows.map(row) };
    },
    async put(docs) {
      await init();
      for (const d of docs) {
        await sql`insert into karkhana_docs (kind, id, body, version, updated_at)
          values (${d.kind}, ${d.id}, ${JSON.stringify(d.body)}::jsonb, nextval('karkhana_version'), now())
          on conflict (kind, id) do update set body = excluded.body, version = excluded.version, updated_at = now()`;
      }
      return headV();
    },
    async get(kind, id) {
      await init();
      const r = (await sql`select body from karkhana_docs where kind = ${kind} and id = ${id}`) as { body: unknown }[];
      return (r[0]?.body ?? null) as never;
    },
    async list(kind) {
      await init();
      return ((await sql`select body from karkhana_docs where kind = ${kind} order by version`) as { body: unknown }[]).map((r) => r.body) as never;
    },
    async remove(kind, id) {
      await init();
      await sql`delete from karkhana_docs where kind = ${kind} and id = ${id}`;
    },
    async head() {
      await init();
      return headV();
    },
    async reset() {
      await init();
      await sql`delete from karkhana_docs where kind = any(${RESET_KINDS})`;
      await sql`delete from karkhana_readings`;
      await sql`insert into karkhana_docs (kind, id, body, version, updated_at)
        values ('control', 'reset', ${JSON.stringify({ at: Date.now() })}::jsonb, nextval('karkhana_version'), now())
        on conflict (kind, id) do update set body = excluded.body, version = excluded.version, updated_at = now()`;
      return headV();
    },
    async addReading(r) {
      await init();
      await sql`insert into karkhana_readings (machine_id, channel, ts, data) values (${r.machineId}, ${r.channel}, ${r.ts}, ${JSON.stringify(r)}::jsonb)`;
    },
    async readings({ machineId, channel, since = 0, until = Number.MAX_SAFE_INTEGER, limit = 500 }) {
      await init();
      const rows = (channel
        ? await sql`select ts, data from karkhana_readings where machine_id = ${machineId} and channel = ${channel} and ts between ${since} and ${until} order by ts desc limit ${limit}`
        : await sql`select ts, data from karkhana_readings where machine_id = ${machineId} and ts between ${since} and ${until} order by ts desc limit ${limit}`) as Record<string, unknown>[];
      return rows.map(toReading).reverse();
    },
    async pruneReadings(before) {
      await init();
      const r = (await sql`with d as (delete from karkhana_readings where ts < ${before} returning 1) select count(*)::int as n from d`) as { n: number }[];
      return r[0]?.n ?? 0;
    },
    async countReadings() {
      await init();
      return Number(((await sql`select count(*)::bigint as n from karkhana_readings`)[0] as { n: string }).n);
    },
    async appendAudit(e) {
      await init();
      const prev = (await sql`select hash, seq from karkhana_audit order by seq desc limit 1`) as { hash: string; seq: string }[];
      const base = { ...e, ts: Date.now() };
      const prevHash = prev[0]?.hash ?? "genesis";
      const hash = auditHash(prevHash, base);
      const r = (await sql`insert into karkhana_audit (ts, actor, role, action, entity, entity_id, data, prev_hash, hash)
        values (${base.ts}, ${e.actor}, ${e.role}, ${e.action}, ${e.entity}, ${e.entityId}, ${JSON.stringify(e.data ?? null)}::jsonb, ${prevHash}, ${hash}) returning seq`) as { seq: string }[];
      return { ...base, seq: Number(r[0].seq), prevHash, hash };
    },
    async audit({ limit = 200, entity, entityId } = {}) {
      await init();
      const rows = (entity && entityId
        ? await sql`select * from karkhana_audit where entity = ${entity} and entity_id = ${entityId} order by seq desc limit ${limit}`
        : entity
          ? await sql`select * from karkhana_audit where entity = ${entity} order by seq desc limit ${limit}`
          : await sql`select * from karkhana_audit order by seq desc limit ${limit}`) as Record<string, unknown>[];
      return rows.map(toAudit).reverse();
    },
  };
}

let store: PlantStore | null = null;
export function plantStore(): PlantStore {
  if (store) return store;
  const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
  store = url ? postgresStore(url) : memoryStore();
  return store;
}
