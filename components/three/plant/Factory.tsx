"use client";

/* eslint-disable react-hooks/immutability -- instance matrices, canvas textures and animated groups are mutated inside useFrame by design. */

import { Suspense, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useCladding, useFloorTextures, hazardTexture } from "../kit/textures";
import { M } from "../kit/parts";

/*
  Demo Plant 01: a 28 m x 18 m steel portal-frame shed (x -3..25, z -2..16), eaves at 6 m,
  ridge at 7.6 m over z = 7. The back and left walls are full height; the front and right are
  cut down to a dado wall so the floor reads from outside. Everything is procedural apart
  from the CC0 floor and cladding textures.
*/

export const SHED = { x0: -3, x1: 25, z0: -2, z1: 16, eave: 6, ridge: 7.6, ridgeZ: 7 };
const BAYS = [-3, 4, 11, 18, 25];

/* ---------------- instancing helper ---------------- */
function Instances({ geo, mat, items, cast = true }: { geo: THREE.BufferGeometry; mat: THREE.Material; items: { p: [number, number, number]; s?: [number, number, number]; r?: [number, number, number] }[]; cast?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new THREE.Object3D();
    items.forEach((it, i) => {
      o.position.set(...it.p);
      o.rotation.set(...(it.r ?? [0, 0, 0]));
      o.scale.set(...(it.s ?? [1, 1, 1]));
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [items]);
  return <instancedMesh ref={ref} args={[geo, mat, items.length]} castShadow={cast} receiveShadow />;
}

const box = new THREE.BoxGeometry(1, 1, 1);
const cyl = new THREE.CylinderGeometry(1, 1, 1, 18);

/* ---------------- floor ---------------- */
function Floor() {
  const t = useFloorTextures([10, 7]);
  const hazard = hazardTexture();
  const W = SHED.x1 - SHED.x0;
  const D = SHED.z1 - SHED.z0;
  const cx = (SHED.x0 + SHED.x1) / 2;
  const cz = (SHED.z0 + SHED.z1) / 2;
  const yellow = useMemo(() => new THREE.MeshStandardMaterial({ color: "#d6ad3c", roughness: 0.6 }), []);
  const green = useMemo(() => new THREE.MeshStandardMaterial({ color: "#3f7a5c", roughness: 0.7 }), []);
  const lines: { p: [number, number, number]; s: [number, number, number] }[] = [
    // main aisle edges
    { p: [11, 0.004, 5.2], s: [26, 1, 0.09] },
    { p: [11, 0.004, 8.8], s: [26, 1, 0.09] },
    // machine bay boxes, row 1 and row 2
    ...[4, 10, 16].flatMap((x) => [
      { p: [x, 0.004, 1.6] as [number, number, number], s: [3.2, 1, 0.07] as [number, number, number] },
      { p: [x - 1.6, 0.004, 3.4] as [number, number, number], s: [0.07, 1, 3.6] as [number, number, number] },
      { p: [x + 1.6, 0.004, 3.4] as [number, number, number], s: [0.07, 1, 3.6] as [number, number, number] },
    ]),
    ...[4, 10].flatMap((x) => [
      { p: [x, 0.004, 12.4] as [number, number, number], s: [3.2, 1, 0.07] as [number, number, number] },
      { p: [x - 1.6, 0.004, 10.6] as [number, number, number], s: [0.07, 1, 3.6] as [number, number, number] },
      { p: [x + 1.6, 0.004, 10.6] as [number, number, number], s: [0.07, 1, 3.6] as [number, number, number] },
    ]),
  ];
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, 0, cz]} receiveShadow>
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial normalMap={t.normalMap} normalScale={new THREE.Vector2(0.45, 0.45)} color="#4a4f4e" roughness={0.62} metalness={0.05} envMapIntensity={0.75} />
      </mesh>
      {/* apron outside the shed */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, -0.01, cz]} receiveShadow>
        <planeGeometry args={[W + 40, D + 40]} />
        <meshStandardMaterial color="#2a2c2b" roughness={0.95} />
      </mesh>
      <Instances geo={new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)} mat={yellow} items={lines} cast={false} />
      {/* green pedestrian walkway along the back */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[11, 0.005, -0.9]} receiveShadow>
        <planeGeometry args={[26, 1.1]} />
        <primitive object={green} attach="material" />
      </mesh>
      {/* hazard hatching around the compressor bay */}
      {hazard &&
        [
          [20, 8.9, 5.2, 0.18, 0],
          [20, 13.1, 5.2, 0.18, 0],
          [17.4, 11, 4.4, 0.18, Math.PI / 2],
          [22.6, 11, 4.4, 0.18, Math.PI / 2],
        ].map(([x, z, w, d, r], i) => (
          <mesh key={i} rotation={[-Math.PI / 2, 0, r]} position={[x, 0.006, z]}>
            <planeGeometry args={[w, d]} />
            <meshStandardMaterial map={hazard} roughness={0.6} />
          </mesh>
        ))}
    </group>
  );
}

