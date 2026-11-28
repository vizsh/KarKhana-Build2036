"use client";

import { useMemo, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, ContactShadows } from "@react-three/drei";
import * as THREE from "three";
import { istToUtc, sunPosition } from "@/lib/solar";
import { ProvenanceMark } from "@/components/world/Marks";

const LAT = 22.75; // Sanwer Road industrial area, Indore
const LON = 75.85;
const TILT = 15;

const DAYS = [
  { label: "21 Dec", doy: 355 },
  { label: "21 Mar", doy: 80 },
  { label: "21 Jun", doy: 172 },
];

/** Sun direction in scene space: x east, y up, z south. */
function sunVec(azDeg: number, altDeg: number) {
  const az = (azDeg * Math.PI) / 180;
  const alt = (altDeg * Math.PI) / 180;
  return new THREE.Vector3(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt));
}

function Shed({ sun }: { sun: THREE.Vector3 }) {
  const rows = 5;
  const perRow = 9;
  const panelW = 1.13;
  const panelD = 2.28;
  const pitch = 3.1;
  // panels face south (+z) tilted up
  const normal = new THREE.Vector3(0, Math.cos((TILT * Math.PI) / 180), Math.sin((TILT * Math.PI) / 180));
  const cosInc = Math.max(0, normal.dot(sun));
  const lit = sun.y > 0;
  return (
    <group>
      {/* shed body */}
      <mesh position={[0, 3, 0]} castShadow receiveShadow>
        <boxGeometry args={[12, 6, 18]} />
        <meshStandardMaterial color="#b8b5aa" roughness={0.85} />
      </mesh>
      <mesh position={[0, 6.02, 0]} receiveShadow>
        <boxGeometry args={[12.2, 0.05, 18.2]} />
        <meshStandardMaterial color="#8c8a83" roughness={0.9} />
      </mesh>
      {/* parapet */}
      {[
        [0, 6.3, 9.05, 12.2, 0.6, 0.1],
        [0, 6.3, -9.05, 12.2, 0.6, 0.1],
        [6.05, 6.3, 0, 0.1, 0.6, 18.2],
        [-6.05, 6.3, 0, 0.1, 0.6, 18.2],
      ].map(([x, y, z, w, h, d], i) => (
        <mesh key={i} position={[x, y, z]} castShadow>
          <boxGeometry args={[w, h, d]} />
          <meshStandardMaterial color="#a9a69a" roughness={0.85} />
        </mesh>
      ))}
      {/* panel rows */}
      {Array.from({ length: rows }, (_, r) =>
        Array.from({ length: perRow }, (_, c) => (
          <mesh
            key={`${r}-${c}`}
            position={[(c - (perRow - 1) / 2) * (panelW + 0.05), 6.35 + (panelD / 2) * Math.sin((TILT * Math.PI) / 180), -6.4 + r * pitch]}
            rotation={[-(Math.PI / 2) + (TILT * Math.PI) / 180, 0, 0]}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[panelW, panelD, 0.04]} />
            <meshStandardMaterial color={lit ? new THREE.Color("#1d2a3a").lerp(new THREE.Color("#3e5876"), cosInc * 0.6) : "#1a222c"} metalness={0.4} roughness={0.25} />
          </mesh>
        )),
      )}
      {/* neighbour block that shades in winter mornings */}
      <mesh position={[-11, 4.5, -2]} castShadow receiveShadow>
        <boxGeometry args={[6, 9, 10]} />
        <meshStandardMaterial color="#9d9a90" roughness={0.9} />
      </mesh>
    </group>
  );
}

