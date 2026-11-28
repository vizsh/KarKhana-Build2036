"use client";

import { createContext, useContext, useMemo, useRef, type ReactNode } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { PAL, brushed, thermalColor, threadTexture } from "./materials";
import type { InspectMode } from "@/lib/store";
import type { AxisTrace } from "@/lib/engine/sim";
import { playhead } from "@/lib/playhead";

/*
  Procedural vertical machining centre with separately addressable components.
  Geometry is simplified but proportioned like an 850-class VMC (approx 2.3 m x 2.0 m x 2.5 m).
  Component ids match the plant manifest so evidence, sensors and charts can point at real meshes.
*/

export type Thermal = Record<string, number>; // componentId -> °C (simulated)

type Ctx = {
  mode: InspectMode;
  highlight: string | null;
  hover: string | null;
  thermal: Thermal;
  explode: React.MutableRefObject<number>;
  pick?: (componentId: string) => void;
  setHover?: (id: string | null) => void;
  interactive: boolean;
};

const VCtx = createContext<Ctx | null>(null);
const useV = () => useContext(VCtx)!;

type MatProps = {
  color: string;
  metal?: number;
  rough?: number;
  componentId?: string;
  shell?: boolean; // becomes transparent in cutaway
  glass?: boolean;
  map?: THREE.Texture | null;
  emissive?: string;
  emissiveIntensity?: number;
};

function Mat({ color, metal = 0.2, rough = 0.6, componentId, shell, glass, map, emissive, emissiveIntensity = 0 }: MatProps) {
  const { mode, highlight, hover, thermal } = useV();
  const thermalOn = mode === "thermal";
  const isHi = !!componentId && (highlight === componentId || hover === componentId);
  const t = componentId ? thermal[componentId] : undefined;
  const col = thermalOn ? (t !== undefined ? thermalColor(t) : new THREE.Color("#33393b")) : new THREE.Color(color);
  const cut = shell && (mode === "cutaway" || mode === "sensors" || mode === "thermal" || mode === "motion");
  const opacity = glass ? (cut ? 0.06 : 0.28) : cut ? 0.07 : 1;
  return (
    <meshStandardMaterial
      color={col}
      metalness={thermalOn ? 0 : glass ? 0.1 : metal}
      roughness={thermalOn ? 0.8 : glass ? 0.05 : rough}
      map={thermalOn ? null : (map ?? null)}
      transparent={opacity < 1}
      opacity={opacity}
      depthWrite={opacity >= 1}
      emissive={isHi ? PAL.signal : (emissive ?? "#000000")}
      emissiveIntensity={isHi ? 0.55 : emissiveIntensity}
    />
  );
}

/** A selectable part that can move outward in the exploded view. */
function Part({
  children,
  componentId,
  explode = [0, 0, 0],
  position = [0, 0, 0],
}: {
  children: ReactNode;
  componentId?: string;
  explode?: [number, number, number];
  position?: [number, number, number];
}) {
  const ref = useRef<THREE.Group>(null);
  const { explode: ex, pick, setHover, interactive } = useV();
  useFrame(() => {
    if (!ref.current) return;
    const f = ex.current;
    ref.current.position.set(position[0] + explode[0] * f, position[1] + explode[1] * f, position[2] + explode[2] * f);
  });
  const handlers =
    interactive && componentId
      ? {
          onClick: (e: ThreeEvent<MouseEvent>) => {
            e.stopPropagation();
            pick?.(componentId);
          },
          onPointerOver: (e: ThreeEvent<PointerEvent>) => {
            e.stopPropagation();
            setHover?.(componentId);
            document.body.style.cursor = "pointer";
          },
          onPointerOut: () => {
            setHover?.(null);
            document.body.style.cursor = "";
          },
        }
      : {};
  return (
    <group ref={ref} position={position} {...handlers}>
      {children}
    </group>
  );
}

export type VMCProps = {
  detail?: "hero" | "low";
  mode?: InspectMode;
  highlight?: string | null;
  hover?: string | null;
  thermal?: Thermal;
  axis?: AxisTrace | null;
  /** 0..1 spindle wear-driven jitter amplitude (visual, exaggerated) */
  vibration?: number;
  running?: boolean;
  status?: "ok" | "inspect" | "attention" | "stop" | "scheduled" | "idle";
  pick?: (componentId: string) => void;
  setHover?: (id: string | null) => void;
  /** visual-only multiplier for axis travel so 72 mm is visible on a 2 m machine */
  travelScale?: number;
  timeScale?: number;
};

