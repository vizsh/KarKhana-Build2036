import "server-only";
import { neon } from "@neondatabase/serverless";

/*
  The plant's shared record: work orders, timeline events, telemetry summaries and control
  markers, as versioned JSON documents. Every write takes the next version number, so a
  client asks "what changed since version N" and gets exactly that.

  Two backends behind one interface:
  - Postgres (Neon serverless driver over HTTP) when DATABASE_URL is set. Durable.
  - Server memory otherwise. Fine for a demo; on serverless hosting it can reset when an
    instance is recycled, and the UI says so.
*/

export type DocKind = "workorder" | "event" | "telemetry" | "control";
export type Doc = { kind: DocKind; id: string; body: unknown; version: number; updatedAt: number };
export type StoreMode = "postgres" | "memory";

export interface PlantStore {
  mode: StoreMode;
  since(version: number, kinds?: DocKind[]): Promise<{ version: number; docs: Doc[] }>;
  put(docs: { kind: DocKind; id: string; body: unknown }[]): Promise<number>;
  /** delete work orders, events and telemetry, then write a reset marker */
  reset(): Promise<number>;
}

/* ---------------- memory ---------------- */

type Mem = { version: number; docs: Map<string, Doc> };
const g = globalThis as unknown as { __karkhanaMem?: Mem };

function memoryStore(): PlantStore {
  const mem = (g.__karkhanaMem ??= { version: 0, docs: new Map() });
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
    async reset() {
      for (const [k, d] of mem.docs) if (d.kind !== "control") mem.docs.delete(k);
      mem.version += 1;
      mem.docs.set(key("control", "reset"), { kind: "control", id: "reset", body: { at: Date.now() }, version: mem.version, updatedAt: Date.now() });
      return mem.version;
    },
  };
}

/* ---------------- postgres ---------------- */

function postgresStore(url: string): PlantStore {
  const sql = neon(url);
  let ready: Promise<unknown> | null = null;
  const init = () =>
    (ready ??= (async () => {
      await sql`create sequence if not exists karkhana_version`;
      await sql`create table if not exists karkhana_docs (
        kind text not null,
        id text not null,
        body jsonb not null,
        version bigint not null,
        updated_at timestamptz not null default now(),
        primary key (kind, id)
      )`;
      await sql`create index if not exists karkhana_docs_version on karkhana_docs (version)`;
    })());
  const row = (r: Record<string, unknown>): Doc => ({ kind: r.kind as DocKind, id: String(r.id), body: r.body, version: Number(r.version), updatedAt: new Date(String(r.updated_at)).getTime() });
  const head = async () => Number(((await sql`select coalesce(max(version), 0) as v from karkhana_docs`)[0] as { v: string | number }).v);

  return {
    mode: "postgres",
    async since(v, kinds) {
      await init();
      const rows = (kinds
        ? await sql`select * from karkhana_docs where version > ${v} and kind = any(${kinds}) order by version limit 2000`
        : await sql`select * from karkhana_docs where version > ${v} order by version limit 2000`) as Record<string, unknown>[];
      return { version: await head(), docs: rows.map(row) };
    },
    async put(docs) {
      await init();
      for (const d of docs) {
        await sql`insert into karkhana_docs (kind, id, body, version, updated_at)
          values (${d.kind}, ${d.id}, ${JSON.stringify(d.body)}::jsonb, nextval('karkhana_version'), now())
          on conflict (kind, id) do update set body = excluded.body, version = excluded.version, updated_at = now()`;
      }
      return head();
    },
    async reset() {
      await init();
      await sql`delete from karkhana_docs where kind <> 'control'`;
      await sql`insert into karkhana_docs (kind, id, body, version, updated_at)
        values ('control', 'reset', ${JSON.stringify({ at: Date.now() })}::jsonb, nextval('karkhana_version'), now())
        on conflict (kind, id) do update set body = excluded.body, version = excluded.version, updated_at = now()`;
      return head();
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
