"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { Plus, Broadcast, Key, ArrowsClockwise, Copy, X, Cpu, WifiHigh, WifiSlash } from "@phosphor-icons/react";
import { api, useLive, type LiveAlert, type LiveDevice, type LiveTag } from "@/lib/live";
import { useSession } from "@/lib/session";
import { Btn, Card, Field, H, inputCls, Notice, Pill, Spark, Stat, ago } from "@/components/ops/ui";

type Machine = { id: string; name: string; type: string; model?: string; ratedKW: number; rpm: number; bearing?: { n: number; d: number; D: number; contactDeg: number }; demo?: boolean; tag: LiveTag | null; devices: LiveDevice[]; live: boolean; today: { seconds: { off: number; idle: number; cutting: number }; kWh: number; peakKVA: number } | null };
type Detail = { machine: Machine; tag: LiveTag | null; baselines: { id: string; stateKey: string; status: string; windows: number; needed: number; stats?: Record<string, { median: number; mad: number }> }[]; devices: LiveDevice[]; days: { date: string; seconds: { off: number; idle: number; cutting: number }; kWh: number; peakKVA: number }[]; alerts: LiveAlert[] };
type Point = { ts: number; channel: string; state?: string; rms: number; kurtosis: number; envRatio?: number; kw?: number };

