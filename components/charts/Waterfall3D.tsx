"use client";


import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { spindleFeatures } from "@/lib/engine/analyze";
import { simulateSpindle, type SimParams } from "@/lib/engine/sim";
import { ProvenanceMark } from "@/components/world/Marks";

/*
  3D spectral waterfall: one envelope spectrum per simulated day for 30 days, as a lit
  surface. x is frequency, z is day, height is log amplitude above the noise floor. The
  outer-race defect frequency (BPFO) and its harmonics show as ridges that rise with wear.
  Every spectrum is computed by the engine from that day's simulated recording.
*/

const DAYS = 31;
const BINS = 180;
const FMAX = 3400;

type Grid = { h: Float32Array; bpfo: number; maxDb: number; minDb: number };

const cache = new Map<string, Grid>();
export function computeGrid(p: SimParams): Grid {
  const key = `${p.bearingWear}|${p.rpm}|${p.load}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const h = new Float32Array(DAYS * BINS);
  let bpfo = 0;
  let maxDb = -Infinity;
  let minDb = Infinity;
  for (let d = 0; d < DAYS; d++) {
    const wear = p.bearingWear * Math.pow(d / (DAYS - 1), 1.8);
    const v = simulateSpindle({ ...p, bearingWear: wear, seed: 500 + d }, 8192);
    bpfo = v.freqs.bpfo;
    const env = spindleFeatures(v).spectra.envSpec;
    for (let b = 0; b < BINS; b++) {
      const f0 = (b / BINS) * FMAX;
      const f1 = ((b + 1) / BINS) * FMAX;
      let m = 0;
      for (let k = Math.floor(f0 / env.df); k <= Math.ceil(f1 / env.df) && k < env.amp.length; k++) m = Math.max(m, env.amp[k]);
      // the envelope's DC and the lowest bins carry no fault information: mask them
      const db = f0 < 60 ? NaN : 20 * Math.log10(Math.max(1e-5, m));
      h[d * BINS + b] = db;
      if (Number.isFinite(db)) {
        maxDb = Math.max(maxDb, db);
        minDb = Math.min(minDb, db);
      }
    }
  }
  const g = { h, bpfo, maxDb, minDb };
  cache.set(key, g);
  return g;
}

const RAMP = ["#14223a", "#1f4f6b", "#2f8a8a", "#7fd6c4", "#e8c46a", "#ff8a5c", "#ff4d3a"].map((c) => new THREE.Color(c));
function ramp(t: number) {
  const x = Math.max(0, Math.min(0.9999, t)) * (RAMP.length - 1);
  const i = Math.floor(x);
  return RAMP[i].clone().lerp(RAMP[i + 1], x - i);
}

function Surface({ grid, day }: { grid: Grid; day: number }) {
  const W = 9;
  const D = 6;
  const HMAX = 2.4;
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(W, D, BINS - 1, DAYS - 1);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const col = new Float32Array(pos.count * 3);
    const span = grid.maxDb - Math.max(grid.minDb, grid.maxDb - 70);
    const floorDb = grid.maxDb - span;
    // place every vertex by its own coordinates: x is frequency, z is day (day 0 at the back)
    for (let i = 0; i < pos.count; i++) {
      const b = Math.round(((pos.getX(i) + W / 2) / W) * (BINS - 1));
      const d = Math.round(((pos.getZ(i) + D / 2) / D) * (DAYS - 1));
      const raw = grid.h[d * BINS + b];
      const t = Number.isFinite(raw) ? Math.max(0, (raw - floorDb) / span) : 0;
      pos.setY(i, t * t * HMAX);
      const c = ramp(t);
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }, [grid]);
  const cursor = useRef<THREE.Mesh>(null);
  useFrame(() => {
    if (!cursor.current) return;
    const z = -D / 2 + (day / (DAYS - 1)) * D;
    cursor.current.position.z += (z - cursor.current.position.z) * 0.2;
  });
  const harmonics = [1, 2, 3, 4].map((n) => n * grid.bpfo).filter((f) => f < FMAX);
  return (
    <group>
      <mesh geometry={geo} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.42} metalness={0.15} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={geo} position={[0, 0.002, 0]}>
        <meshBasicMaterial wireframe color="#ffffff" transparent opacity={0.05} />
      </mesh>
      {harmonics.map((f, i) => (
        <mesh key={f} position={[-W / 2 + (f / FMAX) * W, -0.005, D / 2 + 0.18]}>
          <boxGeometry args={[0.05, 0.01, 0.3]} />
          <meshBasicMaterial color={i === 0 ? "#e8c46a" : "#c9a46a"} transparent opacity={i === 0 ? 1 : 0.6} />
        </mesh>
      ))}
      <mesh ref={cursor} position={[0, HMAX * 0.5, D / 2]}>
        <boxGeometry args={[W, HMAX, 0.015]} />
        <meshBasicMaterial color="#e5e1d4" transparent opacity={0.12} depthWrite={false} />
      </mesh>
      <gridHelper args={[W, 18, "#2a3133", "#1c2223"]} position={[0, -0.01, 0]} scale={[1, 1, D / W]} />
    </group>
  );
}

export function Waterfall3D({ params, height = 360 }: { params: SimParams; height?: number }) {
  const grid = useMemo(() => computeGrid(params), [params]);
  const [day, setDay] = useState(DAYS - 1);
  const [auto, setAuto] = useState(true);
  useEffect(() => {
    if (!auto) return;
    const id = window.setInterval(() => setDay((d) => (d + 1) % DAYS), 450);
    return () => window.clearInterval(id);
  }, [auto]);
  return (
    <figure className="relative overflow-hidden rounded-[14px] border border-white/[0.07] bg-[#0d1112]">
      <div className="absolute left-4 top-3 z-10">
        <figcaption className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-fg-faint">Envelope spectrum, 30 days · log amplitude</figcaption>
        <div className="mt-1 text-[13px] text-fg">
          Day <span className="font-mono tabular-nums">{day}</span> · the ridge at <span className="text-[#e8c46a]">BPFO {grid.bpfo.toFixed(0)} Hz</span> and its harmonics grows as the spall spreads
        </div>
      </div>
      <div className="absolute right-4 top-3 z-10">
        <ProvenanceMark kind="calculated" />
      </div>
      <div style={{ height }}>
        <Canvas dpr={[1, 1.75]} shadows camera={{ position: [6.5, 5.2, 7.5], fov: 34 }} gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }} role="img" aria-label="3D waterfall of envelope spectra over 30 simulated days">
          <color attach="background" args={["#0d1112"]} />
          <hemisphereLight args={["#cfe6ef", "#1a1d1e", 0.55]} />
          <directionalLight position={[4, 8, 6]} intensity={1.6} castShadow />
          <directionalLight position={[-6, 3, -4]} intensity={0.4} color="#7fd6c4" />
          <Surface grid={grid} day={day} />
          <OrbitControls enablePan={false} minDistance={6} maxDistance={18} maxPolarAngle={Math.PI / 2.1} autoRotate={auto} autoRotateSpeed={0.35} />
        </Canvas>
      </div>
      <div className="flex items-center gap-3 border-t border-white/[0.06] px-4 py-2.5">
        <button type="button" onClick={() => setAuto((a) => !a)} aria-pressed={auto} className="h-7 rounded-full border border-white/12 px-3 font-mono text-[11px] uppercase text-fg-dim hover:text-fg">
          {auto ? "Pause" : "Play"}
        </button>
        <input
          type="range"
          min={0}
          max={DAYS - 1}
          value={day}
          onChange={(e) => {
            setAuto(false);
            setDay(Number(e.target.value));
          }}
          aria-label="Day"
          className="machined flex-1"
          style={{ ["--p" as string]: `${(day / (DAYS - 1)) * 100}%` }}
        />
        <span className="font-mono text-[10.5px] text-fg-faint">0 to {(FMAX / 1000).toFixed(1)} kHz · drag to orbit</span>
      </div>
    </figure>
  );
}