/** A small, real-geometry rooftop: true sun position for Indore, panel incidence, and shadows. */
export function SunRoof() {
  const [doy, setDoy] = useState(355);
  const [mins, setMins] = useState(10 * 60);
  const s = useMemo(() => sunPosition(istToUtc(2026, doy, mins), LAT, LON), [doy, mins]);
  const v = useMemo(() => sunVec(s.azimuth, s.altitude), [s]);
  const normal = new THREE.Vector3(0, Math.cos((TILT * Math.PI) / 180), Math.sin((TILT * Math.PI) / 180));
  const cosInc = Math.max(0, normal.dot(v));
  const up = s.altitude > 0;
  const hh = Math.floor(mins / 60);
  const mm = String(mins % 60).padStart(2, "0");

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="relative h-[420px] overflow-hidden rounded-[2px] bg-[#121516] md:h-[520px]">
        <Canvas shadows dpr={[1, 1.75]} camera={{ position: [22, 18, 24], fov: 32 }} gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}>
          <color attach="background" args={[up ? "#1c2124" : "#0e1112"]} />
          <hemisphereLight args={["#dfe6e8", "#2b2a26", up ? 0.55 : 0.12]} />
          <directionalLight
            position={[v.x * 40, Math.max(0.5, v.y * 40), v.z * 40]}
            intensity={up ? 2.6 : 0}
            color="#fff1dc"
            castShadow
            shadow-mapSize={[2048, 2048]}
            shadow-camera-left={-22}
            shadow-camera-right={22}
            shadow-camera-top={22}
            shadow-camera-bottom={-22}
            shadow-bias={-0.0005}
          />
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[80, 80]} />
            <meshStandardMaterial color="#6f6d66" roughness={1} />
          </mesh>
          <Shed sun={v} />
          <ContactShadows position={[0, 0.01, 0]} opacity={0.4} scale={40} blur={2} far={8} />
          <OrbitControls enablePan={false} minDistance={20} maxDistance={60} maxPolarAngle={Math.PI / 2.2} target={[0, 4, 0]} />
        </Canvas>
        <div className="pointer-events-none absolute left-4 top-4 font-mono text-[10.5px] uppercase leading-relaxed text-fg-dim">
          <div>North is up the screen · drag to orbit</div>
        </div>
      </div>

      <div className="flex flex-col gap-6">
        <div>
          <span className="font-mono text-[11px] uppercase text-fg-faint">Day</span>
          <div className="mt-2 flex gap-1.5">
            {DAYS.map((d) => (
              <button
                key={d.doy}
                type="button"
                aria-pressed={doy === d.doy}
                onClick={() => setDoy(d.doy)}
                className={doy === d.doy ? "h-8 flex-1 rounded-[1px] bg-paper font-mono text-[11px] text-ink" : "h-8 flex-1 rounded-[1px] border border-[var(--rule)] font-mono text-[11px] text-fg-dim hover:text-fg"}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="flex items-baseline justify-between">
            <label htmlFor="sun-time" className="font-mono text-[11px] uppercase text-fg-faint">
              Time, IST
            </label>
            <span className="font-display text-[28px] font-bold tabular-nums leading-none">
              {hh}:{mm}
            </span>
          </div>
          <input
            id="sun-time"
            type="range"
            min={5 * 60}
            max={19 * 60}
            step={5}
            value={mins}
            onChange={(e) => setMins(Number(e.target.value))}
            className="machined mt-2"
            style={{ ["--p" as string]: `${((mins - 300) / 840) * 100}%` }}
          />
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
          <div>
            <dt className="text-[11.5px] text-fg-faint">Sun altitude</dt>
            <dd className="font-mono text-[15px] tabular-nums">{s.altitude.toFixed(1)}°</dd>
          </div>
          <div>
            <dt className="text-[11.5px] text-fg-faint">Azimuth</dt>
            <dd className="font-mono text-[15px] tabular-nums">{s.azimuth.toFixed(1)}°</dd>
          </div>
          <div className="col-span-2">
            <dt className="text-[11.5px] text-fg-faint">Beam on a {TILT}° south panel</dt>
            <dd className="font-mono text-[15px] tabular-nums">{up ? `${(cosInc * 100).toFixed(0)}% of a square-on sun` : "below the horizon"}</dd>
            <div className="mt-1.5 h-[3px] bg-steel">
              <div className="h-full bg-brass transition-[width] duration-150" style={{ width: `${up ? cosInc * 100 : 0}%` }} />
            </div>
          </div>
        </dl>
        <div className="flex items-center gap-2">
          <ProvenanceMark kind="calculated" />
          <span className="text-[12px] text-fg-faint">NOAA solar position for Sanwer Road, Indore. The shed is illustrative.</span>
        </div>
      </div>
    </div>
  );
}
