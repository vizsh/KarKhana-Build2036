"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { Pause, Play, ArrowsClockwise } from "@phosphor-icons/react";
import { DEFAULT_LINE, simulateLine, speedupGains, type StationIn, type Snapshot } from "@/lib/engine/flow";
import { inr } from "@/lib/engine/decision";
import { useKarkhana } from "@/lib/store";
import { PanelHead } from "@/components/ui/controls";
import { ProvenanceMark } from "@/components/world/Marks";
import { Plate } from "@/components/world/Plate";

const STATE_COLOR = { busy: "var(--ok)", starved: "#5a6163", blocked: "var(--brass)", down: "var(--stop)" } as const;
const SPEEDS = [60, 300, 1200] as const;

export function FlowWorkspace() {
  const breakdownH = useKarkhana((s) => s.decision.unplannedDowntimeH);
  const [stations, setStations] = useState<StationIn[]>(DEFAULT_LINE);
  const [hours, setHours] = useState<8 | 96>(96);
  const [seed, setSeed] = useState(3);
  const [outage, setOutage] = useState(true);
  const [perPart, setPerPart] = useState(140);

  const input = useMemo(() => ({ stations, hours, seed }), [stations, hours, seed]);
  const deferred = useDeferredValue(input);
  const outageSpec = useMemo(() => ({ stationId: "mill", atH: hours > 8 ? 10 : 2, forH: Math.min(hours > 8 ? breakdownH : 5, hours - 1) }), [hours, breakdownH]);
  const base = useMemo(() => simulateLine({ ...deferred, outage: null }), [deferred]);
  const hit = useMemo(() => simulateLine({ ...deferred, outage: outageSpec }), [deferred, outageSpec]);
  const gains = useMemo(() => speedupGains(deferred), [deferred]);
  const shown = outage ? hit : base;
  const bn = gains.reduce((a, b) => (b.extraPerH > a.extraPerH ? b : a));
  const bnStation = stations.find((s) => s.id === bn.id)!;
  const lost = base.out - hit.out;
  const stale = deferred !== input;

  const edit = (id: string, p: Partial<StationIn>) => setStations((ss) => ss.map((s) => (s.id === id ? { ...s, ...p } : s)));

  return (
    <div className="mx-auto grid w-full max-w-[1600px] grid-cols-1 gap-x-10 gap-y-8 px-4 py-6 md:px-8 xl:grid-cols-[minmax(0,1fr)_340px]">
      <header className="xl:col-span-2">
        <h1 className="font-headline text-[34px] font-semibold leading-[1.02] tracking-[-0.03em] text-fg md:text-[42px]">Where does the line lose its output?</h1>
        <p className="mt-2 max-w-[78ch] text-[14.5px] leading-relaxed text-fg-dim">
          A discrete-event model of Demo Plant 01&apos;s bracket line: five stations, buffers between them, random cycle times and breakdowns, one-second resolution. Change any station and the whole run recomputes.
        </p>
      </header>

      <main className={clsx("flex min-w-0 flex-col gap-8 transition-opacity", stale && "opacity-70")}>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <Seg label="Horizon" value={String(hours)} onChange={(v) => setHours(Number(v) as 8 | 96)} options={[["8", "One shift"], ["96", "One week"]]} />
          <label className="inline-flex items-center gap-2 text-[13.5px] text-fg">
            <input type="checkbox" checked={outage} onChange={(e) => setOutage(e.target.checked)} className="accent-[var(--stop)]" />
            CNC-04 spindle bearing fails at hour {outageSpec.atH}, down {outageSpec.forH} h
          </label>
          <button type="button" onClick={() => setSeed((s) => s + 1)} className="inline-flex h-8 items-center gap-1.5 rounded-[1px] border border-[var(--rule)] px-3 font-mono text-[11px] uppercase text-fg-dim hover:text-fg">
            <ArrowsClockwise size={13} /> Another week, run {seed - 2}
          </button>
          <ProvenanceMark kind="simulated" />
        </div>

        <Playback key={`${hours}-${seed}-${outage}`} snaps={shown.snaps} stations={stations} hours={hours} outage={outage ? outageSpec : null} />

        <section aria-labelledby="st-h">
          <PanelHead>
            <span id="st-h">Stations</span>
          </PanelHead>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left">
              <thead>
                <tr className="font-mono text-[10px] uppercase text-fg-faint">
                  <th className="py-2 pr-3 font-normal">Station</th>
                  <th className="py-2 pr-3 font-normal">Cycle, min</th>
                  <th className="py-2 pr-3 font-normal">Buffer in</th>
                  <th className="py-2 pr-3 font-normal">MTBF, h</th>
                  <th className="py-2 pr-3 font-normal">Repair, min</th>
                  <th className="w-[34%] py-2 font-normal">Time share</th>
                </tr>
              </thead>
              <tbody>
                {stations.map((s, i) => {
                  const st = shown.stats[i];
                  return (
                    <tr key={s.id} className={clsx("border-t border-[var(--rule)] align-middle", s.id === bn.id && "bg-graphite-2")}>
                      <td className="py-3 pr-3">
                        <div className="font-display text-[16px] font-semibold uppercase tracking-[0.04em]">{s.name}</div>
                        <div className="font-mono text-[10.5px] text-fg-faint">
                          {s.machineId ?? "manual"}
                          {s.id === bn.id && <span className="ml-2 text-inspect">bottleneck</span>}
                        </div>
                      </td>
                      <td className="py-3 pr-3">
                        <Num value={s.cycleMin} min={0.5} max={8} step={0.1} onChange={(v) => edit(s.id, { cycleMin: v })} label={`${s.name} cycle time`} />
                      </td>
                      <td className="py-3 pr-3">{i === 0 ? <span className="font-mono text-[11px] text-fg-faint">raw stock</span> : <Num value={s.bufferBefore} min={1} max={30} step={1} onChange={(v) => edit(s.id, { bufferBefore: v })} label={`${s.name} buffer`} />}</td>
                      <td className="py-3 pr-3">
                        <Num value={s.mtbfH} min={5} max={500} step={5} onChange={(v) => edit(s.id, { mtbfH: v })} label={`${s.name} MTBF`} />
                      </td>
                      <td className="py-3 pr-3">
                        <Num value={s.mttrMin} min={5} max={240} step={5} onChange={(v) => edit(s.id, { mttrMin: v })} label={`${s.name} repair time`} />
                      </td>
                      <td className="py-3">
                        <div className="flex h-3 overflow-hidden bg-graphite-3" title={`busy ${(st.busy * 100).toFixed(0)}%, starved ${(st.starved * 100).toFixed(0)}%, blocked ${(st.blocked * 100).toFixed(0)}%, down ${(st.down * 100).toFixed(0)}%`}>
                          {(["busy", "starved", "blocked", "down"] as const).map((k) => (
                            <div key={k} style={{ width: `${st[k] * 100}%`, background: STATE_COLOR[k] }} />
                          ))}
                        </div>
                        <div className="mt-1 font-mono text-[10px] tabular-nums text-fg-faint">
                          busy {(st.busy * 100).toFixed(0)} · starved {(st.starved * 100).toFixed(0)} · blocked {(st.blocked * 100).toFixed(0)} · down {(st.down * 100).toFixed(0)}%
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex flex-wrap gap-4 font-mono text-[10.5px] text-fg-faint">
            {(Object.keys(STATE_COLOR) as (keyof typeof STATE_COLOR)[]).map((k) => (
              <span key={k} className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2 w-3" style={{ background: STATE_COLOR[k] }} />
                {k}
              </span>
            ))}
            <button type="button" onClick={() => setStations(DEFAULT_LINE)} className="underline-offset-4 hover:text-fg hover:underline">
              Restore the default line
            </button>
          </div>
        </section>
      </main>

      <aside className="flex flex-col gap-6">
        <Plate className="px-5 py-4" inset={6}>
          <div className="engraved font-mono text-[10.5px] uppercase">Throughput{outage ? ", with the breakdown" : ""}</div>
          <div className="engraved mt-1 font-display text-[40px] font-bold tabular-nums leading-none">{shown.throughputPerH.toFixed(1)}</div>
          <div className="engraved text-[12.5px]">
            parts an hour · {shown.out.toLocaleString("en-IN")} in {hours} h · WIP {shown.wipAvg.toFixed(1)}
          </div>
        </Plate>

        <section className="instrument rounded-[2px] p-4" aria-labelledby="bn-h">
          <PanelHead aside={<ProvenanceMark kind="calculated" />}>
            <span id="bn-h">Bottleneck, by experiment</span>
          </PanelHead>
          <p className="mt-1 text-[12.5px] leading-snug text-fg-dim">Each station was made 10% faster in its own run. Only the constraint raises output.</p>
          <ul className="mt-3 flex flex-col gap-2">
            {gains.map((g) => {
              const s = stations.find((x) => x.id === g.id)!;
              const w = Math.max(0, g.extraPerH) / Math.max(0.01, bn.extraPerH);
              return (
                <li key={g.id}>
                  <div className="flex justify-between text-[12.5px]">
                    <span className={g.id === bn.id ? "text-fg" : "text-fg-dim"}>{s.name}</span>
                    <span className="font-mono tabular-nums">{g.extraPerH >= 0 ? "+" : ""}{g.extraPerH.toFixed(2)}/h</span>
                  </div>
                  <div className="mt-1 h-1.5 bg-graphite-3">
                    <div className={g.id === bn.id ? "h-full bg-inspect" : "h-full bg-steel"} style={{ width: `${w * 100}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-[12.5px] leading-snug text-fg">
            {bn.extraPerH > 0.3
              ? `${bnStation.name}${bnStation.machineId ? ` on ${bnStation.machineId.toUpperCase()}` : ""} sets the pace. Changes of under 0.3 an hour elsewhere are run-to-run noise.`
              : "No single station dominates in this configuration."}
          </p>
        </section>

        <section className="instrument rounded-[2px] p-4" aria-labelledby="loss-h">
          <PanelHead aside={<ProvenanceMark kind="simulated" />}>
            <span id="loss-h">What the breakdown costs the line</span>
          </PanelHead>
          <div className="mt-3 font-display text-[30px] font-bold tabular-nums leading-none text-fg">{lost.toLocaleString("en-IN")} parts</div>
          <p className="mt-1 text-[12.5px] text-fg-dim">
            lost over {hours} h when the mill stops for {outageSpec.forH} h. That is {inr(lost * perPart)} at a contribution of
          </p>
          <label className="mt-2 flex items-center gap-2 text-[12.5px] text-fg-dim">
            <input type="range" min={20} max={500} step={10} value={perPart} onChange={(e) => setPerPart(Number(e.target.value))} className="machined" style={{ ["--p" as string]: `${((perPart - 20) / 480) * 100}%` }} aria-label="Contribution per part" />
            <span className="w-20 shrink-0 text-right font-mono tabular-nums text-fg">{inr(perPart)}/part</span>
          </label>
          <p className="mt-2 text-[11.5px] leading-snug text-fg-faint">The breakdown duration comes from the repair decision model. Buffers absorb the first hour or so; after that the downstream stations starve.</p>
        </section>
      </aside>
    </div>
  );
}

function Playback({ snaps, stations, hours, outage }: { snaps: Snapshot[]; stations: StationIn[]; hours: number; outage: { atH: number; forH: number } | null }) {
  const [k, setK] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(hours > 8 ? 1200 : 300);
  const pos = useRef(0);
  const dt = snaps.length > 1 ? snaps[1].t - snaps[0].t : 30;

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const step = (Math.max(0, now - last) / 1000) * (speed / dt);
      pos.current = (((pos.current + step) % snaps.length) + snaps.length) % snaps.length;
      last = now;
      setK(Math.floor(pos.current));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, dt, snaps.length]);

  const s = snaps[Math.max(0, Math.min(k, snaps.length - 1))] ?? snaps[0];
  const n = stations.length;
  const W = 1000;
  const H = 220;
  const sw = 120;
  const gap = (W - 60 - n * sw) / (n - 1 + 1);
  const X = (i: number) => 20 + i * (sw + gap);
  const tH = s.t / 3600;
  const day = Math.floor(tH / 24);

  return (
    <section className="instrument rounded-[2px]" aria-label="Line playback">
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label={`Line state at hour ${tH.toFixed(1)}: ${s.out} parts out`}>
        {/* conveyor */}
        <line x1={20} x2={W - 20} y1={150} y2={150} stroke="rgba(229,225,212,0.14)" strokeWidth={2} />
        {stations.map((st, i) => {
          const state = s.state[i];
          const x = X(i);
          return (
            <g key={st.id}>
              {/* buffer feeding this station */}
              {i > 0 && (
                <g>
                  {Array.from({ length: st.bufferBefore }, (_, b) => {
                    const col = b % 6;
                    const row = Math.floor(b / 6);
                    return <rect key={b} x={x - gap + 8 + col * 9} y={140 - row * 9} width={7} height={7} fill={b < s.buffers[i] ? "var(--paper)" : "none"} stroke="rgba(229,225,212,0.18)" />;
                  })}
                  <text x={x - gap + 8} y={168} fill="#7c7c75" fontSize="10" fontFamily="var(--font-geist-mono)">
                    {s.buffers[i]}/{st.bufferBefore}
                  </text>
                </g>
              )}
              <rect x={x} y={40} width={sw} height={90} fill="#262b2c" stroke={STATE_COLOR[state]} strokeWidth={state === "busy" ? 1 : 2} />
              <rect x={x} y={40} width={sw} height={6} fill={STATE_COLOR[state]} />
              <text x={x + 10} y={70} fill="#e5e1d4" fontSize="15" fontWeight="600" fontFamily="var(--font-barlow-condensed)">
                {st.name.toUpperCase()}
              </text>
              <text x={x + 10} y={88} fill="#7c7c75" fontSize="10" fontFamily="var(--font-geist-mono)">
                {st.machineId ?? "manual"}
              </text>
              <text x={x + 10} y={118} fill={STATE_COLOR[state]} fontSize="11" fontFamily="var(--font-geist-mono)">
                {state.toUpperCase()}
              </text>
            </g>
          );
        })}
        <text x={W - 20} y={28} textAnchor="end" fill="#e5e1d4" fontSize="22" fontWeight="700" fontFamily="var(--font-barlow-condensed)">
          {s.out.toLocaleString("en-IN")} OUT
        </text>
        <text x={20} y={28} fill="#a8a69d" fontSize="12" fontFamily="var(--font-geist-mono)">
          {hours > 8 ? `day ${day + 1}, ` : ""}
          {String(Math.floor(tH % 24)).padStart(2, "0")}:{String(Math.floor((tH * 60) % 60)).padStart(2, "0")} into the run
        </text>
        {/* timeline with the outage marked */}
        <rect x={20} y={196} width={W - 40} height={4} fill="#2a2f30" />
        {outage && <rect x={20 + (outage.atH / hours) * (W - 40)} y={196} width={(outage.forH / hours) * (W - 40)} height={4} fill="var(--stop)" />}
        <rect x={20 + (s.t / (hours * 3600)) * (W - 40) - 1} y={190} width={2} height={16} fill="var(--paper)" />
      </svg>
      <div className="flex flex-wrap items-center gap-4 border-t border-[var(--rule)] px-3 py-2.5">
        <button type="button" onClick={() => setPlaying((p) => !p)} className="inline-flex h-8 items-center gap-1.5 rounded-[1px] border border-[var(--rule)] px-3 font-mono text-[11px] uppercase text-fg hover:bg-graphite-3">
          {playing ? <Pause size={13} /> : <Play size={13} />} {playing ? "Pause" : "Play"}
        </button>
        <input
          type="range"
          min={0}
          max={snaps.length - 1}
          value={k}
          onChange={(e) => {
            pos.current = Number(e.target.value);
            setK(Number(e.target.value));
          }}
          className="machined min-w-[200px] flex-1"
          style={{ ["--p" as string]: `${(k / (snaps.length - 1)) * 100}%` }}
          aria-label="Scrub through the run"
        />
        <Seg label="Speed" value={String(speed)} onChange={(v) => setSpeed(Number(v) as (typeof SPEEDS)[number])} options={SPEEDS.map((x) => [String(x), `${x}x`] as [string, string])} />
      </div>
    </section>
  );
}

function Seg({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <div role="group" aria-label={label} className="inline-flex items-center gap-2">
      <span className="font-mono text-[10.5px] uppercase text-fg-faint">{label}</span>
      <div className="flex rounded-[1px] border border-[var(--rule)]">
        {options.map(([v, l]) => (
          <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)} className={clsx("h-8 px-3 font-mono text-[11px]", v === value ? "bg-paper text-ink" : "text-fg-dim hover:text-fg")}>
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}

function Num({ value, min, max, step, onChange, label }: { value: number; min: number; max: number; step: number; onChange: (v: number) => void; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} className="machined w-24" style={{ ["--p" as string]: `${((value - min) / (max - min)) * 100}%` }} />
      <span className="w-10 font-mono text-[12px] tabular-nums text-fg">{step < 1 ? value.toFixed(1) : value}</span>
    </div>
  );
}
