/* Applies the Postgres migrations (lib/server/migrations.ts). Run: DATABASE_URL=... npm run migrate */
import { neon } from "@neondatabase/serverless";
import { MIGRATIONS } from "../lib/server/migrations";

const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
if (!url) {
  console.error("Set DATABASE_URL (Neon/Postgres) first.");
  process.exit(1);
}
const sql = neon(url);
await sql`create table if not exists karkhana_migrations (id text primary key, applied_at timestamptz not null default now())`;
const done = new Set(((await sql`select id from karkhana_migrations`) as { id: string }[]).map((r) => r.id));
for (const m of MIGRATIONS) {
  if (done.has(m.id)) {
    console.log(`= ${m.id}`);
    continue;
  }
  for (const s of m.statements) await sql.query(s);
  await sql`insert into karkhana_migrations (id) values (${m.id})`;
  console.log(`+ ${m.id}`);
}
console.log("schema up to date");