export function VMC({
  detail = "hero",
  mode = "exterior",
  highlight = null,
  hover = null,
  thermal = {},
  axis = null,
  vibration = 0,
  running = true,
  status = "ok",
  pick,
  setHover,
  travelScale = 6,
  timeScale = 1,
}: VMCProps) {
  const explode = useRef(0);
  const table = useRef<THREE.Group>(null);
  const screw = useRef<THREE.Mesh>(null);
  const spindle = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const clock = useRef(0);
  const thread = useMemo(() => threadTexture(), []);
  const brush = useMemo(() => brushed(), []);
  const hero = detail === "hero";
  const axisCentre = useMemo(() => {
    if (!axis) return 0;
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < axis.cmd.length; i += 10) {
      lo = Math.min(lo, axis.cmd[i]);
      hi = Math.max(hi, axis.cmd[i]);
    }
    return (lo + hi) / 2;
  }, [axis]);

  useFrame((_, dt) => {
    const target = mode === "exploded" ? 1 : 0;
    explode.current += (target - explode.current) * Math.min(1, dt * 4.5);
    if (hero) {
      if (playhead.seekTo != null) {
        clock.current = playhead.seekTo;
        playhead.seekTo = null;
      }
      if (playhead.playing) clock.current += dt * timeScale * playhead.speed;
      playhead.t = clock.current;
    } else clock.current += dt * timeScale;
    const moving = running && (mode === "motion" || mode === "exterior" || mode === "cutaway" || mode === "sensors" || mode === "thermal");
    if (spindle.current && moving) spindle.current.rotation.y += dt * (mode === "motion" ? 9 : 4);
    if (axis && table.current && screw.current) {
      const dur = axis.t.length / axis.fs;
      const i = Math.floor(((clock.current % dur) / dur) * axis.t.length);
      const x = (axis.act[i] - axisCentre) / 1000; // relative to the stroke centre, metres
      table.current.position.x = moving ? x * travelScale : 0;
      screw.current.rotation.x = moving ? axis.screwAngle[i] * 0.25 : 0;
    }
    if (head.current) {
      const amp = mode === "motion" ? vibration * 0.006 : 0;
      head.current.position.x = amp * Math.sin(clock.current * 97);
      head.current.position.z = amp * Math.cos(clock.current * 83);
    }
  });

  const ctx: Ctx = { mode, highlight, hover, thermal, explode, pick, setHover, interactive: hero };
  const statusColor = status === "ok" ? PAL.ok : status === "stop" ? PAL.stop : status === "scheduled" ? PAL.brass : status === "idle" ? "#555" : PAL.inspect;

  return (
    <VCtx.Provider value={ctx}>
      <group>
        {/* base / bed */}
        <Part componentId={hero ? "cnc-04-base" : undefined}>
          <RoundedBox args={[2.2, 0.7, 1.9]} radius={0.03} position={[0, 0.35, 0]} castShadow receiveShadow>
            <Mat color={PAL.machineDark} metal={0.35} rough={0.55} />
          </RoundedBox>
        </Part>

        {/* enclosure shell */}
        <Part explode={[-0.9, 0, 0]}>
          <mesh position={[-1.12, 1.55, 0]} castShadow>
            <boxGeometry args={[0.05, 1.7, 1.95]} />
            <Mat color={PAL.machinePaint} metal={0.25} rough={0.5} shell componentId={hero ? "cnc-04-enclosure" : undefined} />
          </mesh>
        </Part>
        <Part explode={[0.9, 0, 0]}>
          <mesh position={[1.12, 1.55, 0]} castShadow>
            <boxGeometry args={[0.05, 1.7, 1.95]} />
            <Mat color={PAL.machinePaint} metal={0.25} rough={0.5} shell componentId={hero ? "cnc-04-enclosure" : undefined} />
          </mesh>
        </Part>
        <Part explode={[0, 0.9, 0]}>
          <mesh position={[0, 2.42, 0]} castShadow>
            <boxGeometry args={[2.3, 0.05, 1.95]} />
            <Mat color={PAL.machinePaint} metal={0.25} rough={0.5} shell componentId={hero ? "cnc-04-enclosure" : undefined} />
          </mesh>
        </Part>
        <Part explode={[0, 0, -0.7]}>
          <mesh position={[0, 1.55, -0.96]}>
            <boxGeometry args={[2.2, 1.7, 0.04]} />
            <Mat color={PAL.machinePaint} metal={0.25} rough={0.5} shell />
          </mesh>
        </Part>
        {/* front fascia with brand strip */}
        <Part explode={[0, 0, 0.9]}>
          <mesh position={[0, 2.25, 0.96]} castShadow>
            <boxGeometry args={[2.2, 0.32, 0.05]} />
            <Mat color={PAL.machinePaint} metal={0.25} rough={0.5} shell />
          </mesh>
          <mesh position={[-0.7, 2.25, 0.99]}>
            <boxGeometry args={[0.6, 0.12, 0.01]} />
            <Mat color={PAL.accentPanel} metal={0.2} rough={0.5} shell />
          </mesh>
          {/* sliding doors */}
          {[-0.52, 0.52].map((x, k) => (
            <group key={k} position={[x, 1.42, 0.97]}>
              <mesh castShadow>
                <boxGeometry args={[1.02, 1.3, 0.04]} />
                <Mat color={PAL.machinePaint} metal={0.25} rough={0.45} shell />
              </mesh>
              <mesh position={[0, 0.1, 0.025]}>
                <boxGeometry args={[0.78, 0.75, 0.01]} />
                <Mat color={PAL.glass} glass />
              </mesh>
              <mesh position={[k ? -0.42 : 0.42, -0.05, 0.05]}>
                <boxGeometry args={[0.04, 0.4, 0.04]} />
                <Mat color={PAL.steel} metal={0.8} rough={0.3} />
              </mesh>
            </group>
          ))}
        </Part>

        {/* column */}
        <Part componentId={hero ? "cnc-04-column" : undefined} explode={[0, 0, -0.45]}>
          <mesh position={[0, 1.45, -0.6]} castShadow receiveShadow>
            <boxGeometry args={[0.72, 1.55, 0.55]} />
            <Mat color={PAL.castIron} metal={0.3} rough={0.6} />
          </mesh>
          {/* Z rails */}
          {[-0.2, 0.2].map((x) => (
            <mesh key={x} position={[x, 1.45, -0.31]}>
              <boxGeometry args={[0.05, 1.45, 0.03]} />
              <Mat color={PAL.chrome} metal={0.9} rough={0.2} />
            </mesh>
          ))}
        </Part>

        {/* head with spindle motor and cartridge */}
        <Part explode={[0, 0.55, 0.35]}>
          <group ref={head}>
            <mesh position={[0, 1.78, -0.1]} castShadow>
              <boxGeometry args={[0.5, 0.55, 0.52]} />
              <Mat color={PAL.machinePaint} metal={0.3} rough={0.5} componentId={hero ? "cnc-04-spindle" : undefined} />
            </mesh>
            <Part componentId="cnc-04-spindle-motor" explode={[0, 0.45, 0]}>
              <mesh position={[0, 2.22, -0.12]} castShadow>
                <cylinderGeometry args={[0.15, 0.15, 0.34, 40]} />
                <Mat color={PAL.machineDark} metal={0.5} rough={0.4} componentId="cnc-04-spindle-motor" />
              </mesh>
              {Array.from({ length: 10 }).map((_, k) => (
                <mesh key={k} position={[0, 2.08 + k * 0.03, -0.12]}>
                  <torusGeometry args={[0.152, 0.006, 6, 40]} />
                  <Mat color="#2a2e30" metal={0.6} rough={0.4} />
                </mesh>
              ))}
            </Part>
            <Part componentId="cnc-04-spindle" explode={[0, -0.15, 0]}>
              <mesh position={[0, 1.38, -0.02]} castShadow>
                <cylinderGeometry args={[0.105, 0.115, 0.36, 40]} />
                <Mat color={PAL.steel} metal={0.85} rough={0.28} map={brush} componentId="cnc-04-spindle" />
              </mesh>
            </Part>
            {/* front bearing housing */}
            <Part componentId="cnc-04-brg-front" explode={[0, -0.32, 0]}>
              <mesh position={[0, 1.19, -0.02]} castShadow>
                <cylinderGeometry args={[0.13, 0.13, 0.07, 40]} />
                <Mat color={PAL.chrome} metal={0.9} rough={0.22} componentId="cnc-04-brg-front" />
              </mesh>
              {hero &&
                Array.from({ length: 18 }).map((_, k) => {
                  const a = (k / 18) * Math.PI * 2;
                  return (
                    <mesh key={k} position={[Math.cos(a) * 0.095, 1.19, -0.02 + Math.sin(a) * 0.095]}>
                      <sphereGeometry args={[0.012, 10, 10]} />
                      <Mat color={PAL.chrome} metal={1} rough={0.1} componentId="cnc-04-brg-front" />
                    </mesh>
                  );
                })}
            </Part>
            {/* rotating tool holder and tool */}
            <Part explode={[0, -0.5, 0]}>
              <group ref={spindle} position={[0, 1.08, -0.02]}>
                <mesh castShadow>
                  <coneGeometry args={[0.07, 0.15, 32]} />
                  <Mat color={PAL.chrome} metal={0.9} rough={0.2} />
                </mesh>
                <mesh position={[0, -0.14, 0]} castShadow>
                  <cylinderGeometry args={[0.018, 0.018, 0.16, 16]} />
                  <Mat color="#c9a76a" metal={0.9} rough={0.3} />
                </mesh>
                <mesh position={[0.05, 0.02, 0]}>
                  <boxGeometry args={[0.02, 0.04, 0.02]} />
                  <Mat color={PAL.machineDark} />
                </mesh>
              </group>
            </Part>
            {/* sensors on the head */}
            {hero && (
              <>
                <Part componentId="cnc-04-vib-1" explode={[0.3, -0.3, 0]}>
                  <mesh position={[0.15, 1.24, 0.04]} castShadow>
                    <boxGeometry args={[0.045, 0.045, 0.045]} />
                    <Mat color={PAL.brass} metal={0.8} rough={0.3} componentId="cnc-04-vib-1" />
                  </mesh>
                </Part>
                <Part componentId="cnc-04-temp-1" explode={[-0.3, -0.3, 0]}>
                  <mesh position={[-0.145, 1.2, 0.02]} rotation={[0, 0, Math.PI / 2]}>
                    <cylinderGeometry args={[0.01, 0.01, 0.06, 10]} />
                    <Mat color={PAL.brass} metal={0.8} rough={0.3} componentId="cnc-04-temp-1" />
                  </mesh>
                </Part>
              </>
            )}
          </group>
        </Part>

        {/* saddle with rails */}
        <Part componentId={hero ? "cnc-04-saddle" : undefined} explode={[0, 0.12, 0.25]}>
          <mesh position={[0, 0.76, 0.12]} castShadow receiveShadow>
            <boxGeometry args={[1.15, 0.12, 0.78]} />
            <Mat color={PAL.castIron} metal={0.3} rough={0.55} />
          </mesh>
          {[-0.2, 0.2].map((z) => (
            <mesh key={z} position={[0, 0.835, 0.12 + z]}>
              <boxGeometry args={[1.12, 0.03, 0.04]} />
              <Mat color={PAL.chrome} metal={0.9} rough={0.18} componentId={hero ? "cnc-04-x-rails" : undefined} />
            </mesh>
          ))}
        </Part>

        {/* X ball screw drive (stays with the saddle) */}
        <Part componentId="cnc-04-x-screw" explode={[0, 0.2, 0.55]}>
          <mesh ref={screw} position={[0, 0.855, 0.12]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.022, 0.022, 1.25, 24]} />
            <Mat color={PAL.chrome} metal={0.85} rough={0.25} map={thread} componentId="cnc-04-x-screw" />
          </mesh>
          {/* support bearings */}
          {[-0.62, 0.62].map((x) => (
            <mesh key={x} position={[x, 0.855, 0.12]} castShadow>
              <boxGeometry args={[0.07, 0.09, 0.1]} />
              <Mat color={PAL.machineDark} metal={0.5} rough={0.4} componentId="cnc-04-x-screw" />
            </mesh>
          ))}
        </Part>
        <Part componentId="cnc-04-x-motor" explode={[0.55, 0.2, 0.55]}>
          <mesh position={[0.78, 0.855, 0.12]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.065, 0.065, 0.22, 32]} />
            <Mat color={PAL.machineDark} metal={0.55} rough={0.35} componentId="cnc-04-x-motor" />
          </mesh>
          <mesh position={[0.65, 0.855, 0.12]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.035, 0.035, 0.06, 20]} />
            <Mat color={PAL.brass} metal={0.8} rough={0.3} componentId="cnc-04-x-motor" />
          </mesh>
        </Part>

        {/* table (X carriage) with nut and workpiece */}
        <Part explode={[0, 0.42, 0.25]}>
          <group ref={table}>
            <mesh position={[0, 0.93, 0.12]} castShadow receiveShadow>
              <boxGeometry args={[1.5, 0.07, 0.56]} />
              <Mat color={PAL.castIron} metal={0.45} rough={0.45} componentId={hero ? "cnc-04-table" : undefined} />
            </mesh>
            {[-0.16, 0, 0.16].map((z) => (
              <mesh key={z} position={[0, 0.966, 0.12 + z]}>
                <boxGeometry args={[1.5, 0.004, 0.03]} />
                <Mat color="#2b2f31" />
              </mesh>
            ))}
            <Part componentId="cnc-04-x-nut">
              <mesh position={[0, 0.865, 0.12]} castShadow>
                <boxGeometry args={[0.13, 0.08, 0.1]} />
                <Mat color={PAL.brass} metal={0.75} rough={0.35} componentId="cnc-04-x-nut" />
              </mesh>
            </Part>
            <mesh position={[0.05, 1.01, 0.12]} castShadow>
              <boxGeometry args={[0.28, 0.09, 0.2]} />
              <Mat color="#c9ccc8" metal={0.7} rough={0.35} />
            </mesh>
          </group>
        </Part>

        {/* electrical cabinet with current clamp */}
        <Part componentId={hero ? "cnc-04-cabinet" : undefined} explode={[0.6, 0, 0]}>
          <mesh position={[1.45, 0.95, -0.45]} castShadow receiveShadow>
            <boxGeometry args={[0.55, 1.9, 0.6]} />
            <Mat color={PAL.machinePaint} metal={0.25} rough={0.5} />
          </mesh>
          <mesh position={[1.45, 1.55, -0.14]}>
            <boxGeometry args={[0.3, 0.12, 0.01]} />
            <Mat color={PAL.accentPanel} />
          </mesh>
          {hero && (
            <Part componentId="cnc-04-ct-1">
              <mesh position={[1.2, 1.2, -0.3]} rotation={[0, Math.PI / 2, 0]}>
                <torusGeometry args={[0.045, 0.014, 10, 24]} />
                <Mat color={PAL.brass} metal={0.6} rough={0.4} componentId="cnc-04-ct-1" />
              </mesh>
              <mesh position={[1.2, 1.2, -0.3]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.008, 0.008, 0.5, 8]} />
                <Mat color={PAL.rubber} />
              </mesh>
            </Part>
          )}
        </Part>

        {/* coolant tank and pump */}
        <Part componentId={hero ? "cnc-04-coolant" : undefined} explode={[-0.5, 0, -0.5]}>
          <mesh position={[-0.75, 0.18, -1.15]} castShadow>
            <boxGeometry args={[0.8, 0.36, 0.4]} />
            <Mat color={PAL.accentPanel} metal={0.3} rough={0.55} />
          </mesh>
          <mesh position={[-0.55, 0.48, -1.15]}>
            <cylinderGeometry args={[0.07, 0.07, 0.24, 20]} />
            <Mat color={PAL.machineDark} metal={0.5} rough={0.4} />
          </mesh>
        </Part>

        {/* control pendant */}
        <Part explode={[0.6, 0, 0.6]}>
          <mesh position={[1.25, 1.95, 0.85]} castShadow>
            <boxGeometry args={[0.06, 0.06, 0.4]} />
            <Mat color={PAL.machineDark} metal={0.5} />
          </mesh>
          <mesh position={[1.25, 1.62, 1.05]} rotation={[-0.15, -0.35, 0]} castShadow>
            <boxGeometry args={[0.46, 0.56, 0.08]} />
            <Mat color={PAL.machineDark} metal={0.3} rough={0.5} />
          </mesh>
          <mesh position={[1.235, 1.68, 1.093]} rotation={[-0.15, -0.35, 0]}>
            <planeGeometry args={[0.34, 0.24]} />
            <meshStandardMaterial color="#13262a" emissive="#4d7d82" emissiveIntensity={0.35} />
          </mesh>
        </Part>

        {/* stack light */}
        <group position={[0.95, 2.45, -0.75]}>
          <mesh position={[0, 0.06, 0]}>
            <cylinderGeometry args={[0.012, 0.012, 0.12, 8]} />
            <meshStandardMaterial color="#555" />
          </mesh>
          {[
            { c: PAL.stop, on: status === "stop" },
            { c: PAL.inspect, on: status === "inspect" || status === "attention" || status === "scheduled" },
            { c: PAL.ok, on: status === "ok" },
          ].map((l, k) => (
            <mesh key={k} position={[0, 0.34 - k * 0.075, 0]}>
              <cylinderGeometry args={[0.04, 0.04, 0.07, 20]} />
              <meshStandardMaterial
                color={l.c}
                emissive={l.c}
                emissiveIntensity={l.on ? 2.2 : 0.05}
                transparent
                opacity={l.on ? 1 : 0.55}
                toneMapped={!l.on}
              />
            </mesh>
          ))}
          {status !== "idle" && <pointLight position={[0, 0.3, 0.1]} intensity={0.35} distance={1.6} color={statusColor} />}
        </group>
      </group>
    </VCtx.Provider>
  );
}
