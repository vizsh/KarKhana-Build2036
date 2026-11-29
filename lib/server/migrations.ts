/*
  Versioned Postgres schema. Applied in order, once each, tracked in karkhana_migrations.
  Add new migrations at the end; never edit one that has shipped.
*/
export const MIGRATIONS: { id: string; statements: string[] }[] = [
  {
    id: "001_docs",
    statements: [
      `create sequence if not exists karkhana_version`,
      `create table if not exists karkhana_docs (
        kind text not null,
        id text not null,
        body jsonb not null,
        version bigint not null,
        updated_at timestamptz not null default now(),
        primary key (kind, id)
      )`,
      `create index if not exists karkhana_docs_version on karkhana_docs (version)`,
      `create index if not exists karkhana_docs_kind on karkhana_docs (kind)`,
    ],
  },
  {
    id: "002_readings",
    statements: [
      `create table if not exists karkhana_readings (
        id bigserial primary key,
        machine_id text not null,
        channel text not null,
        ts bigint not null,
        data jsonb not null
      )`,
      `create index if not exists karkhana_readings_mct on karkhana_readings (machine_id, channel, ts desc)`,
      `create index if not exists karkhana_readings_ts on karkhana_readings (ts)`,
    ],
  },
  {
    id: "003_audit",
    statements: [
      `create table if not exists karkhana_audit (
        seq bigserial primary key,
        ts bigint not null,
        actor text not null,
        role text not null,
        action text not null,
        entity text not null,
        entity_id text not null,
        data jsonb,
        prev_hash text not null,
        hash text not null unique
      )`,
      `create index if not exists karkhana_audit_entity on karkhana_audit (entity, entity_id)`,
    ],
  },
];
