"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Rig, Part, B, type ModelProps, useRig } from "../kit/rig";
import { LiveScreen, hmiFrame } from "../kit/parts";
import { pvCellTexture } from "../kit/textures";
import { thermalColor } from "../materials";

/*
  PV-ROOF: 13.2 kWp on the shed roof. Three rows (strings) of eight 550 Wp modules
  (2.28 m x 1.13 m) at 15 degrees facing south (+z), on aluminium rails and legs.
  The sun light is driven by the scenario's true solar position (vis.alt, vis.az).
*/

const TILT = (15 * Math.PI) / 180;
const MW = 1.13;
const MH = 2.28;

function Module({ x, z, stringId, soil, hot, hotSpot }: { x: number; z: number; stringId: string; soil: number; hot: number; hotSpot: boolean }) {
  const { mode, thermal, highlight, hover } = useRig();
  const tex = useMemo(() => pvCellTexture(), []);
  const thermalOn = mode === "thermal";
  const t = thermal[stringId] ?? 40;
  const glassCol = useMemo(() => new THREE.Color("#ffffff").lerp(new THREE.Color("#b89a6a"), Math.min(0.85, soil * 3.2)), [soil]);
  const isHi = highlight === stringId || hover === stringId;
  const spot = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(({ clock }) => {
    if (spot.current) spot.current.opacity = (thermalOn ? 0.95 : 0.6) * hot * (0.75 + 0.25 * Math.sin(clock.elapsedTime * 4));
  });
  return (
    <group position={[x, 0, z]} rotation={[-(Math.PI / 2) + TILT, 0, 0]}>
      {/* laminate */}
      <mesh castShadow receiveShadow>
        <boxGeometry args={[MW, MH, 0.035]} />
        <meshPhysicalMaterial
          map={thermalOn ? null : tex}
          color={thermalOn ? thermalColor(t) : glassCol}
          roughness={0.12 + soil * 2}
          metalness={0.1}
          clearcoat={0.55 - Math.min(0.55, soil * 2)}
          envMapIntensity={0.45}
          clearcoatRoughness={0.05 + soil}
          emissive={isHi ? "#9fe3d4" : "#000000"}
          emissiveIntensity={isHi ? 0.35 : 0}
        />
      </mesh>
      {/* frame */}
      {[
        [0, MH / 2 - 0.015, MW, 0.03],
        [0, -MH / 2 + 0.015, MW, 0.03],
        [MW / 2 - 0.015, 0, 0.03, MH],
        [-MW / 2 + 0.015, 0, 0.03, MH],
      ].map(([fx, fy, w, h], i) => (
        <mesh key={i} position={[fx, fy, 0.012]} castShadow>
          <boxGeometry args={[w, h, 0.045]} />
          <meshPhysicalMaterial color="#c9ccce" metalness={1} roughness={0.35} />
        </mesh>
      ))}
      {/* junction box */}
      <mesh position={[0, MH * 0.3, -0.04]}>
        <boxGeometry args={[0.14, 0.1, 0.03]} />
        <meshStandardMaterial color="#1a1b1d" roughness={0.6} />
      </mesh>
      {hotSpot && hot > 0.02 && (
        <mesh position={[0.18, 0.4, 0.02]}>
          <circleGeometry args={[0.22, 24]} />
          <meshBasicMaterial ref={spot} color="#ff5a1f" transparent opacity={0} toneMapped={false} depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
      )}
    </group>
  );
}