/* ---------------- structure ---------------- */
function Structure() {
  const clad = useCladding([8, 1.2]);
  const cladMat = useMemo(() => new THREE.MeshStandardMaterial({ normalMap: clad.normalMap, roughnessMap: clad.roughnessMap, color: "#a9b0b2", metalness: 0.6, roughness: 0.5, side: THREE.DoubleSide }), [clad]);
  const steel = useMemo(() => new THREE.MeshStandardMaterial({ color: "#46535c", metalness: 0.6, roughness: 0.45 }), []);
  const brick = useMemo(() => new THREE.MeshStandardMaterial({ color: "#7a5a4a", roughness: 0.9 }), []);
  const glass = useMemo(() => new THREE.MeshStandardMaterial({ color: "#cfe3ea", emissive: "#bfe0ff", emissiveIntensity: 0.55, roughness: 0.2, transparent: true, opacity: 0.55 }), []);
  const W = SHED.x1 - SHED.x0;
  const D = SHED.z1 - SHED.z0;
  const cx = (SHED.x0 + SHED.x1) / 2;
  const cz = (SHED.z0 + SHED.z1) / 2;
  const rise = SHED.ridge - SHED.eave;
  const halfSpan = (SHED.z1 - SHED.z0) / 2;
  const slope = Math.atan2(rise, halfSpan);
  const rafterLen = Math.hypot(rise, halfSpan);

  // I-section columns: web + two flanges, instanced
  const cols = BAYS.flatMap((x) => [SHED.z0, SHED.z1].map((z) => [x, z] as [number, number]));
  const flange = cols.flatMap(([x, z]) => [
    { p: [x - 0.14, SHED.eave / 2, z] as [number, number, number], s: [0.03, SHED.eave, 0.3] as [number, number, number] },
    { p: [x + 0.14, SHED.eave / 2, z] as [number, number, number], s: [0.03, SHED.eave, 0.3] as [number, number, number] },
    { p: [x, SHED.eave / 2, z] as [number, number, number], s: [0.28, SHED.eave, 0.02] as [number, number, number] },
  ]);
  const rafters = BAYS.flatMap((x) => [
    { p: [x, SHED.eave + rise / 2, SHED.z0 + halfSpan / 2] as [number, number, number], s: [0.22, 0.4, rafterLen] as [number, number, number], r: [-slope, 0, 0] as [number, number, number] },
    { p: [x, SHED.eave + rise / 2, SHED.z1 - halfSpan / 2] as [number, number, number], s: [0.22, 0.4, rafterLen] as [number, number, number], r: [slope, 0, 0] as [number, number, number] },
  ]);
  // purlins along x, every 1.5 m up each slope
  const purlins: { p: [number, number, number]; s: [number, number, number] }[] = [];
  for (let k = 0; k <= 3; k++) {
    const f = k / 3;
    const y = SHED.eave + rise * f + 0.22;
    purlins.push({ p: [cx, y, SHED.z0 + halfSpan * f], s: [W, 0.09, 0.05] });
    if (k < 3) purlins.push({ p: [cx, y, SHED.z1 - halfSpan * f], s: [W, 0.09, 0.05] });
  }
  // eave beams and cross bracing on the back wall bays
  const brace: { p: [number, number, number]; s: [number, number, number]; r: [number, number, number] }[] = [];
  for (let i = 0; i < BAYS.length - 1; i++) {
    const mx = (BAYS[i] + BAYS[i + 1]) / 2;
    const bw = BAYS[i + 1] - BAYS[i];
    const len = Math.hypot(bw, SHED.eave - 2.6);
    const a = Math.atan2(SHED.eave - 2.6, bw);
    if (i === 0 || i === BAYS.length - 2) {
      brace.push({ p: [mx, (SHED.eave + 2.6) / 2, SHED.z0 + 0.05], s: [len, 0.05, 0.05], r: [0, 0, a] });
      brace.push({ p: [mx, (SHED.eave + 2.6) / 2, SHED.z0 + 0.05], s: [len, 0.05, 0.05], r: [0, 0, -a] });
    }
  }

  return (
    <group>
      <Instances geo={box} mat={steel} items={flange} />
      <Instances geo={box} mat={steel} items={rafters} />
      <Instances geo={box} mat={steel} items={purlins} />
      <Instances geo={box} mat={steel} items={brace} />
      {/* eave beams */}
      {[SHED.z0, SHED.z1].map((z) => (
        <mesh key={z} position={[cx, SHED.eave, z]} castShadow>
          <boxGeometry args={[W, 0.35, 0.2]} />
          <primitive object={steel} attach="material" />
        </mesh>
      ))}
      {/* back wall: dado + cladding + ribbon glazing */}
      <mesh position={[cx, 0.6, SHED.z0 - 0.1]} receiveShadow castShadow>
        <boxGeometry args={[W, 1.2, 0.2]} />
        <primitive object={brick} attach="material" />
      </mesh>
      <mesh position={[cx, 1.9, SHED.z0 - 0.08]} receiveShadow>
        <boxGeometry args={[W, 1.4, 0.04]} />
        <primitive object={cladMat} attach="material" />
      </mesh>
      <mesh position={[cx, 3.0, SHED.z0 - 0.07]}>
        <boxGeometry args={[W, 0.8, 0.03]} />
        <primitive object={glass} attach="material" />
      </mesh>
      <mesh position={[cx, 4.7, SHED.z0 - 0.08]} receiveShadow>
        <boxGeometry args={[W, 2.6, 0.04]} />
        <primitive object={cladMat} attach="material" />
      </mesh>
      {/* gable infill on the back wall */}
      {/* left wall: dado, cladding, roller shutter */}
      <mesh position={[SHED.x0 - 0.1, 0.6, cz]} castShadow receiveShadow>
        <boxGeometry args={[0.2, 1.2, D]} />
        <primitive object={brick} attach="material" />
      </mesh>
      <mesh position={[SHED.x0 - 0.08, 3.6, cz - 3.8]} receiveShadow>
        <boxGeometry args={[0.04, 4.8, D - 7.6]} />
        <primitive object={cladMat} attach="material" />
      </mesh>
      <group position={[SHED.x0 - 0.06, 0, 12.2]}>
        <mesh position={[0, 2.25, 0]}>
          <boxGeometry args={[0.06, 4.5, 4.2]} />
          <meshStandardMaterial color="#9aa3a6" metalness={0.7} roughness={0.4} />
        </mesh>
        {Array.from({ length: 30 }, (_, i) => (
          <mesh key={i} position={[0.035, 0.15 + i * 0.15, 0]}>
            <boxGeometry args={[0.01, 0.02, 4.2]} />
            <meshStandardMaterial color="#6e777a" />
          </mesh>
        ))}
        <mesh position={[0.1, 4.7, 0]}>
          <boxGeometry args={[0.35, 0.4, 4.4]} />
          <meshStandardMaterial color="#5c6366" metalness={0.6} roughness={0.5} />
        </mesh>
      </group>
      {/* front and right: dado walls only */}
      <mesh position={[cx, 0.6, SHED.z1 + 0.1]} castShadow receiveShadow>
        <boxGeometry args={[W, 1.2, 0.2]} />
        <primitive object={brick} attach="material" />
      </mesh>
      <mesh position={[SHED.x1 + 0.1, 0.6, cz]} castShadow receiveShadow>
        <boxGeometry args={[0.2, 1.2, D]} />
        <primitive object={brick} attach="material" />
      </mesh>
      {/* translucent skylight strips between purlins (read from below as daylight) */}
      {[3, 10, 17].map((x) => (
        <mesh key={x} position={[x + 1.5, SHED.eave + rise * 0.55 + 0.33, SHED.z0 + halfSpan * 0.55]} rotation={[-slope - Math.PI / 2, 0, 0]}>
          <planeGeometry args={[2.4, 3.2]} />
          <meshStandardMaterial color="#e8f3f8" emissive="#dfefff" emissiveIntensity={0.9} transparent opacity={0.5} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

/* ---------------- services: lights, trays, air header ---------------- */
function Services() {
  const lampHousing = useMemo(() => new THREE.MeshStandardMaterial({ color: "#2b2f31", metalness: 0.6, roughness: 0.4 }), []);
  const lampFace = useMemo(() => new THREE.MeshStandardMaterial({ color: "#ffffff", emissive: "#fff4e2", emissiveIntensity: 4, toneMapped: false }), []);
  const tray = useMemo(() => new THREE.MeshStandardMaterial({ color: "#8f979a", metalness: 0.8, roughness: 0.4 }), []);
  const airBlue = useMemo(() => new THREE.MeshPhysicalMaterial({ color: "#5aa0d6", metalness: 0.2, roughness: 0.35, clearcoat: 0.6 }), []);
  const lamps: { p: [number, number, number]; s: [number, number, number] }[] = [];
  const faces: { p: [number, number, number]; s: [number, number, number] }[] = [];
  const cords: { p: [number, number, number]; s: [number, number, number] }[] = [];
  for (const x of [0.5, 7.5, 14.5, 21.5])
    for (const z of [2, 7, 12]) {
      lamps.push({ p: [x, 5.2, z], s: [0.32, 0.22, 0.32] });
      faces.push({ p: [x, 5.08, z], s: [0.27, 0.02, 0.27] });
      cords.push({ p: [x, 5.9, z], s: [0.008, 1.2, 0.008] });
    }
  const machines: [number, number][] = [
    [4, 4],
    [10, 4],
    [16, 4],
    [4, 10],
    [10, 10],
  ];
  return (
    <group>
      <Instances geo={cyl} mat={lampHousing} items={lamps} />
      <Instances geo={cyl} mat={lampFace} items={faces} cast={false} />
      <Instances geo={box} mat={lampHousing} items={cords} cast={false} />
      {/* cable trays at 4.5 m along both rows, with drops to each machine */}
      {[1.2, 12.8].map((z) => (
        <mesh key={z} position={[11, 4.5, z]} castShadow>
          <boxGeometry args={[26, 0.08, 0.45]} />
          <primitive object={tray} attach="material" />
        </mesh>
      ))}
      {machines.map(([x, z]) => {
        const tz = z < 7 ? 1.2 : 12.8;
        const mz = z < 7 ? z - 0.45 : z + 0.45;
        return (
          <group key={`${x}${z}`}>
            <mesh position={[x + 1.45, 3.55, tz]}>
              <boxGeometry args={[0.06, 1.9, 0.06]} />
              <meshStandardMaterial color="#1b1d1f" />
            </mesh>
            <mesh position={[x + 1.45, 2.6, (tz + mz) / 2]}>
              <boxGeometry args={[0.06, 0.06, Math.abs(mz - tz)]} />
              <meshStandardMaterial color="#1b1d1f" />
            </mesh>
          </group>
        );
      })}
      {/* compressed-air ring main (blue, the usual colour code for air) */}
      <mesh position={[11, 4.0, -1.6]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.07, 0.07, 26, 16]} />
        <primitive object={airBlue} attach="material" />
      </mesh>
      <mesh position={[24.4, 4.0, 7]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.07, 0.07, 17.2, 16]} />
        <primitive object={airBlue} attach="material" />
      </mesh>
      {[4, 10, 16].map((x) => (
        <group key={x}>
          <mesh position={[x - 1.2, 3.0, -1.6]}>
            <cylinderGeometry args={[0.03, 0.03, 2.0, 10]} />
            <primitive object={airBlue} attach="material" />
          </mesh>
          <mesh position={[x - 1.2, 2.0, -1.6]}>
            <boxGeometry args={[0.18, 0.28, 0.14]} />
            <meshStandardMaterial color="#c9a46a" metalness={0.8} roughness={0.35} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* ---------------- fit-out: MCC panels, racks, benches, crates ---------------- */
function FitOut() {
  const panel = useMemo(() => new THREE.MeshPhysicalMaterial({ color: "#c9c6bc", roughness: 0.45, clearcoat: 0.4 }), []);
  const upright = useMemo(() => new THREE.MeshStandardMaterial({ color: "#2f5d8a", metalness: 0.4, roughness: 0.5 }), []);
  const beam = useMemo(() => new THREE.MeshStandardMaterial({ color: "#e0742c", metalness: 0.3, roughness: 0.5 }), []);
  const pallet = useMemo(() => new THREE.MeshStandardMaterial({ color: "#9b7a52", roughness: 0.85 }), []);
  const crateB = useMemo(() => new THREE.MeshStandardMaterial({ color: "#2f6fb0", roughness: 0.6 }), []);
  const crateY = useMemo(() => new THREE.MeshStandardMaterial({ color: "#d9a92a", roughness: 0.6 }), []);
  const stock = useMemo(() => new THREE.MeshStandardMaterial({ color: "#b8bcbe", metalness: 0.9, roughness: 0.35 }), []);
  const ind = useMemo(() => new THREE.MeshStandardMaterial({ color: "#35d06a", emissive: "#35d06a", emissiveIntensity: 3, toneMapped: false }), []);

  // MCC line-up on the left wall
  const mcc = Array.from({ length: 6 }, (_, i) => ({ p: [-2.55, 1.05, 1 + i * 0.85] as [number, number, number], s: [0.6, 2.1, 0.8] as [number, number, number] }));
  const lamps = Array.from({ length: 6 }, (_, i) => ({ p: [-2.24, 1.85, 1 + i * 0.85] as [number, number, number], s: [0.02, 0.04, 0.04] as [number, number, number] }));
  // pallet racking along the right wall: 3 bays x 3 levels
  const ups: { p: [number, number, number]; s: [number, number, number] }[] = [];
  const beams: { p: [number, number, number]; s: [number, number, number] }[] = [];
  const pallets: { p: [number, number, number]; s: [number, number, number] }[] = [];
  const bars: { p: [number, number, number]; s: [number, number, number]; r: [number, number, number] }[] = [];
  for (let b = 0; b <= 3; b++) for (const x of [23.2, 24.3]) ups.push({ p: [x, 2.2, -0.6 + b * 2.7], s: [0.08, 4.4, 0.08] });
  for (let b = 0; b < 3; b++)
    for (const y of [0.15, 1.55, 2.95]) {
      const z = -0.6 + b * 2.7 + 1.35;
      for (const x of [23.2, 24.3]) beams.push({ p: [x, y + 0.05, z], s: [0.06, 0.12, 2.6] });
      pallets.push({ p: [23.75, y + 0.2, z], s: [1.0, 0.12, 2.2] });
      for (let k = 0; k < 6; k++) bars.push({ p: [23.75, y + 0.35 + (k % 3) * 0.07, z - 0.6 + Math.floor(k / 3) * 1.2], s: [0.06, 1, 0.06], r: [0, 0, Math.PI / 2] });
    }
  // workbenches near the inspection end and crates beside machines
  const crates: { p: [number, number, number]; s: [number, number, number] }[] = [];
  const cratesY: { p: [number, number, number]; s: [number, number, number] }[] = [];
  [4, 10, 16].forEach((x, i) => {
    crates.push({ p: [x + 1.95, 0.18, 2.4], s: [0.55, 0.36, 0.38] });
    crates.push({ p: [x + 1.95, 0.54, 2.4], s: [0.55, 0.36, 0.38] });
    cratesY.push({ p: [x - 1.95, 0.18, 2.5 + (i % 2) * 0.2], s: [0.55, 0.36, 0.38] });
  });
  [4, 10].forEach((x) => crates.push({ p: [x + 1.95, 0.18, 11.6], s: [0.55, 0.36, 0.38] }));
  return (
    <group>
      <Instances geo={box} mat={panel} items={mcc} />
      <Instances geo={box} mat={ind} items={lamps} cast={false} />
      <Instances geo={box} mat={upright} items={ups} />
      <Instances geo={box} mat={beam} items={beams} />
      <Instances geo={box} mat={pallet} items={pallets} />
      <Instances geo={cyl} mat={stock} items={bars} />
      <Instances geo={box} mat={crateB} items={crates} />
      <Instances geo={box} mat={crateY} items={cratesY} />
      {/* deburr and inspection benches at the right end of the aisle (stations 4 and 5) */}
      {[
        [15.5, 11.2],
        [15.5, 13.2],
      ].map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 0.88, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.8, 0.06, 0.8]} />
            <meshStandardMaterial color={i ? "#d8d5cb" : "#4a5054"} roughness={0.6} />
          </mesh>
          {[
            [-0.85, -0.35],
            [0.85, -0.35],
            [-0.85, 0.35],
            [0.85, 0.35],
          ].map(([lx, lz]) => (
            <mesh key={`${lx}${lz}`} position={[lx, 0.43, lz]} castShadow>
              <boxGeometry args={[0.05, 0.86, 0.05]} />
              <primitive object={M.steel()} attach="material" />
            </mesh>
          ))}
          {i === 0 && (
            <mesh position={[-0.5, 1.02, 0]} castShadow>
              <boxGeometry args={[0.24, 0.2, 0.16]} />
              <primitive object={M.blue()} attach="material" />
            </mesh>
          )}
          {i === 1 && (
            <mesh position={[0.3, 1.0, 0]} castShadow>
              <boxGeometry args={[0.6, 0.18, 0.45]} />
              <meshStandardMaterial color="#2b2f31" />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}

/* ---------------- people and material flow ---------------- */

type Walker = { path: [number, number][]; speed: number; phase: number; vest: string };
const WALKERS: Walker[] = [
  { path: [[1, 7], [20, 7], [20, 6.6], [1, 6.6]], speed: 0.9, phase: 0, vest: "#ff7a1a" },
  { path: [[13, 7.3], [13, 5.6], [17.6, 5.6], [17.6, 7.3]], speed: 0.6, phase: 0.4, vest: "#c6e33a" },
  { path: [[-1.5, 2], [-1.5, 9], [0.5, 9], [0.5, 2]], speed: 0.5, phase: 0.2, vest: "#ff7a1a" },
];

function along(path: [number, number][], s: number) {
  const segs = path.map((p, i) => [p, path[(i + 1) % path.length]] as const);
  const lens = segs.map(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]));
  const total = lens.reduce((a, b) => a + b, 0);
  let d = ((s % total) + total) % total;
  for (let i = 0; i < segs.length; i++) {
    if (d <= lens[i]) {
      const [a, b] = segs[i];
      const f = d / lens[i];
      return { x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f, heading: Math.atan2(b[0] - a[0], b[1] - a[1]) };
    }
    d -= lens[i];
  }
  return { x: path[0][0], z: path[0][1], heading: 0 };
}

function Person({ vest, walking = true }: { vest: string; walking?: boolean }) {
  const l = useRef<THREE.Group>(null);
  const r = useRef<THREE.Group>(null);
  const al = useRef<THREE.Group>(null);
  const ar = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const s = walking ? Math.sin(clock.elapsedTime * 6.5) * 0.5 : 0;
    if (l.current) l.current.rotation.x = s;
    if (r.current) r.current.rotation.x = -s;
    if (al.current) al.current.rotation.x = -s * 0.7;
    if (ar.current) ar.current.rotation.x = s * 0.7;
  });
  const skin = "#8a5a3c";
  return (
    <group>
      {[
        [l, -0.09],
        [r, 0.09],
      ].map(([ref, x], i) => (
        <group key={i} ref={ref as React.RefObject<THREE.Group>} position={[x as number, 0.86, 0]}>
          <mesh position={[0, -0.42, 0]} castShadow>
            <capsuleGeometry args={[0.065, 0.7, 4, 8]} />
            <meshStandardMaterial color="#2d3b52" roughness={0.8} />
          </mesh>
          <mesh position={[0, -0.84, 0.04]} castShadow>
            <boxGeometry args={[0.12, 0.08, 0.24]} />
            <meshStandardMaterial color="#1a1a1a" />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 1.18, 0]} castShadow>
        <capsuleGeometry args={[0.17, 0.42, 4, 10]} />
        <meshStandardMaterial color="#3d4a5c" roughness={0.8} />
      </mesh>
      <mesh position={[0, 1.2, 0]}>
        <capsuleGeometry args={[0.18, 0.3, 4, 10]} />
        <meshStandardMaterial color={vest} roughness={0.6} emissive={vest} emissiveIntensity={0.08} />
      </mesh>
      {[
        [al, -0.24],
        [ar, 0.24],
      ].map(([ref, x], i) => (
        <group key={i} ref={ref as React.RefObject<THREE.Group>} position={[x as number, 1.45, 0]}>
          <mesh position={[0, -0.3, 0]} castShadow>
            <capsuleGeometry args={[0.05, 0.5, 4, 8]} />
            <meshStandardMaterial color="#3d4a5c" roughness={0.8} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 1.66, 0]} castShadow>
        <sphereGeometry args={[0.11, 16, 12]} />
        <meshStandardMaterial color={skin} roughness={0.7} />
      </mesh>
      <mesh position={[0, 1.74, 0]} castShadow>
        <sphereGeometry args={[0.125, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#f2c21b" roughness={0.4} />
      </mesh>
      <mesh position={[0, 1.735, 0.05]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.15, 0.15, 0.01, 18, 1, false, -Math.PI / 2, Math.PI]} />
        <meshStandardMaterial color="#f2c21b" roughness={0.4} />
      </mesh>
    </group>
  );
}

function Walkers({ animate }: { animate: boolean }) {
  const refs = useRef<(THREE.Group | null)[]>([]);
  useFrame(({ clock }) => {
    WALKERS.forEach((w, i) => {
      const g = refs.current[i];
      if (!g) return;
      const p = along(w.path, (animate ? clock.elapsedTime : 0) * w.speed + w.phase * 30);
      g.position.set(p.x, 0, p.z);
      g.rotation.y = p.heading;
    });
  });
  return (
    <>
      {WALKERS.map((w, i) => (
        <group key={i} ref={(g) => void (refs.current[i] = g)}>
          <Person vest={w.vest} walking={animate} />
        </group>
      ))}
      {/* a technician at CNC-04, standing, reading the pendant */}
      <group position={[5.3, 0, 8.6]} rotation={[0, Math.PI + 0.5, 0]}>
        <Person vest="#ff7a1a" walking={false} />
      </group>
    </>
  );
}

/** The routing of the bracket line (lathe, drill, mill, deburr, inspect) as a tote trolley. */
const ROUTE: [number, number][] = [
  [10, 8.6],
  [10, 6.2],
  [10, 5.4],
  [10, 6.2],
  [4, 6.2],
  [4, 8.6],
  [4, 7.6],
  [15.5, 7.6],
  [15.5, 9.9],
  [15.5, 7.6],
];
function Trolley({ animate }: { animate: boolean }) {
  const g = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!g.current) return;
    const p = along(ROUTE, (animate ? clock.elapsedTime : 4) * 0.7);
    g.current.position.set(p.x, 0, p.z);
    g.current.rotation.y = p.heading;
  });
  return (
    <group ref={g}>
      <mesh position={[0, 0.5, 0]} castShadow>
        <boxGeometry args={[0.6, 0.04, 0.9]} />
        <primitive object={M.steel()} attach="material" />
      </mesh>
      <mesh position={[0, 0.68, 0]} castShadow>
        <boxGeometry args={[0.52, 0.32, 0.8]} />
        <meshStandardMaterial color="#2f6fb0" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.9, -0.42]}>
        <boxGeometry args={[0.6, 0.6, 0.03]} />
        <primitive object={M.steel()} attach="material" />
      </mesh>
      {[
        [-0.25, -0.38],
        [0.25, -0.38],
        [-0.25, 0.38],
        [0.25, 0.38],
      ].map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[x, 0.07, z]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.07, 0.07, 0.04, 14]} />
          <meshStandardMaterial color="#111" />
        </mesh>
      ))}
    </group>
  );
}

