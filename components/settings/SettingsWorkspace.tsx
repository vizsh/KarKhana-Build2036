"use client";

import { useCallback, useEffect, useState } from "react";
import clsx from "clsx";
import { ShieldCheck, LinkSimple, UsersThree, Gear, ChartLine, Seal } from "@phosphor-icons/react";
import { api } from "@/lib/live";
import { useSession } from "@/lib/session";
import { Btn, Card, Field, H, inputCls, Notice, Pill, Stat, ago } from "@/components/ops/ui";

type Plant = { id: string; name: string; city: string; tariff: number; demandRate: number; contractKVA: number; gridEF: number; voltage: number; powerFactor: number; shift: { startH: number; endH: number } };
type User = { id: string; name: string; phone: string; role: string; disabled?: boolean; createdAt: number };
type Audit = { seq: number; ts: number; actor: string; role: string; action: string; entity: string; entityId: string; hash: string };
type Metrics = { instanceStartedAt: number; counters: Record<string, number>; timings: Record<string, { n: number; p50: number; p95: number; max: number }>; store: { mode: string; version: number; readings: number }; fleet: { machines: number; devices: number; online: number } };
type Rec = { id: string; issuedAt: number; issuedBy: string; keyId: string; signature: string };

/** Plant settings, people, integrations and the trust trail (audit chain, signed records, metrics). */
export function SettingsWorkspace() {
  const session = useSession((s) => s.session);
  const owner = session?.role === "owner";
  const manager = owner || session?.role === "supervisor";
  const [plant, setPlant] = useState<Plant | null>(null);
  const [integrations, setIntegrations] = useState<Record<string, string>>({});
  const [demand, setDemand] = useState<{ avg15?: number; total?: number } | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [auditLog, setAudit] = useState<Audit[]>([]);
  const [verify, setVerify] = useState<{ ok: boolean; checked: number; brokenAt?: number } | null>(null);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [records, setRecords] = useState<Rec[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const p = await api<{ plant: Plant; integrations: Record<string, string>; demand: { avg15?: number; total?: number } | null }>("/api/v1/plant");
    if (p.ok) {
      setPlant(p.data.plant);
      setIntegrations(p.data.integrations);
      setDemand(p.data.demand);
    }
    if (manager) {
      const [a, m] = await Promise.all([api<{ entries: Audit[] }>("/api/v1/audit?limit=60"), api<Metrics>("/api/v1/metrics")]);
      if (a.ok) setAudit(a.data.entries);
      if (m.ok) setMetrics(m.data);
    }
    if (owner) {
      const [u, r] = await Promise.all([api<{ users: User[] }>("/api/v1/users"), api<{ records: Rec[] }>("/api/v1/records")]);
      if (u.ok) setUsers(u.data.users);
      if (r.ok) setRecords(r.data.records);
    }
  }, [manager, owner]);
  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  const savePlant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!plant) return;
    const { id: _id, ...rest } = plant;
    const r = await api("/api/v1/plant", { method: "PATCH", json: rest });
    setMsg(r.ok ? "Plant settings saved." : r.data.error ?? "Failed");
  };
  const num = (k: keyof Plant) => (e: React.ChangeEvent<HTMLInputElement>) => plant && setPlant({ ...plant, [k]: Number(e.target.value) });

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 py-6 md:px-8">
      <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-fg-faint">Settings · plant, people and the trust trail</p>
      <h1 className="mt-1 font-headline text-[clamp(1.9rem,3.6vw,3rem)] font-semibold leading-[1.02] tracking-[-0.03em] text-fg">Run the plant, prove every action.</h1>
      {!session && <div className="mt-4"><Notice>Sign in to change settings. The owner manages people and plant settings.</Notice></div>}
      {msg && <div className="mt-4"><Notice tone="ok">{msg}</Notice></div>}

      <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-2">
        {plant && (
          <Card>
            <H k="Plant" title={plant.name} right={<Gear size={20} className="text-brass" />} />
            <form onSubmit={savePlant} className="grid grid-cols-2 gap-3">
              <Field label="Energy tariff (₹/kWh)"><input type="number" step="0.1" value={plant.tariff} onChange={num("tariff")} disabled={!owner} className={inputCls} /></Field>
              <Field label="Demand charge (₹/kVA/month)"><input type="number" value={plant.demandRate} onChange={num("demandRate")} disabled={!owner} className={inputCls} /></Field>
              <Field label="Contract demand (kVA)" hint="Alerts at 90% of this, as a 15-minute average"><input type="number" value={plant.contractKVA} onChange={num("contractKVA")} disabled={!owner} className={inputCls} /></Field>
              <Field label="Grid factor (tCO₂/MWh)" hint="CEA 2023-24: 0.727"><input type="number" step="0.001" value={plant.gridEF} onChange={num("gridEF")} disabled={!owner} className={inputCls} /></Field>
              <Field label="Line voltage (V)"><input type="number" value={plant.voltage} onChange={num("voltage")} disabled={!owner} className={inputCls} /></Field>
              <Field label="Power factor"><input type="number" step="0.01" value={plant.powerFactor} onChange={num("powerFactor")} disabled={!owner} className={inputCls} /></Field>
              {owner && <div className="col-span-2 flex justify-end"><Btn tone="primary" type="submit">Save settings</Btn></div>}
            </form>
            {demand?.avg15 !== undefined && (
              <div className="mt-3 text-[13px] text-fg-dim">
                Live demand: <b className="text-fg">{demand.total?.toFixed(1)} kVA</b> now · <b className="text-fg">{demand.avg15.toFixed(1)} kVA</b> 15-minute average · contract {plant.contractKVA} kVA
              </div>
            )}
          </Card>
        )}

        <Card>
          <H k="Integrations" title="What this server is connected to" right={<LinkSimple size={20} className="text-brass" />} />
          <div className="space-y-2">
            {Object.entries(integrations).map(([k, v]) => (
              <div key={k} className="flex items-center justify-between rounded-[8px] bg-white/[0.03] px-3 py-2 text-[13px]">
                <span className="capitalize text-fg-dim">{k.replace(/([A-Z])/g, " $1").toLowerCase()}</span>
                <span className={clsx("font-mono", /not|off|offline|memory|generated/.test(v) ? "text-fg-dim" : "text-[#7ddca3]")}>{v}</span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[12px] text-fg-faint">Configure with environment variables; every one is listed in .env.example. Secrets are never shown here.</p>
        </Card>

        {owner && <Team users={users} onChanged={load} />}

        {manager && (
          <Card>
            <H k="Audit" title="Hash-chained log" right={<ShieldCheck size={20} className="text-brass" />} />
            <div className="mb-3 flex items-center gap-2">
              <Btn onClick={async () => { const r = await api<{ ok: boolean; checked: number; brokenAt?: number }>("/api/v1/audit/verify"); if (r.ok) setVerify(r.data); }}>Verify the chain</Btn>
              {verify && (verify.ok ? <Pill v="ok">intact · {verify.checked} entries</Pill> : <Pill v="critical">broken at #{verify.brokenAt}</Pill>)}
            </div>
            <div className="max-h-[320px] space-y-1 overflow-y-auto">
              {auditLog.map((a) => (
                <div key={a.seq} className="grid grid-cols-[46px_1fr_auto] gap-2 rounded-[6px] bg-white/[0.02] px-2 py-1 text-[12px]">
                  <span className="font-mono text-fg-faint">#{a.seq}</span>
                  <span className="truncate text-fg"><b>{a.action}</b> <span className="text-fg-dim">{a.entity}:{a.entityId} · {a.actor} ({a.role})</span></span>
                  <span className="font-mono text-[10.5px] text-fg-faint">{ago(a.ts)} · {a.hash.slice(0, 8)}</span>
                </div>
              ))}
              {!auditLog.length && <div className="text-[12.5px] text-fg-faint">Nothing logged yet.</div>}
            </div>
            <p className="mt-2 text-[11.5px] text-fg-faint">Each entry stores the SHA-256 of the one before it, so editing or deleting any entry breaks every hash after it.</p>
          </Card>
        )}

        {manager && metrics && (
          <Card>
            <H k="Server" title="Ingest and pipeline" right={<ChartLine size={20} className="text-brass" />} />
            <div className="grid grid-cols-3 gap-2">
              <Stat v={metrics.fleet.online} l={`of ${metrics.fleet.devices} devices online`} />
              <Stat v={metrics.store.readings.toLocaleString("en-IN")} l="stored windows" />
              <Stat v={metrics.counters["ingest.packets"] ?? 0} l="packets this instance" />
            </div>
            <div className="mt-3 space-y-1 text-[12.5px]">
              {Object.entries(metrics.timings).map(([k, t]) => <div key={k} className="flex justify-between"><span className="text-fg-dim">{k}</span><span className="font-mono text-fg">p50 {t.p50} ms · p95 {t.p95} ms · n {t.n}</span></div>)}
              <div className="text-fg-faint">Store: {metrics.store.mode} · version {metrics.store.version} · instance up {ago(metrics.instanceStartedAt)}</div>
            </div>
          </Card>
        )}

        {owner && (
          <Card>
            <H k="Records" title="Signed for lenders" right={<Seal size={20} className="text-brass" />} />
            <div className="space-y-1">
              {records.map((r) => <div key={r.id} className="flex justify-between rounded-[6px] bg-white/[0.03] px-2.5 py-1.5 text-[12.5px]"><span className="font-mono text-fg">{r.id}</span><span className="text-fg-dim">Ed25519 · key {r.keyId.slice(0, 8)} · {ago(r.issuedAt)}</span></div>)}
              {!records.length && <div className="text-[12.5px] text-fg-faint">No records issued yet. Issue one from the Health record page.</div>}
            </div>
            <p className="mt-2 text-[11.5px] text-fg-faint">Public key: <a className="text-brass hover:underline" href="/api/v1/records/public-key">/api/v1/records/public-key</a></p>
          </Card>
        )}
      </div>
    </div>
  );
}

function Team({ users, onChanged }: { users: User[]; onChanged: () => void }) {
  const [f, setF] = useState({ name: "", phone: "", role: "mistri", pin: "" });
  const [err, setErr] = useState<string | null>(null);
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await api("/api/v1/users", { method: "POST", json: f });
    if (r.ok) {
      setF({ name: "", phone: "", role: "mistri", pin: "" });
      setErr(null);
      onChanged();
    } else setErr(r.data.error ?? "Failed");
  };
  const toggle = async (u: User) => {
    await api(`/api/v1/users/${u.id}`, { method: "PATCH", json: { disabled: !u.disabled } });
    onChanged();
  };
  return (
    <Card>
      <H k="People" title="Who can sign in" right={<UsersThree size={20} className="text-brass" />} />
      <div className="space-y-1.5">
        {users.map((u) => (
          <div key={u.id} className={clsx("flex items-center justify-between rounded-[8px] bg-white/[0.03] px-3 py-2 text-[13px]", u.disabled && "opacity-50")}>
            <span className="text-fg">{u.name} <span className="font-mono text-[11.5px] text-fg-dim">{u.phone}</span></span>
            <span className="flex items-center gap-2"><Pill v={u.role === "owner" ? "warning" : "info"}>{u.role}</Pill><button type="button" onClick={() => void toggle(u)} className="text-[12px] text-fg-dim hover:text-fg">{u.disabled ? "Enable" : "Disable"}</button></span>
          </div>
        ))}
        {!users.length && <div className="text-[12.5px] text-fg-faint">Only role PINs so far. Add people so each one signs in with their own phone and PIN.</div>}
      </div>
      <form onSubmit={add} className="mt-3 grid grid-cols-2 gap-2">
        <input required placeholder="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={inputCls} />
        <input required placeholder="Phone (10 digits)" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} className={inputCls} />
        <select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} className={inputCls}><option value="mistri">Mistri</option><option value="supervisor">Supervisor</option><option value="owner">Owner</option></select>
        <input required placeholder="PIN (4-8 digits)" value={f.pin} onChange={(e) => setF({ ...f, pin: e.target.value.replace(/\D/g, "") })} className={inputCls} />
        {err && <p className="col-span-2 text-[12.5px] text-[#ff8a6b]">{err}</p>}
        <div className="col-span-2 flex justify-end"><Btn tone="primary" type="submit">Add person</Btn></div>
      </form>
    </Card>
  );
}