export function FleetWorkspace() {
  const role = useSession((s) => s.session?.role);
  const manager = role === "owner" || role === "supervisor";
  const connected = useLive((s) => s.connected);
  const liveTags = useLive((s) => s.tags);
  const [machines, setMachines] = useState<Machine[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [newKey, setNewKey] = useState<{ key: string; device: LiveDevice } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await api<{ machines: Machine[] }>("/api/v1/machines");
    if (r.ok) setMachines(r.data.machines);
  }, []);
  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    const t = window.setInterval(() => void load(), 15000);
    return () => {
      window.clearTimeout(id);
      window.clearInterval(t);
    };
  }, [load]);

  const addDevice = async (m: Machine) => {
    const r = await api<{ key: string; device: LiveDevice }>("/api/v1/devices", { method: "POST", json: { machineId: m.id, name: `${m.name} node`, intervalS: 10 } });
    if (r.ok) {
      setNewKey(r.data);
      void load();
    } else setMsg(r.data.error ?? "Could not create the device");
  };
  const relearn = async (m: Machine) => {
    const r = await api(`/api/v1/machines/${m.id}/baseline`, { method: "POST" });
    setMsg(r.ok ? `${m.name}: a new baseline will be learned from the next windows.` : r.data.error ?? "Failed");
    void load();
  };

  const liveCount = machines.filter((m) => m.live).length;
  return (
    <div className="mx-auto w-full max-w-[1500px] px-4 py-6 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-fg-faint">Machines and devices · the real data path</p>
          <h1 className="mt-1 font-headline text-[clamp(1.9rem,3.6vw,3rem)] font-semibold leading-[1.02] tracking-[-0.03em] text-fg">Every machine, every sensor, live.</h1>
          <p className="mt-2 max-w-[70ch] text-[14px] text-fg-dim">
            Devices post to <code className="font-mono text-fg">/api/v1/ingest</code> with their own key. The server analyses each window, learns each machine&apos;s baseline, moves its tag and raises alerts. Machines without a device show the simulation, clearly labelled.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className={clsx("inline-flex h-8 items-center gap-1.5 rounded-full px-3 font-mono text-[11px]", connected ? "bg-[#2f8a57]/15 text-[#7ddca3]" : "bg-white/[0.05] text-fg-dim")}>
            <Broadcast size={13} /> {connected ? "stream live" : "connecting"}
          </span>
          {manager && (
            <Btn tone="primary" onClick={() => setAdding(true)}>
              <Plus size={14} /> Add machine
            </Btn>
          )}
        </div>
      </header>

      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat v={machines.length} l="machines registered" />
        <Stat v={liveCount} l="reporting live" tone={liveCount ? "text-[#7ddca3]" : undefined} />
        <Stat v={machines.reduce((s, m) => s + m.devices.length, 0)} l="active devices" />
        <Stat v={machines.reduce((s, m) => s + (m.today?.kWh ?? 0), 0).toFixed(1)} l="kWh metered today" />
      </div>
      {!manager && <div className="mt-4"><Notice>Sign in as the owner or supervisor to add machines and device keys.</Notice></div>}
      {msg && <div className="mt-4"><Notice tone="ok">{msg}</Notice></div>}

      <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {machines.map((m) => {
          const tag = liveTags[m.id] ?? m.tag;
          const run = m.today ? (m.today.seconds.idle + m.today.seconds.cutting) / 3600 : 0;
          return (
            <Card key={m.id} onClick={() => setSel(m.id)} className={clsx(sel === m.id && "border-brass/60")}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-headline text-[18px] font-semibold text-fg">{m.name}</div>
                  <div className="text-[12px] text-fg-dim">{m.model ?? m.type} · {m.ratedKW} kW · {m.rpm} rpm</div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  {m.live ? <Pill v={tag?.state ?? "learning"} /> : <Pill v="offline">{m.devices.length ? "device silent" : "simulated"}</Pill>}
                  {m.live && <span className="font-mono text-[10px] text-[#7ddca3]">● LIVE</span>}
                </div>
              </div>
              {tag?.baseline && (
                <div className="mt-3">
                  <div className="flex justify-between text-[11.5px] text-fg-dim">
                    <span>Baseline {tag.baseline.status === "ready" ? "learned" : "learning"}</span>
                    <span className="font-mono">{Math.min(tag.baseline.windows, tag.baseline.needed)}/{tag.baseline.needed}</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                    <div className={clsx("h-full", tag.baseline.status === "ready" ? "bg-[#2f8a57]" : "bg-[#3c7d8c]")} style={{ width: `${Math.min(100, (tag.baseline.windows / tag.baseline.needed) * 100)}%` }} />
                  </div>
                </div>
              )}
              {tag && tag.state !== "learning" && m.live && (
                <div className="mt-2 text-[12.5px] text-fg-dim">
                  Strength <b className="text-fg">{tag.strength.toFixed(2)}</b>{tag.fault ? ` · ${tag.fault}` : " · within baseline"}
                </div>
              )}
              <div className="mt-3 space-y-1.5">
                {m.devices.map((d) => (
                  <div key={d.id} className="flex items-center justify-between rounded-[8px] bg-white/[0.03] px-2.5 py-1.5 text-[12px]">
                    <span className="flex items-center gap-1.5 text-fg">{d.online ? <WifiHigh size={13} className="text-[#7ddca3]" /> : <WifiSlash size={13} className="text-fg-faint" />} {d.name}</span>
                    <span className="font-mono text-[10.5px] text-fg-dim">kk_live_{d.keyPrefix}… · {ago(d.lastSeenAt)}</span>
                  </div>
                ))}
                {!m.devices.length && <div className="text-[12px] text-fg-faint">No device yet.</div>}
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div><div className="font-mono text-[14px] text-fg">{run.toFixed(1)} h</div><div className="text-[10.5px] text-fg-faint">running today</div></div>
                <div><div className="font-mono text-[14px] text-fg">{(m.today?.kWh ?? 0).toFixed(1)}</div><div className="text-[10.5px] text-fg-faint">kWh today</div></div>
                <div><div className="font-mono text-[14px] text-fg">{(m.today?.peakKVA ?? 0).toFixed(1)}</div><div className="text-[10.5px] text-fg-faint">peak kVA</div></div>
              </div>
              {manager && (
                <div className="mt-3 flex gap-2" onClick={(e) => e.stopPropagation()}>
                  <Btn onClick={() => void addDevice(m)}><Key size={13} /> New device key</Btn>
                  <Btn onClick={() => void relearn(m)} title="After a repair or a sensor move"><ArrowsClockwise size={13} /> Re-learn</Btn>
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {sel && <MachineDetail id={sel} onClose={() => setSel(null)} manager={manager} onChanged={load} />}
      {adding && <AddMachine onClose={() => setAdding(false)} onDone={() => { setAdding(false); void load(); }} />}
      {newKey && <KeyDialog k={newKey} onClose={() => setNewKey(null)} />}
    </div>
  );
}

function MachineDetail({ id, onClose, manager, onChanged }: { id: string; onClose: () => void; manager: boolean; onChanged: () => void }) {
  const [d, setD] = useState<Detail | null>(null);
  const [pts, setPts] = useState<Point[]>([]);
  const liveTag = useLive((s) => s.tags[id]);
  useEffect(() => {
    let alive = true;
    const go = async () => {
      const [a, b] = await Promise.all([api<Detail>(`/api/v1/machines/${id}`), api<{ points: Point[] }>(`/api/v1/machines/${id}/readings?hours=72&limit=1500`)]);
      if (!alive) return;
      if (a.ok) setD(a.data);
      if (b.ok) setPts(b.data.points);
    };
    void go();
    const t = window.setInterval(go, 8000);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [id]);
  if (!d) return null;
  const tag = liveTag ?? d.tag;
  const vib = pts.filter((p) => p.envRatio !== undefined);
  const cur = pts.filter((p) => p.kw !== undefined);
  const bl = d.baselines.find((b) => b.status === "ready" && b.stats);
  const thr = bl?.stats ? bl.stats.envRatio.median + 1.4826 * bl.stats.envRatio.mad * 6 : undefined;
  const remove = async () => {
    if (!confirm(`Remove ${d.machine.name} and revoke its devices?`)) return;
    const r = await api(`/api/v1/machines/${id}`, { method: "DELETE" });
    if (r.ok) {
      onChanged();
      onClose();
    } else alert(r.data.error);
  };
  return (
    <div className="fixed inset-y-3 right-3 z-[80] w-[min(560px,calc(100vw-24px))] overflow-y-auto rounded-[18px] border border-white/10 bg-[#0e1213]/98 p-5 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)] backdrop-blur">
      <div className="flex items-start justify-between">
        <div>
          <div className="font-mono text-[10.5px] uppercase text-brass">Machine detail</div>
          <div className="font-headline text-[24px] font-semibold text-fg">{d.machine.name}</div>
          <div className="text-[12.5px] text-fg-dim">{d.machine.model ?? d.machine.type} · {d.machine.ratedKW} kW · {d.machine.rpm} rpm{d.machine.bearing ? ` · bearing ${d.machine.bearing.n} balls, ${d.machine.bearing.d}/${d.machine.bearing.D} mm, ${d.machine.bearing.contactDeg}°` : " · bearing geometry not set"}</div>
        </div>
        <button type="button" onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full text-fg-dim hover:bg-white/[0.07]" aria-label="Close"><X size={16} /></button>
      </div>
      {tag && (
        <div className="mt-4 rounded-[12px] bg-white/[0.03] p-3">
          <div className="flex items-center gap-2"><Pill v={tag.state} /><span className="text-[13px] text-fg-dim">since {ago(tag.since)} · strength {tag.strength.toFixed(2)}{tag.tempC !== undefined ? ` · ${tag.tempC} °C` : ""}</span></div>
          {tag.fault && <div className="mt-2 text-[13.5px] text-fg">{tag.fault}</div>}
          {tag.evidence.length > 0 && (
            <table className="mt-2 w-full text-[12px]">
              <thead><tr className="text-left text-fg-faint"><th className="py-1 font-normal">Evidence</th><th className="font-normal">Now</th><th className="font-normal">Usual</th><th className="font-normal">z</th></tr></thead>
              <tbody>{tag.evidence.map((e) => <tr key={e.label} className="border-t border-white/[0.06]"><td className="py-1 text-fg-dim">{e.label}</td><td className="font-mono text-fg">{e.value}</td><td className="font-mono text-fg-dim">{e.baseline}</td><td className={clsx("font-mono", e.z > 3 ? "text-[#ff8a6b]" : "text-fg-dim")}>{e.z}</td></tr>)}</tbody>
            </table>
          )}
          {tag.prognosis && <div className="mt-2 text-[12.5px] text-fg-dim">{tag.prognosis.hi < 1 ? <>Trend: <b className="text-fg">already at the alarm level</b></> : <>Trend: about <b className="text-fg">{tag.prognosis.lo}–{tag.prognosis.hi} days</b> to the alarm level</>} (fit R² {Number(tag.prognosis.r2).toFixed(2)}).</div>}
        </div>
      )}
      <div className="mt-4 space-y-2">
        <Spark label="Envelope at BPFO ÷ noise floor (72 h)" points={vib.map((p) => ({ t: p.ts, v: p.envRatio! }))} threshold={thr} color="#ff8a6b" />
        <Spark label="Vibration RMS, g" points={vib.map((p) => ({ t: p.ts, v: p.rms }))} color="#e0c27e" />
        <Spark label="Electrical load, kW" points={cur.map((p) => ({ t: p.ts, v: p.kw! }))} color="#5aa6b5" />
      </div>
      <H k="Last 7 days" title="Time in each state" />
      <div className="space-y-1.5">
        {d.days.length ? d.days.map((x) => {
          const tot = x.seconds.off + x.seconds.idle + x.seconds.cutting || 1;
          return (
            <div key={x.date} className="flex items-center gap-2 text-[11.5px]">
              <span className="w-20 font-mono text-fg-dim">{x.date.slice(5)}</span>
              <div className="flex h-3 flex-1 overflow-hidden rounded-full bg-white/[0.05]">
                <div className="bg-[#2f8a57]" style={{ width: `${(x.seconds.cutting / tot) * 100}%` }} />
                <div className="bg-[#d99a2b]" style={{ width: `${(x.seconds.idle / tot) * 100}%` }} />
              </div>
              <span className="w-24 text-right font-mono text-fg">{x.kWh.toFixed(1)} kWh</span>
            </div>
          );
        }) : <div className="text-[12.5px] text-fg-faint">No metered current yet. Clip a current clamp to see cutting, idle and energy.</div>}
      </div>
      <H k="Baselines" title="What normal means for this machine" />
      <div className="space-y-1.5 text-[12.5px]">
        {d.baselines.length ? d.baselines.map((b) => <div key={b.id} className="flex justify-between rounded-[8px] bg-white/[0.03] px-2.5 py-1.5"><span className="text-fg">{b.stateKey} state</span><span className="font-mono text-fg-dim">{b.status} · {b.windows}/{b.needed}{b.stats ? ` · env ${b.stats.envRatio.median.toFixed(2)}×` : ""}</span></div>) : <div className="text-fg-faint">No windows yet.</div>}
      </div>
      <H k="Alerts" title="Recent" />
      <div className="space-y-1.5">{d.alerts.slice(0, 6).map((a) => <div key={a.id} className="rounded-[8px] bg-white/[0.03] px-2.5 py-1.5 text-[12.5px]"><Pill v={a.severity} className="mr-2" />{a.title} <span className="text-fg-faint">· {ago(a.createdAt)}</span></div>)}{!d.alerts.length && <div className="text-[12.5px] text-fg-faint">None.</div>}</div>
      <div className="mt-4 flex gap-2">
        <Link href="/alerts" className="text-[13px] text-brass hover:underline">All alerts</Link>
        {manager && d.machine.demo === undefined && <Btn tone="danger" onClick={() => void remove()} className="ml-auto">Remove machine</Btn>}
      </div>
    </div>
  );
}

function AddMachine({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ name: "", type: "vmc", model: "", ratedKW: "11", rpm: "6000", n: "", d: "", D: "", angle: "0" });
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const bearing = f.n && f.d && f.D ? { n: Number(f.n), d: Number(f.d), D: Number(f.D), contactDeg: Number(f.angle) } : undefined;
    const r = await api("/api/v1/machines", { method: "POST", json: { name: f.name, type: f.type, model: f.model || undefined, ratedKW: Number(f.ratedKW), rpm: Number(f.rpm), bearing } });
    if (r.ok) onDone();
    else setErr(r.data.error ?? "Could not save");
  };
  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-black/60 p-4" onClick={onClose}>
      <form onSubmit={save} onClick={(e) => e.stopPropagation()} className="w-full max-w-[560px] rounded-[18px] border border-white/10 bg-[#101415] p-5">
        <H k="Register" title="Add a machine" />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Name"><input required value={f.name} onChange={set("name")} className={inputCls} placeholder="CNC-07" /></Field>
          <Field label="Type"><select value={f.type} onChange={set("type")} className={inputCls}><option value="vmc">Machining centre</option><option value="lathe">Lathe</option><option value="compressor">Compressor</option><option value="other">Other</option></select></Field>
          <Field label="Model"><input value={f.model} onChange={set("model")} className={inputCls} /></Field>
          <Field label="Rated power (kW)"><input required type="number" step="0.1" value={f.ratedKW} onChange={set("ratedKW")} className={inputCls} /></Field>
          <Field label="Spindle speed (rpm)"><input required type="number" value={f.rpm} onChange={set("rpm")} className={inputCls} /></Field>
          <Field label="Bearing balls" hint="From the spindle maker's data"><input type="number" value={f.n} onChange={set("n")} className={inputCls} /></Field>
          <Field label="Ball diameter (mm)"><input type="number" step="0.01" value={f.d} onChange={set("d")} className={inputCls} /></Field>
          <Field label="Pitch diameter (mm)"><input type="number" step="0.01" value={f.D} onChange={set("D")} className={inputCls} /></Field>
          <Field label="Contact angle (°)"><input type="number" value={f.angle} onChange={set("angle")} className={inputCls} /></Field>
        </div>
        {err && <p className="mt-3 text-[13px] text-[#ff8a6b]">{err}</p>}
        <div className="mt-4 flex justify-end gap-2"><Btn onClick={onClose}>Cancel</Btn><Btn tone="primary" type="submit">Save machine</Btn></div>
      </form>
    </div>
  );
}

function KeyDialog({ k, onClose }: { k: { key: string; device: LiveDevice }; onClose: () => void }) {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const copy = (s: string) => void navigator.clipboard.writeText(s);
  const sim = `npx tsx scripts/device-sim.ts --url ${origin} --key ${k.key} --scenario degrade`;
  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-black/60 p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-[640px] rounded-[18px] border border-white/10 bg-[#101415] p-5">
        <H k="Device created" title={k.device.name} right={<Cpu size={22} className="text-brass" />} />
        <Notice tone="warn">Copy this key now. It is shown only once; the server keeps only its SHA-256 hash.</Notice>
        <div className="mt-3 flex items-center gap-2 rounded-[10px] bg-black/40 p-3 font-mono text-[12.5px] text-fg break-all">{k.key}<button type="button" onClick={() => copy(k.key)} className="ml-auto shrink-0 text-fg-dim hover:text-fg" aria-label="Copy key"><Copy size={16} /></button></div>
        <div className="mt-4 text-[12.5px] text-fg-dim">In the firmware (<code className="font-mono">firmware/esp32-karkhana</code>) set:</div>
        <pre className="mt-1 overflow-x-auto rounded-[10px] bg-black/40 p-3 font-mono text-[12px] text-fg">{`const char* SERVER     = "${origin}";\nconst char* DEVICE_KEY = "${k.key}";`}</pre>
        <div className="mt-3 text-[12.5px] text-fg-dim">No hardware yet? Stream a healthy week, then a failing bearing, from this computer:</div>
        <pre className="mt-1 overflow-x-auto rounded-[10px] bg-black/40 p-3 font-mono text-[12px] text-fg">{sim}</pre>
        <div className="mt-4 flex justify-end gap-2"><Btn onClick={() => copy(sim)}><Copy size={13} /> Copy command</Btn><Btn tone="primary" onClick={onClose}>Done</Btn></div>
      </div>
    </div>
  );
}