/* ---------------- floor heat map ---------------- */
export function HeatMap({ spots, visible }: { spots: { x: number; z: number; t: number }[]; visible: boolean }) {
  const tex = useMemo(() => {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas");
    c.width = 560;
    c.height = 360;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  useEffect(() => {
    if (!tex) return;
    const c = tex.image as HTMLCanvasElement;
    const g = c.getContext("2d")!;
    g.clearRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = "lighter";
    const sx = c.width / (SHED.x1 - SHED.x0);
    const sz = c.height / (SHED.z1 - SHED.z0);
    for (const s of spots) {
      const x = (s.x - SHED.x0) * sx;
      const y = (s.z - SHED.z0) * sz;
      const k = Math.max(0, Math.min(1, (s.t - 28) / 40));
      const r = 40 + k * 70;
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      const col = k > 0.6 ? "255,70,40" : k > 0.3 ? "255,170,40" : "60,170,255";
      grd.addColorStop(0, `rgba(${col},${0.5 + k * 0.4})`);
      grd.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = grd;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
    tex.needsUpdate = true;
  }, [spots, tex]);
  if (!tex) return null;
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(SHED.x0 + SHED.x1) / 2, 0.02, (SHED.z0 + SHED.z1) / 2]} visible={visible}>
      <planeGeometry args={[SHED.x1 - SHED.x0, SHED.z1 - SHED.z0]} />
      <meshBasicMaterial map={tex} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
    </mesh>
  );
}

export function Factory({ animate = true }: { animate?: boolean }) {
  return (
    <group>
      <Suspense fallback={null}>
        <Floor />
        <Structure />
      </Suspense>
      <Services />
      <FitOut />
      <Walkers animate={animate} />
      <Trolley animate={animate} />
    </group>
  );
}
