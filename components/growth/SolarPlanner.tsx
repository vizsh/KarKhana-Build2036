"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { MagnifyingGlass, Pause, Play, PencilSimpleLine, Prohibit, Trash, CheckSquare } from "@phosphor-icons/react";
import { centroid, mainAxis, projector, ringArea, shadowOf, tilePanels, pointInRing, type LngLat, type XY } from "@/lib/geo";
import { finance, istToUtc, rowPitch, sunPosition } from "@/lib/solar";
import { inr } from "@/lib/engine/decision";
import { Keys, Slide, PanelHead, GhostButton } from "@/components/ui/controls";
import { ProvenanceMark } from "@/components/world/Marks";
import type { FC, SolarMapHandle } from "./SolarMap";

const SolarMap = dynamic(() => import("./SolarMap").then((m) => m.SolarMap), { ssr: false, loading: () => <div className="grid h-full place-items-center font-mono text-[12px] uppercase tracking-[0.12em] text-fg-faint">Loading map</div> });

/* Demonstration module: a common 550 Wp class mono-PERC panel size. Edit to match the actual module. */
const MODULE = { wattPeak: 550, length: 2.279, width: 1.134 };
const DEFAULT_HEIGHT = 8; // m, used when OSM has no height or levels

type Bld = GeoJSON.Feature<GeoJSON.Polygon, { osm_id: number; h: number; hKnown: boolean }>;
type PV = { source: string; label: string; kwp: number; E_y: number; monthly: { month: number; E_d: number; E_m: number }[] };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function SolarPlanner() {
  const mapRef = useRef<SolarMapHandle>(null);
  const [raw, setRaw] = useState<FC | null>(null);
  const [center, setCenter] = useState<LngLat | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [selId, setSelId] = useState<number | null>(null);
  const [customRoof, setCustomRoof] = useState<LngLat[] | null>(null);
  const [exclusions, setExclusions] = useState<LngLat[][]>([]);
  const [draw, setDraw] = useState<{ kind: "roof" | "exclude"; pts: LngLat[] } | null>(null);
  const [setback, setSetback] = useState(1.5);
  const [orient, setOrient] = useState<"south" | "roof">("south");
  const [tilt, setTilt] = useState(15);
  const [density, setDensity] = useState(1);
  const [doy, setDoy] = useState(172);
  const [minutes, setMinutes] = useState(9 * 60 + 30);
  const [playing, setPlaying] = useState(false);
  const [pv, setPv] = useState<PV | null>(null);
  const [pvLoading, setPvLoading] = useState(false);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<{ name: string; lat: number; lon: number }[]>([]);
  const [searchErr, setSearchErr] = useState<string | null>(null);
  const [fin, setFin] = useState({ costPerKWp: 42000, tariff: 8, exportRate: 3, selfUse: 0.85, degradation: 0.005, omPct: 0.01, escalation: 0.02, loanShare: 0, interest: 0.1, tenure: 5, discount: 0.1 });
  const [saved, setSaved] = useState<{ name: string; kWp: number; capex: number; payback: number | null; npv: number }[]>([]);

  /* buildings: cached OSM extract first (fast, offline-safe) */
  useEffect(() => {
    fetch("/data/osm-buildings-demo.json")
      .then((r) => r.json())
      .then((d: FC & { center: LngLat }) => {
        setRaw(d);
        setCenter(d.center);
      })
      .catch(() => setErr("Building data could not be loaded."));
  }, []);

  const buildings = useMemo<FC>(() => {
    if (!raw) return { type: "FeatureCollection", features: [] };
    return {
      type: "FeatureCollection",
      features: raw.features.map((f) => {
        const pr = (f.properties ?? {}) as { osm_id: number; height: number | null; levels: number | null };
        const h = pr.height ?? (pr.levels ? pr.levels * 3.5 : null);
        return { ...f, id: pr.osm_id, properties: { osm_id: pr.osm_id, h: h ?? DEFAULT_HEIGHT, hKnown: h != null } } as Bld;
      }),
    };
  }, [raw]);

  const proj = useMemo(() => (center ? projector(center) : null), [center]);

  /* demo start: the largest roof near the area centre, as a stand-in for "my factory" */
  const [autoPicked, setAutoPicked] = useState(false);
  if (!autoPicked && proj && buildings.features.length) {
    let best: { id: number; a: number } | null = null;
    for (const f of buildings.features as Bld[]) {
      const ring = (f.geometry.coordinates[0] as LngLat[]).map(proj.toXY);
      const c = centroid(ring);
      if (Math.hypot(c[0], c[1]) > 260) continue;
      const a = ringArea(ring);
      if (a < 6000 && (!best || a > best.a)) best = { id: f.properties.osm_id, a };
    }
    setAutoPicked(true);
    if (best) setSelId(best.id);
  }
  const selected = useMemo(() => (selId == null ? null : (buildings.features.find((f) => f.id === selId) as Bld | undefined) ?? null), [buildings, selId]);

  const roofLL: LngLat[] | null = customRoof ?? (selected ? (selected.geometry.coordinates[0] as LngLat[]) : null);
  const roofH = customRoof ? DEFAULT_HEIGHT : (selected?.properties.h ?? DEFAULT_HEIGHT);
  const roofXY: XY[] | null = roofLL && proj ? roofLL.map(proj.toXY) : null;
  const roofCentreLL: LngLat | null = roofXY && proj ? proj.toLL(centroid(roofXY)) : null;

  /* sun */
  const sun = useMemo(() => (center ? sunPosition(istToUtc(2026, doy, minutes), center[1], center[0]) : { azimuth: 180, altitude: 45, declination: 0 }), [center, doy, minutes]);
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setMinutes((m) => (m >= 19 * 60 ? 5 * 60 + 30 : m + 6)), 60);
    return () => clearInterval(t);
  }, [playing]);

  /* layout */
  const layout = useMemo(() => {
    if (!roofXY || !proj || !center) return null;
    const angle = orient === "south" ? 0 : mainAxis(roofXY);
    const slope = MODULE.length; // portrait: long side up the slope
    const pitch = rowPitch(slope, tilt, center[1]) * density;
    const excl = exclusions.map((e) => e.map(proj.toXY));
    const panels = tilePanels(roofXY, { angle, panelW: MODULE.width, panelD: slope * Math.cos((tilt * Math.PI) / 180), rowPitch: pitch, setback, exclusions: excl });
    const area = ringArea(roofXY);
    const exclArea = excl.reduce((s, e) => s + ringArea(e), 0);
    const kWp = (panels.length * MODULE.wattPeak) / 1000;
    // panel facing: south (aspect 0 in PVGIS convention) or perpendicular to the roof axis, towards the sun side
    let aspectDeg = 0;
    if (orient === "roof") {
      const normalAz = ((90 - (angle * 180) / Math.PI + 360) % 360) + 90; // perpendicular to rows
      const toSouth = ((normalAz % 360) + 360) % 360;
      const facing = Math.abs(toSouth - 180) <= 90 ? toSouth : (toSouth + 180) % 360;
      aspectDeg = Math.round(facing - 180); // PVGIS: 0 = south, -90 = east, 90 = west
    }
    return { panels, area, usable: Math.max(0, area - exclArea), kWp, pitch, angle, aspectDeg };
  }, [roofXY, proj, center, orient, tilt, density, setback, exclusions]);

  /* shadows from neighbours, and which panels they fall on */
  const { shadowFC, shaded } = useMemo(() => {
    const out: GeoJSON.Feature[] = [];
    const shadedSet = new Set<number>();
    if (!proj || !center) return { shadowFC: { type: "FeatureCollection", features: out } as FC, shaded: shadedSet };
    const cxy = roofXY ? centroid(roofXY) : [0, 0];
    for (const f of buildings.features as Bld[]) {
      const ring = (f.geometry.coordinates[0] as LngLat[]).map(proj.toXY);
      const c = ring[0];
      if (Math.hypot(c[0] - cxy[0], c[1] - cxy[1]) > 450) continue;
      const sh = shadowOf(ring, f.properties.h, sun.azimuth, sun.altitude);
      if (!sh) continue;
      out.push({ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[...sh, sh[0]].map(proj.toLL)] } });
      // a neighbour taller than the roof can shade it: shadow of the height difference
      if (layout && f.id !== selId && f.properties.h > roofH + 0.5) {
        const roofShadow = shadowOf(ring, f.properties.h - roofH, sun.azimuth, sun.altitude);
        if (roofShadow) layout.panels.forEach((p, i) => pointInRing(p.centre, roofShadow) && shadedSet.add(i));
      }
    }
    return { shadowFC: { type: "FeatureCollection", features: out } as FC, shaded: shadedSet };
  }, [buildings, proj, center, sun, layout, selId, roofH, roofXY]);

  const panelFC: FC = useMemo(() => {
    if (!layout || !proj) return { type: "FeatureCollection", features: [] };
    return {
      type: "FeatureCollection",
      features: layout.panels.map((p, i) => ({ type: "Feature", properties: { h: roofH, shaded: shaded.has(i) }, geometry: { type: "Polygon", coordinates: [[...p.corners, p.corners[0]].map(proj.toLL)] } })),
    };
  }, [layout, proj, roofH, shaded]);

  const selFC: FC = useMemo(
    () => (roofLL ? { type: "FeatureCollection", features: [{ type: "Feature", properties: { h: roofH }, geometry: { type: "Polygon", coordinates: [roofLL[0][0] === roofLL[roofLL.length - 1][0] ? roofLL : [...roofLL, roofLL[0]]] } }] } : { type: "FeatureCollection", features: [] }),
    [roofLL, roofH],
  );

  const drawFC: FC = useMemo(() => {
    const feats: GeoJSON.Feature[] = exclusions.map((e) => ({ type: "Feature", properties: { kind: "exclude" }, geometry: { type: "Polygon", coordinates: [[...e, e[0]]] } }));
    if (draw) {
      feats.push(...draw.pts.map((p) => ({ type: "Feature" as const, properties: { kind: draw.kind }, geometry: { type: "Point" as const, coordinates: p } })));
      if (draw.pts.length > 1) feats.push({ type: "Feature", properties: { kind: draw.kind }, geometry: { type: "LineString", coordinates: draw.pts } });
    }
    return { type: "FeatureCollection", features: feats };
  }, [exclusions, draw]);

  /* PVGIS for the selected roof and orientation (debounced) */
  useEffect(() => {
    if (!roofCentreLL || !layout || layout.kWp <= 0) return;
    const ctl = new AbortController();
    const t = setTimeout(() => {
      setPvLoading(true);
      const qs = new URLSearchParams({ lat: roofCentreLL[1].toFixed(5), lon: roofCentreLL[0].toFixed(5), kwp: layout.kWp.toFixed(2), angle: String(tilt), aspect: String(layout.aspectDeg), loss: "14" });
      fetch(`/api/pvgis?${qs}`, { signal: ctl.signal })
        .then((r) => r.json())
        .then((d: PV) => setPv(d))
        .catch(() => undefined)
        .finally(() => setPvLoading(false));
    }, 450);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roofCentreLL?.[0], roofCentreLL?.[1], layout?.kWp, layout?.aspectDeg, tilt]);

  const shadedShare = layout && layout.panels.length ? shaded.size / layout.panels.length : 0;
  const annual = pv ? pv.E_y : 0;
  const kWpNow = layout?.kWp ?? 0;
  const money = useMemo(() => finance({ kWp: kWpNow, annualKWh: annual, years: 25, ...fin }), [kWpNow, annual, fin]);

  /* daily curve: shape from sun incidence on the panel plane, scaled to PVGIS monthly mean daily energy */
  const daily = useMemo(() => {
    if (!center || !pv || !layout) return null;
    const month = new Date(Date.UTC(2026, 0, doy)).getUTCMonth();
    const Ed = pv.monthly[month]?.E_d ?? 0;
    const panelAz = 180 + layout.aspectDeg;
    const pts: { m: number; w: number }[] = [];
    for (let m = 5 * 60; m <= 19 * 60 + 30; m += 15) {
      const s = sunPosition(istToUtc(2026, doy, m), center[1], center[0]);
      const alt = (s.altitude * Math.PI) / 180;
      const inc = Math.sin(alt) * Math.cos((tilt * Math.PI) / 180) + Math.cos(alt) * Math.sin((tilt * Math.PI) / 180) * Math.cos(((s.azimuth - panelAz) * Math.PI) / 180);
      pts.push({ m, w: s.altitude > 0 ? Math.max(0, inc) * Math.pow(Math.max(0.05, Math.sin(alt)), 0.3) : 0 });
    }
    const sum = pts.reduce((s, p) => s + p.w * 0.25, 0) || 1;
    return { month, Ed, pts: pts.map((p) => ({ m: p.m, kw: (p.w / sum) * Ed })) };
  }, [center, pv, layout, doy, tilt]);

  const onMapClick = (ll: LngLat) => setDraw((d) => (d ? { ...d, pts: [...d.pts, ll] } : d));
  const finishDraw = () => {
    if (!draw || draw.pts.length < 3) return setDraw(null);
    if (draw.kind === "roof") {
      setCustomRoof(draw.pts);
      setSelId(null);
    } else setExclusions((e) => [...e, draw.pts]);
    setDraw(null);
  };

  const search = async () => {
    setSearchErr(null);
    try {
      const r = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
      const d = await r.json();
      setResults(d.results ?? []);
      if (!d.results?.length) setSearchErr(d.error ? `Search failed: ${d.error}` : "No places found in India for that search.");
    } catch {
      setSearchErr("Search is unavailable right now.");
    }
  };

  const loadArea = async (lat: number, lon: number) => {
    mapRef.current?.flyTo(lon, lat, 16.6);
    try {
      const r = await fetch(`/api/buildings?lat=${lat}&lon=${lon}&r=450`);
      const d = await r.json();
      if (d.features) {
        setRaw(d);
        setCenter([lon, lat]);
        setSelId(null);
        setCustomRoof(null);
        setExclusions([]);
      } else setErr(`Buildings could not be loaded here (${d.error ?? "unknown error"}). Draw the roof instead.`);
    } catch {
      setErr("Buildings could not be loaded here. Draw the roof instead.");
    }
  };

  const hh = String(Math.floor(minutes / 60)).padStart(2, "0");
  const mm = String(minutes % 60).padStart(2, "0");
  const date = new Date(Date.UTC(2026, 0, doy));

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 lg:h-[calc(100dvh_-_3.5rem_-_3rem)] lg:flex-none lg:grid-cols-[minmax(0,1fr)_420px] lg:grid-rows-[minmax(0,1fr)]">
      <section className="relative h-[60vh] min-h-[420px] lg:h-auto">
        {center && (
          <SolarMap
            ref={mapRef}
            center={center}
            buildings={buildings}
            shadows={shadowFC}
            panels={panelFC}
            selection={selFC}
            drawing={drawFC}
            sun={sun}
            drawMode={!!draw}
            onBuildingClick={(id) => {
              setSelId(Number(id));
              setCustomRoof(null);
              setExclusions([]);
            }}
            onMapClick={onMapClick}
            onError={(m) => setErr(`Map: ${m}`)}
          />
        )}
        <div className="pointer-events-none absolute left-4 top-4 max-w-[30rem] rounded-[2px] bg-graphite/92 px-4 py-3 shadow-[0_8px_24px_-12px_rgb(0_0_0/0.6)]">
          <h1 className="font-headline text-[28px] font-semibold leading-[1.02] tracking-[-0.03em] text-fg md:text-[32px]">
            {roofLL ? `${layout?.panels.length ?? 0} panels, ${layout?.kWp.toFixed(1) ?? 0} kWp` : "Select a factory roof"}
          </h1>
          <p className="mt-1.5 text-[13px] text-fg-dim">
            {roofLL ? `${hh}:${mm} IST, ${date.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })}. Sun ${sun.altitude.toFixed(0)}° high, bearing ${sun.azimuth.toFixed(0)}°.` : "Click any building, or draw a roof outline."}
          </p>
        </div>
        {draw && (
          <div className="absolute left-1/2 top-4 flex -translate-x-1/2 items-center gap-2 rounded-[2px] bg-graphite/95 px-3 py-2">
            <span className="text-[13px] text-fg">
              {draw.kind === "roof" ? "Click the roof corners" : "Click around the obstruction"} ({draw.pts.length} points)
            </span>
            <GhostButton onClick={finishDraw}>
              <CheckSquare size={14} /> Finish
            </GhostButton>
            <GhostButton onClick={() => setDraw(null)}>Cancel</GhostButton>
          </div>
        )}
        {err && <p className="absolute bottom-10 left-4 max-w-md rounded-[2px] bg-graphite/95 px-3 py-2 text-[12.5px] text-inspect">{err}</p>}
      </section>

      <section className="flex min-h-0 flex-col gap-6 overflow-y-auto border-l border-[var(--rule)] bg-graphite px-5 py-5" aria-label="Solar planning">
        {/* location */}
        <div className="flex flex-col gap-2">
          <PanelHead>Location</PanelHead>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void search();
            }}
          >
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Factory address or industrial area" aria-label="Search location" className="h-9 min-w-0 flex-1 rounded-[2px] border border-[var(--rule)] bg-graphite-2 px-3 text-[13.5px] text-fg placeholder:text-fg-faint" />
            <GhostButton>
              <MagnifyingGlass size={14} /> Search
            </GhostButton>
          </form>
          {searchErr && <p className="text-[12.5px] text-inspect">{searchErr}</p>}
          {results.length > 0 && (
            <ul className="flex flex-col divide-y divide-[var(--rule)] border-y border-[var(--rule)]">
              {results.map((r) => (
                <li key={r.name}>
                  <button type="button" className="w-full py-2 text-left text-[12.5px] text-fg-dim hover:text-fg" onClick={() => { setResults([]); void loadArea(r.lat, r.lon); }}>
                    {r.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {center && <p className="font-mono text-[10.5px] text-fg-faint">Area centre {center[1].toFixed(4)}, {center[0].toFixed(4)}. Buildings: OpenStreetMap ({buildings.features.length}).</p>}
        </div>

        {/* roof */}
        <div className="flex flex-col gap-3 border-t border-[var(--rule)] pt-5">
          <PanelHead aside={<ProvenanceMark kind="calculated" />}>Roof</PanelHead>
          <div className="flex flex-wrap gap-2">
            <GhostButton onClick={() => setDraw({ kind: "roof", pts: [] })}>
              <PencilSimpleLine size={14} /> Draw roof
            </GhostButton>
            <GhostButton onClick={() => setDraw({ kind: "exclude", pts: [] })} disabled={!roofLL}>
              <Prohibit size={14} /> Exclude area
            </GhostButton>
            {(exclusions.length > 0 || customRoof) && (
              <GhostButton onClick={() => { setExclusions([]); setCustomRoof(null); }}>
                <Trash size={14} /> Clear
              </GhostButton>
            )}
          </div>
          {layout ? (
            <dl className="grid grid-cols-3 gap-x-4 gap-y-2.5">
              <Stat k="Roof area" v={`${layout.area.toFixed(0)} m²`} />
              <Stat k="Usable" v={`${layout.usable.toFixed(0)} m²`} />
              <Stat k="Height" v={`${roofH.toFixed(1)} m`} hint={selected?.properties.hKnown ? "from OSM" : "assumed"} />
              <Stat k="Panels" v={String(layout.panels.length)} />
              <Stat k="Capacity" v={`${layout.kWp.toFixed(1)} kWp`} />
              <Stat k="Row pitch" v={`${layout.pitch.toFixed(2)} m`} />
            </dl>
          ) : (
            <p className="text-[13px] text-fg-dim">No roof selected yet.</p>
          )}
          <Keys label="Panel orientation" size="sm" value={orient} onChange={setOrient} options={[{ value: "south", label: "Face south" }, { value: "roof", label: "Follow roof axis" }]} />
          <Slide label="Tilt" value={tilt} min={0} max={35} step={1} unit="°" onChange={setTilt} />
          <Slide label="Edge setback" value={setback} min={0.5} max={4} step={0.1} unit="m" onChange={setSetback} hint="Clearance for access and wind uplift at roof edges" />
          <Slide label="Row spacing" value={density} min={0.8} max={1.6} step={0.05} format={(v) => `${Math.round(v * 100)}% of no-shade pitch`} onChange={setDensity} />
          <p className="text-[11.5px] leading-snug text-fg-faint">
            Layout from the OpenStreetMap footprint and a {MODULE.wattPeak} Wp, {MODULE.length} x {MODULE.width} m demonstration module. Structural suitability and real obstructions are not known from map data; verify on site.
          </p>
        </div>

        {/* sun */}
        <div className="flex flex-col gap-3 border-t border-[var(--rule)] pt-5">
          <PanelHead aside={<ProvenanceMark kind="calculated" />}>Sun and shade</PanelHead>
          <div className="flex items-center gap-2">
            <GhostButton onClick={() => setPlaying((p) => !p)}>
              {playing ? <Pause size={14} weight="fill" /> : <Play size={14} weight="fill" />} {playing ? "Pause" : "Play day"}
            </GhostButton>
            <Keys label="Season" size="sm" value={String(doy)} onChange={(v) => setDoy(Number(v))} options={[{ value: "355", label: "21 Dec" }, { value: "80", label: "21 Mar" }, { value: "172", label: "21 Jun" }]} />
          </div>
          <Slide label="Date" value={doy} min={1} max={365} step={1} onChange={setDoy} format={(v) => new Date(Date.UTC(2026, 0, v)).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })} />
          <Slide label="Time (IST)" value={minutes} min={330} max={1170} step={5} onChange={setMinutes} format={(v) => `${String(Math.floor(v / 60)).padStart(2, "0")}:${String(v % 60).padStart(2, "0")}`} />
          {layout && (
            <p className="text-[13px] text-fg-dim">
              {sun.altitude <= 0 ? "Sun below the horizon." : shaded.size ? `${shaded.size} panels (${Math.round(shadedShare * 100)}%) in a neighbour's shadow at this moment.` : "No panel is shaded by neighbouring buildings at this moment."}
            </p>
          )}
          {daily && <DailyCurve pts={daily.pts} now={minutes} month={MONTHS[daily.month]} ed={daily.Ed} />}
        </div>

        {/* yield */}
        <div className="flex flex-col gap-3 border-t border-[var(--rule)] pt-5">
          <PanelHead aside={pv && <ProvenanceMark kind={pv.source === "pvgis" ? "calculated" : "simulated"} />}>Generation</PanelHead>
          {!layout || layout.kWp <= 0 ? (
            <p className="text-[13px] text-fg-dim">Select a roof to estimate generation.</p>
          ) : !pv ? (
            <p className="text-[13px] text-fg-dim">{pvLoading ? "Asking PVGIS" : "Waiting for a roof"}</p>
          ) : (
            <>
              <p className="font-display text-[26px] font-semibold leading-none text-fg">
                {Math.round(pv.E_y).toLocaleString("en-IN")} kWh <span className="text-[15px] font-medium text-fg-dim">per year</span>
              </p>
              <p className="font-mono text-[10.5px] leading-snug text-fg-faint">
                {pv.label}. {pv.kwp.toFixed(1)} kWp, tilt {tilt}°, aspect {layout.aspectDeg}°, 14% system loss. {shadedShare > 0 && "Neighbour shading not included in this figure."}
              </p>
              <MonthBars monthly={pv.monthly} />
            </>
          )}
        </div>

        {/* finance */}
        <div className="flex flex-col gap-3 border-t border-[var(--rule)] pt-5">
          <PanelHead aside={<ProvenanceMark kind="simulated" />}>Return on investment</PanelHead>
          <p className="text-[11.5px] leading-snug text-fg-faint">Cost, tariff and export rate are demonstration values. Enter your installer quote and the tariff on your electricity bill.</p>
          <div className="grid grid-cols-1 gap-x-5 gap-y-3 sm:grid-cols-2">
            <Slide label="Installed cost" value={fin.costPerKWp} min={25000} max={80000} step={500} unit="₹/kWp" onChange={(v) => setFin({ ...fin, costPerKWp: v })} format={(v) => v.toLocaleString("en-IN")} />
            <Slide label="Tariff you avoid" value={fin.tariff} min={4} max={14} step={0.1} unit="₹/kWh" onChange={(v) => setFin({ ...fin, tariff: v })} format={(v) => v.toFixed(1)} />
            <Slide label="Self-consumed" value={fin.selfUse} min={0.3} max={1} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => setFin({ ...fin, selfUse: v })} />
            <Slide label="Export credit" value={fin.exportRate} min={0} max={8} step={0.1} unit="₹/kWh" onChange={(v) => setFin({ ...fin, exportRate: v })} format={(v) => v.toFixed(1)} />
            <Slide label="Loan share" value={fin.loanShare} min={0} max={0.9} step={0.05} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => setFin({ ...fin, loanShare: v })} />
            <Slide label="Interest" value={fin.interest} min={0.06} max={0.16} step={0.005} format={(v) => `${(v * 100).toFixed(1)}%`} onChange={(v) => setFin({ ...fin, interest: v })} />
            <Slide label="Tariff escalation" value={fin.escalation} min={0} max={0.06} step={0.005} format={(v) => `${(v * 100).toFixed(1)}% / yr`} onChange={(v) => setFin({ ...fin, escalation: v })} />
            <Slide label="Degradation" value={fin.degradation} min={0} max={0.01} step={0.001} format={(v) => `${(v * 100).toFixed(1)}% / yr`} onChange={(v) => setFin({ ...fin, degradation: v })} />
          </div>
          {layout && pv && (
            <>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5">
                <Stat k="Investment" v={inr(money.capex)} />
                <Stat k="Year-1 savings" v={inr(money.year1Savings)} />
                <Stat k="Simple payback" v={money.payback ? `${money.payback.toFixed(1)} years` : "beyond 25 years"} />
                <Stat k="NPV at 10%, 25 yr" v={inr(money.npv)} />
              </dl>
              <CashFlow rows={money.rows} equity={money.equity} />
              <div className="flex flex-wrap items-center gap-2">
                <GhostButton onClick={() => setSaved((s) => [{ name: `${layout.kWp.toFixed(0)} kWp, ${tilt}°, ${orient === "south" ? "south" : "roof axis"}`, kWp: layout.kWp, capex: money.capex, payback: money.payback, npv: money.npv }, ...s].slice(0, 4))}>
                  Save scenario
                </GhostButton>
              </div>
              {saved.length > 0 && (
                <table className="w-full text-left text-[12.5px]">
                  <thead className="text-fg-faint">
                    <tr>
                      <th className="py-1 font-normal">Scenario</th>
                      <th className="py-1 text-right font-normal">Capex</th>
                      <th className="py-1 text-right font-normal">Payback</th>
                      <th className="py-1 text-right font-normal">NPV</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono text-fg">
                    {saved.map((s) => (
                      <tr key={s.name + s.capex} className="border-t border-[var(--rule)]">
                        <td className="py-1 font-sans">{s.name}</td>
                        <td className="py-1 text-right">{inr(s.capex)}</td>
                        <td className="py-1 text-right">{s.payback ? `${s.payback.toFixed(1)} y` : "n/a"}</td>
                        <td className="py-1 text-right">{inr(s.npv)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}

function Stat({ k, v, hint }: { k: string; v: string; hint?: string }) {
  return (
    <div className="flex flex-col">
      <dt className="text-[11.5px] text-fg-faint">{k}</dt>
      <dd className="font-mono text-[13px] tabular-nums text-fg">{v}</dd>
      {hint && <span className="text-[10.5px] text-fg-faint">{hint}</span>}
    </div>
  );
}

function MonthBars({ monthly }: { monthly: { month: number; E_m: number }[] }) {
  const max = Math.max(...monthly.map((m) => m.E_m)) || 1;
  return (
    <svg viewBox="0 0 360 90" className="w-full" role="img" aria-label="Monthly generation">
      {monthly.map((m, i) => {
        const h = (m.E_m / max) * 62;
        return (
          <g key={m.month}>
            <rect x={i * 30 + 4} y={70 - h} width={22} height={h} fill="#b99b70" />
            <text x={i * 30 + 15} y={84} textAnchor="middle" fill="#7c7c75" fontSize="9" fontFamily="var(--font-geist-mono)">
              {MONTHS[i][0]}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function DailyCurve({ pts, now, month, ed }: { pts: { m: number; kw: number }[]; now: number; month: string; ed: number }) {
  const W = 360;
  const H = 96;
  const max = Math.max(...pts.map((p) => p.kw)) || 1;
  const X = (m: number) => ((m - 300) / (1200 - 300)) * W;
  const Y = (v: number) => 80 - (v / max) * 70;
  const d = pts.map((p, i) => `${i ? "L" : "M"}${X(p.m).toFixed(1)} ${Y(p.kw).toFixed(1)}`).join("");
  return (
    <figure>
      <figcaption className="mb-1 font-mono text-[10px] text-fg-faint">
        Expected profile for this date, scaled to the PVGIS {month} mean of {ed.toFixed(0)} kWh/day
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full bg-[#1b1f20]">
        <path d={`${d} L${X(pts[pts.length - 1].m)} 80 L${X(pts[0].m)} 80 Z`} fill="rgba(185,155,112,0.25)" />
        <path d={d} fill="none" stroke="#b99b70" strokeWidth={1.4} />
        <line x1={X(now)} x2={X(now)} y1={6} y2={80} stroke="#e5e1d4" />
        {[6, 9, 12, 15, 18].map((h) => (
          <text key={h} x={X(h * 60)} y={92} textAnchor="middle" fill="#7c7c75" fontSize="9" fontFamily="var(--font-geist-mono)">
            {h}:00
          </text>
        ))}
        <text x={4} y={14} fill="#7c7c75" fontSize="9" fontFamily="var(--font-geist-mono)">
          {max.toFixed(0)} kW
        </text>
      </svg>
    </figure>
  );
}

function CashFlow({ rows, equity }: { rows: { year: number; cumulative: number }[]; equity: number }) {
  const W = 360;
  const H = 120;
  const vals = [-equity, ...rows.map((r) => r.cumulative)];
  const lo = Math.min(...vals);
  const hi = Math.max(...vals, 0);
  const Y = (v: number) => 10 + (1 - (v - lo) / (hi - lo || 1)) * 92;
  const X = (y: number) => 30 + (y / rows.length) * (W - 40);
  return (
    <figure>
      <figcaption className="mb-1 font-mono text-[10px] text-fg-faint">Cumulative cash position over 25 years</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full bg-[#1b1f20]">
        <line x1={30} x2={W - 10} y1={Y(0)} y2={Y(0)} stroke="rgba(229,225,212,0.3)" />
        {vals.map((v, i) => (
          <rect key={i} x={X(i) - 4} y={Math.min(Y(v), Y(0))} width={7} height={Math.max(1, Math.abs(Y(v) - Y(0)))} className={clsx()} fill={v >= 0 ? "#9aae90" : "#c46b5a"} />
        ))}
        {[0, 5, 10, 15, 20, 25].map((y) => (
          <text key={y} x={X(y)} y={H - 4} textAnchor="middle" fill="#7c7c75" fontSize="9" fontFamily="var(--font-geist-mono)">
            {y}
          </text>
        ))}
      </svg>
    </figure>
  );
}