export function PVArray(p: ModelProps) {
  const hero = (p.detail ?? "hero") === "hero";
  const alt = p.vis?.alt ?? 45;
  const az = p.vis?.az ?? 180;
  const soil = p.vis?.soil ?? 0;
  const hot = p.vis?.hot ?? 0;
  const sun = useMemo(() => {
    const a = (Math.max(alt, -5) * Math.PI) / 180;
    const z = (az * Math.PI) / 180;
    return new THREE.Vector3(Math.sin(z) * Math.cos(a), Math.sin(a), -Math.cos(z) * Math.cos(a)).multiplyScalar(30);
  }, [alt, az]);
  const up = alt > 0;
  const rows = [-3.2, 0, 3.2];

  const hmi = (g: CanvasRenderingContext2D, w: number, h: number) => {
    const d = p.hmi?.() ?? { title: "INVERTER 12K", lines: [] as [string, string, string?][], alarm: null };
    hmiFrame(g, w, h, d.title, d.lines, undefined, d.alarm ?? undefined);
  };

  return (
    <Rig p={p}>
      <group>
        <directionalLight
          position={[sun.x, Math.max(1, sun.y), sun.z]}
          intensity={up ? 3.2 * Math.min(1, alt / 25 + 0.2) : 0}
          color={alt < 12 ? "#ffcf9a" : "#fff6e8"}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-9}
          shadow-camera-right={9}
          shadow-camera-top={9}
          shadow-camera-bottom={-9}
          shadow-bias={-0.0004}
        />
        <hemisphereLight args={["#cfe3f2", "#4a4740", up ? 0.5 : 0.08]} />

        {/* roof slab and parapet */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow position={[0, 0, 0]}>
          <planeGeometry args={[14, 13]} />
          <meshStandardMaterial color="#8b8880" roughness={0.95} />
        </mesh>
        {[
          [0, 0.35, -6.5, 14, 0.7, 0.18],
          [0, 0.35, 6.5, 14, 0.7, 0.18],
          [-7, 0.35, 0, 0.18, 0.7, 13],
          [7, 0.35, 0, 0.18, 0.7, 13],
        ].map(([x, y, z, w, h, d], i) => (
          <mesh key={i} position={[x, y, z]} castShadow receiveShadow>
            <boxGeometry args={[w, h, d]} />
            <meshStandardMaterial color="#a19d92" roughness={0.9} />
          </mesh>
        ))}
        {/* skylight strip and a water tank: real rooftop clutter that casts shade */}
        <mesh position={[-5.6, 0.12, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.9, 9]} />
          <meshPhysicalMaterial color="#9fb6bd" roughness={0.2} transparent opacity={0.6} />
        </mesh>
        <group position={[5.6, 0, -4.8]}>
          <mesh position={[0, 0.9, 0]} castShadow>
            <cylinderGeometry args={[0.6, 0.6, 1.2, 32]} />
            <meshStandardMaterial color="#1d1f22" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.15, 0]}>
            <boxGeometry args={[1.4, 0.3, 1.4]} />
            <meshStandardMaterial color="#8f8b82" roughness={0.9} />
          </mesh>
        </group>

        {/* rows: rails, legs and modules */}
        {rows.map((rz, r) => {
          const stringId = r === 2 ? "pv-roof-string-3" : "pv-roof-array";
          const rise = Math.sin(TILT) * MH;
          return (
            <Part key={rz} id={stringId} explode={[0, r * 0.6, 0]}>
              {[-MH * 0.3, MH * 0.3].map((o) => (
                <mesh key={o} position={[0, 0.45 + (o / MH) * rise, rz - o * Math.cos(TILT)]} castShadow>
                  <boxGeometry args={[9.3, 0.045, 0.045]} />
                  <meshPhysicalMaterial color="#b9bcbe" metalness={1} roughness={0.4} />
                </mesh>
              ))}
              {[-4.4, -1.5, 1.5, 4.4].map((lx) => (
                <group key={lx}>
                  <mesh position={[lx, 0.2, rz + MH * 0.3 * Math.cos(TILT)]} castShadow>
                    <boxGeometry args={[0.04, 0.4, 0.04]} />
                    <meshPhysicalMaterial color="#b9bcbe" metalness={1} roughness={0.4} />
                  </mesh>
                  <mesh position={[lx, 0.42, rz - MH * 0.3 * Math.cos(TILT)]} castShadow>
                    <boxGeometry args={[0.04, 0.84, 0.04]} />
                    <meshPhysicalMaterial color="#b9bcbe" metalness={1} roughness={0.4} />
                  </mesh>
                  <mesh position={[lx, 0.04, rz]}>
                    <boxGeometry args={[0.3, 0.08, 1.8]} />
                    <meshStandardMaterial color="#9d998f" roughness={0.9} />
                  </mesh>
                </group>
              ))}
              {Array.from({ length: 8 }, (_, i) => (
                <Module key={i} x={(i - 3.5) * (MW + 0.02)} z={rz} stringId={stringId} soil={soil} hot={r === 2 ? hot : 0} hotSpot={r === 2 && i === 5} />
              )).map((m, i) => (
                <group key={i} position={[0, 0.45 + rise / 2 - 0.0, 0]}>
                  {m}
                </group>
              ))}
            </Part>
          );
        })}

        {/* cable tray to the combiner and inverter */}
        <mesh position={[6.2, 0.1, 0.4]} castShadow>
          <boxGeometry args={[0.2, 0.08, 9]} />
          <meshStandardMaterial color="#7c8083" metalness={0.8} roughness={0.5} />
        </mesh>
        <Part id="pv-roof-combiner" explode={[0.6, 0, 0]}>
          <B s={[0.45, 0.55, 0.2]} p={[6.4, 0.95, 4.9]} r={0.02} f="paint" id="pv-roof-combiner" />
        </Part>
        <Part id="pv-roof-inverter" explode={[0.8, 0.3, 0]}>
          <group position={[6.4, 0, 5.8]}>
            <mesh position={[0, 0.5, 0]}>
              <boxGeometry args={[0.08, 1.0, 0.08]} />
              <meshStandardMaterial color="#7c8083" metalness={0.8} roughness={0.5} />
            </mesh>
            <B s={[0.55, 0.7, 0.22]} p={[0, 1.25, 0]} r={0.025} f="paint" id="pv-roof-inverter" />
            {Array.from({ length: 9 }, (_, i) => (
              <B key={i} s={[0.012, 0.6, 0.06]} p={[-0.22 + i * 0.055, 1.25, -0.14]} r={0.002} f="alu" id="pv-roof-inverter" />
            ))}
            {hero ? (
              <LiveScreen size={[0.3, 0.2]} position={[0, 1.35, 0.112]} draw={hmi} hz={3} emissive={1.0} res={[300, 200]} />
            ) : null}
          </group>
        </Part>
      </group>
    </Rig>
  );
}
