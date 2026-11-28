"use client";

import { createContext, useContext, useMemo, useRef, type ReactNode } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { RoundedBox, Edges } from "@react-three/drei";
import * as THREE from "three";
import { PAL, thermalColor, threadTexture } from "./materials";
import { Bolts, BoltCircle, CableCarrier, Hose, LiveScreen, StackLight, Sparks, hmiFrame, M, type BeaconState } from "./kit/parts";
import { hazardTexture } from "./kit/textures";
import type { InspectMode } from "@/lib/store";
import type { AxisTrace } from "@/lib/engine/sim";
import { playhead } from "@/lib/playhead";

/*
  CNC-04: a vertical machining centre, 850-class (about 2.3 m x 2.0 m x 2.6 m), built from
  procedural geometry with physically based materials. Every part that evidence, sensors or
  work orders can point at carries the componentId used by the plant manifest.
  Detail "hero" is the inspection twin; "low" drops small parts for the plant floor.
*/

export type Thermal = Record<string, number>; // componentId -> °C (simulated)
export type Fault = { componentId: string; severity: number }; // 0..1
export type HmiData = { rpm: number; load: number; vib: number; temp: number; alarm?: string | null; trace?: number[] };

type Ctx = {
  mode: InspectMode;
  highlight: string | null;
  hover: string | null;
  thermal: Thermal;
  faults: Fault[];
  explode: React.MutableRefObject<number>;
  pick?: (componentId: string) => void;
  setHover?: (id: string | null) => void;
  interactive: boolean;
  xray: boolean;
};

const VCtx = createContext<Ctx | null>(null);
const useV = () => useContext(VCtx)!;

type Finish = "paint" | "paintDark" | "steel" | "chrome" | "cast" | "black" | "rubber" | "brass" | "glass" | "accent" | "alu" | "carbide" | "tin";

const FINISH: Record<Finish, { color: string; metal: number; rough: number; clear?: number }> = {
  paint: { color: "#d8d5cb", metal: 0.05, rough: 0.42, clear: 0.6 },
  paintDark: { color: "#2c3134", metal: 0.15, rough: 0.5, clear: 0.35 },
  accent: { color: "#3e6a5a", metal: 0.1, rough: 0.45, clear: 0.5 },
  steel: { color: "#b6bbbe", metal: 1, rough: 0.3 },
  chrome: { color: "#e4e7e9", metal: 1, rough: 0.1 },
  cast: { color: "#43484b", metal: 0.55, rough: 0.62 },
  black: { color: "#16181a", metal: 0.25, rough: 0.55 },
  rubber: { color: "#101112", metal: 0, rough: 0.92 },
  brass: { color: "#c49d64", metal: 1, rough: 0.3 },
  glass: { color: "#7b9196", metal: 0, rough: 0.04 },
  alu: { color: "#c9ccce", metal: 1, rough: 0.38 },
  carbide: { color: "#5b5f63", metal: 0.9, rough: 0.35 },
  tin: { color: "#d4a94a", metal: 1, rough: 0.28 },
};

/** Physical material that responds to mode, highlight, thermal map and faults. */
function Mat({ f, componentId, shell, map, emissive, emissiveIntensity = 0 }: { f: Finish; componentId?: string; shell?: boolean; map?: THREE.Texture | null; emissive?: string; emissiveIntensity?: number }) {
  const { mode, highlight, hover, thermal, faults, xray } = useV();
  const ref = useRef<THREE.MeshPhysicalMaterial>(null);
  const spec = FINISH[f];
  const thermalOn = mode === "thermal";
  const isHi = !!componentId && (highlight === componentId || hover === componentId);
  const t = componentId ? thermal[componentId] : undefined;
  const fault = componentId ? faults.find((x) => x.componentId === componentId) : undefined;
  const col = thermalOn ? (t !== undefined ? thermalColor(t) : new THREE.Color("#2a3033")) : new THREE.Color(spec.color);
  const glass = f === "glass";
  const cut = shell && xray;
  const opacity = glass ? (cut ? 0.04 : 0.22) : cut ? 0.05 : 1;
  const heat = t !== undefined && t > 55 ? Math.min(1, (t - 55) / 30) : 0;

  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    if (fault && fault.severity > 0.05) {
      const p = 0.5 + 0.5 * Math.sin(clock.elapsedTime * (3 + fault.severity * 6));
      m.emissive.set(fault.severity > 0.7 ? "#ff3b1f" : "#ff8a2a");
      m.emissiveIntensity = (0.4 + fault.severity * 2.4) * (0.55 + 0.45 * p);
    } else if (isHi) {
      m.emissive.set("#9fe3d4");
      m.emissiveIntensity = 0.45;
    } else if (heat > 0 && !thermalOn) {
      m.emissive.set("#ff6a1f");
      m.emissiveIntensity = heat * 1.8;
    } else {
      m.emissive.set(emissive ?? "#000000");
      m.emissiveIntensity = emissiveIntensity;
    }
  });

  return (
    <meshPhysicalMaterial
      key={opacity < 1 ? "see-through" : "solid"}
      ref={ref}
      color={col}
      metalness={thermalOn ? 0 : spec.metal}
      roughness={thermalOn ? 0.8 : spec.rough}
      clearcoat={thermalOn ? 0 : (spec.clear ?? 0)}
      clearcoatRoughness={0.25}
      map={thermalOn ? null : (map ?? null)}
      transparent={opacity < 1}
      opacity={opacity}
      depthWrite={opacity >= 1}
      side={glass ? THREE.DoubleSide : THREE.FrontSide}
    />
  );
}

/** X-ray outline for shell parts. */
function XEdges() {
  const { xray } = useV();
  if (!xray) return null;
  return <Edges threshold={20} color="#7fd6c4" />;
}

/** A selectable part that can move outward in the exploded view. */
function Part({ children, componentId, explode = [0, 0, 0], position = [0, 0, 0] }: { children: ReactNode; componentId?: string; explode?: [number, number, number]; position?: [number, number, number] }) {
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

/** Rounded box with a finish; the default building block. */
function B({ s, p, r = 0.01, f, id, shell, rot, map }: { s: [number, number, number]; p: [number, number, number]; r?: number; f: Finish; id?: string; shell?: boolean; rot?: [number, number, number]; map?: THREE.Texture | null }) {
  return (
    <RoundedBox args={s} radius={Math.min(r, Math.min(...s) / 2.2)} smoothness={2} position={p} rotation={rot} castShadow={!shell} receiveShadow>
      <Mat f={f} componentId={id} shell={shell} map={map} />
      {shell && <XEdges />}
    </RoundedBox>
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
  /** components to show as failing (emissive pulse; sparks above 0.8 on the bearing) */
  faults?: Fault[];
  /** live values for the pendant HMI; read a few times a second */
  hmi?: () => HmiData;
  /** spindle speed for the visual rotation */
  rpm?: number;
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
  faults = [],
  hmi,
  rpm = 6000,
}: VMCProps) {
  const explode = useRef(0);
  const table = useRef<THREE.Group>(null);
  const screw = useRef<THREE.Mesh>(null);
  const spindle = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const magazine = useRef<THREE.Group>(null);
  const coverL = useRef<THREE.Mesh>(null);
  const coverR = useRef<THREE.Mesh>(null);
  const tableX = useRef(0);
  const clock = useRef(0);
  const thread = useMemo(() => threadTexture(), []);
  const hazard = useMemo(() => hazardTexture(), []);
  const hero = detail === "hero";
  const xray = mode === "cutaway" || mode === "sensors" || mode === "thermal" || mode === "motion";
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
    const moving = running && status !== "stop" && status !== "idle" && mode !== "exploded";
    // visual spindle speed: proportional to rpm but kept below the frame-rate aliasing limit
    if (spindle.current && moving) spindle.current.rotation.y += dt * Math.min(38, (rpm / 60) * 0.6);
    if (axis && table.current && screw.current) {
      const dur = axis.t.length / axis.fs;
      const i = Math.floor(((clock.current % dur) / dur) * axis.t.length);
      const x = (axis.act[i] - axisCentre) / 1000;
      const tx = moving ? x * travelScale : 0;
      table.current.position.x = tx;
      tableX.current = tx;
      screw.current.rotation.y = moving ? axis.screwAngle[i] * 0.25 : 0;
    } else if (table.current && moving) {
      // gentle machining feed when no axis trace is supplied
      const tx = Math.sin(clock.current * 0.5) * 0.22;
      table.current.position.x = tx;
      tableX.current = tx;
    }
    // telescopic way covers follow the table
    if (coverL.current && coverR.current) {
      const half = 0.75;
      const lenL = Math.max(0.05, 1.05 - half + tableX.current);
      const lenR = Math.max(0.05, 1.05 - half - tableX.current);
      coverL.current.scale.x = lenL;
      coverL.current.position.x = -1.05 + lenL / 2;
      coverR.current.scale.x = lenR;
      coverR.current.position.x = 1.05 - lenR / 2;
    }
    if (magazine.current && moving) magazine.current.rotation.x = Math.floor(clock.current / 6) * ((Math.PI * 2) / 16);
    if (head.current) {
      const amp = vibration * (mode === "motion" ? 0.006 : 0.0012);
      head.current.position.x = amp * Math.sin(clock.current * 97);
      head.current.position.z = amp * Math.cos(clock.current * 83);
    }
  });

  const ctx: Ctx = { mode, highlight, hover, thermal, faults, explode, pick, setHover, interactive: hero, xray };
  const bearingFault = faults.find((f) => f.componentId === "cnc-04-brg-front");

  // HMI: live data if provided, else derived from props
  const hmiDraw = (g: CanvasRenderingContext2D, w: number, h: number, t: number) => {
    const d = hmi?.() ?? { rpm: running ? rpm : 0, load: 38 + vibration * 30, vib: 0.06 + vibration * 0.3, temp: 34 + vibration * 14, alarm: status === "attention" || status === "stop" ? "SPINDLE VIBRATION HIGH" : null };
    const trace = d.trace ?? Array.from({ length: 64 }, (_, i) => Math.sin(i * 0.7 + t * 9) * (0.4 + d.vib * 3) + Math.sin(i * 2.3 + t * 21) * d.vib * 2);
    hmiFrame(
      g,
      w,
      h,
      "CNC-04  AUTO  O1047",
      [
        ["S  rpm", `${Math.round(d.rpm).toLocaleString("en-IN")}`],
        ["LOAD", `${d.load.toFixed(0)} %`, d.load > 80 ? "bad" : d.load > 60 ? "warn" : undefined],
        ["VIB g", d.vib.toFixed(3), d.vib > 0.2 ? "bad" : d.vib > 0.12 ? "warn" : undefined],
        ["BRG °C", d.temp.toFixed(1), d.temp > 60 ? "bad" : d.temp > 48 ? "warn" : undefined],
      ],
      trace,
      d.alarm ?? undefined,
    );
  };

  const beacon: BeaconState = status;

  return (
    <VCtx.Provider value={ctx}>
      <group>
        {/* ---------------- base and plinth ---------------- */}
        <Part componentId={hero ? "cnc-04-base" : undefined}>
          <B s={[2.2, 0.56, 1.9]} p={[0, 0.34, 0]} r={0.03} f="paintDark" id={hero ? "cnc-04-base" : undefined} />
          {/* chip trough lip */}
          <B s={[2.1, 0.06, 0.12]} p={[0, 0.64, 0.86]} r={0.01} f="steel" />
          {/* hazard stripe along the front toe */}
          {hazard && (
            <mesh position={[0, 0.12, 0.952]}>
              <planeGeometry args={[2.1, 0.08]} />
              <meshStandardMaterial map={hazard} roughness={0.6} />
            </mesh>
          )}
          {/* levelling feet */}
          {[
            [-1, -0.85],
            [1, -0.85],
            [-1, 0.85],
            [1, 0.85],
            [0, -0.85],
            [0, 0.85],
          ].map(([x, z]) => (
            <group key={`${x}${z}`} position={[x, 0.03, z]}>
              <mesh castShadow>
                <cylinderGeometry args={[0.055, 0.065, 0.03, 20]} />
                <Mat f="black" />
              </mesh>
              <mesh position={[0, 0.04, 0]}>
                <cylinderGeometry args={[0.018, 0.018, 0.06, 6]} />
                <Mat f="steel" />
              </mesh>
            </group>
          ))}
        </Part>

        {/* ---------------- enclosure (shell) ---------------- */}
        <Part explode={[-0.95, 0, 0]}>
          {/* left panel with louvres */}
          <B s={[0.05, 1.78, 1.95]} p={[-1.12, 1.53, 0]} f="paint" shell id={hero ? "cnc-04-enclosure" : undefined} />
          {hero && !xray &&
            Array.from({ length: 8 }, (_, i) => <B key={i} s={[0.015, 0.025, 0.5]} p={[-1.152, 2.1 - i * 0.05, -0.45]} rot={[0.5, 0, 0]} r={0.004} f="paintDark" />)}
        </Part>
        <Part explode={[0.95, 0, 0]}>
          <B s={[0.05, 1.78, 1.95]} p={[1.12, 1.53, 0]} f="paint" shell id={hero ? "cnc-04-enclosure" : undefined} />
          {/* side window */}
          <mesh position={[1.148, 1.6, 0.25]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[0.7, 0.55]} />
            <Mat f="glass" shell />
          </mesh>
        </Part>
        <Part explode={[0, 0.95, 0]}>
          <B s={[2.3, 0.08, 1.98]} p={[0, 2.46, 0]} r={0.02} f="paint" shell id={hero ? "cnc-04-enclosure" : undefined} />
          {/* work light under the roof */}
          <mesh position={[0, 2.405, 0.35]}>
            <boxGeometry args={[1.4, 0.015, 0.05]} />
            <meshStandardMaterial color="#ffffff" emissive="#fff3e0" emissiveIntensity={running ? 3 : 0.1} toneMapped={false} />
          </mesh>
          {hero && running && <pointLight position={[0, 2.2, 0.3]} intensity={1.4} distance={2.4} color="#fff0dc" />}
        </Part>
        <Part explode={[0, 0, -0.75]}>
          <B s={[2.2, 1.78, 0.04]} p={[0, 1.53, -0.96]} f="paint" shell />
        </Part>

        {/* front: fascia, doors, lower apron */}
        <Part explode={[0, 0, 0.95]}>
          <B s={[2.24, 0.34, 0.06]} p={[0, 2.25, 0.97]} f="paint" shell />
          <B s={[2.24, 0.1, 0.065]} p={[0, 2.12, 0.972]} r={0.004} f="accent" shell />
          {/* nameplate */}
          <B s={[0.36, 0.1, 0.01]} p={[-0.78, 2.28, 1.005]} r={0.003} f="alu" />
          {/* sliding doors */}
          {[-0.53, 0.53].map((x, k) => (
            <group key={k} position={[x, 1.44, 0.985]}>
              {/* frame */}
              <B s={[1.04, 0.1, 0.05]} p={[0, 0.61, 0]} f="paint" shell />
              <B s={[1.04, 0.16, 0.05]} p={[0, -0.6, 0]} f="paint" shell />
              <B s={[0.1, 1.3, 0.05]} p={[-0.47, 0, 0]} f="paint" shell />
              <B s={[0.1, 1.3, 0.05]} p={[0.47, 0, 0]} f="paint" shell />
              {/* glass with rubber gasket */}
              <mesh position={[0, 0.02, 0.0]}>
                <planeGeometry args={[0.86, 1.06]} />
                <Mat f="glass" shell />
              </mesh>
              {/* handle */}
              <group position={[k ? -0.4 : 0.4, 0, 0.06]}>
                <mesh castShadow>
                  <cylinderGeometry args={[0.014, 0.014, 0.46, 16]} />
                  <Mat f="chrome" />
                </mesh>
                {[-0.2, 0.2].map((y) => (
                  <mesh key={y} position={[0, y, -0.025]} rotation={[Math.PI / 2, 0, 0]}>
                    <cylinderGeometry args={[0.008, 0.008, 0.05, 10]} />
                    <Mat f="chrome" />
                  </mesh>
                ))}
              </group>
            </group>
          ))}
          <B s={[2.24, 0.12, 0.05]} p={[0, 0.7, 0.97]} f="paintDark" shell />
        </Part>

        {/* ---------------- column ---------------- */}
        <Part componentId={hero ? "cnc-04-column" : undefined} explode={[0, 0, -0.5]}>
          <B s={[0.74, 1.6, 0.56]} p={[0, 1.42, -0.6]} r={0.02} f="cast" id={hero ? "cnc-04-column" : undefined} />
          {/* rear ribs */}
          {[-0.25, 0, 0.25].map((x) => (
            <B key={x} s={[0.05, 1.5, 0.12]} p={[x, 1.42, -0.92]} r={0.008} f="cast" />
          ))}
          {/* Z guides and carriages */}
          {[-0.21, 0.21].map((x) => (
            <group key={x}>
              <B s={[0.045, 1.4, 0.035]} p={[x, 1.48, -0.305]} r={0.004} f="chrome" />
              <B s={[0.075, 0.12, 0.05]} p={[x, 1.76, -0.27]} r={0.006} f="steel" />
              <B s={[0.075, 0.12, 0.05]} p={[x, 1.6, -0.27]} r={0.006} f="steel" />
            </group>
          ))}
          {/* Z bellows above the head */}
          {hero &&
            Array.from({ length: 9 }, (_, i) => <B key={i} s={[0.5, 0.025, 0.05]} p={[0, 2.08 + i * 0.03, -0.28 + (i % 2) * 0.012]} r={0.004} f="black" />)}
        </Part>

        {/* ---------------- tool magazine (ATC) ---------------- */}
        {hero && (
          <Part explode={[-0.6, 0.2, 0]}>
            <group position={[-0.64, 1.78, -0.48]}>
              <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.36, 0.36, 0.07, 48]} />
                <Mat f="paintDark" />
              </mesh>
              <mesh rotation={[0, 0, Math.PI / 2]} position={[-0.045, 0, 0]}>
                <cylinderGeometry args={[0.09, 0.09, 0.04, 24]} />
                <Mat f="steel" />
              </mesh>
              <group ref={magazine}>
                {Array.from({ length: 16 }, (_, i) => {
                  const a = (i / 16) * Math.PI * 2;
                  return (
                    <group key={i} position={[0.06, Math.cos(a) * 0.3, Math.sin(a) * 0.3]} rotation={[a, 0, 0]}>
                      <mesh rotation={[0, 0, -Math.PI / 2]} position={[0.03, 0, 0]}>
                        <coneGeometry args={[0.03, 0.07, 16]} />
                        <Mat f="chrome" />
                      </mesh>
                      <mesh rotation={[0, 0, -Math.PI / 2]} position={[0.1, 0, 0]}>
                        <cylinderGeometry args={[0.011, 0.011, 0.08, 10]} />
                        <Mat f={i % 3 === 0 ? "tin" : "carbide"} />
                      </mesh>
                    </group>
                  );
                })}
              </group>
            </group>
          </Part>
        )}

        {/* ---------------- head, spindle motor, spindle, bearing, tool ---------------- */}
        <Part explode={[0, 0.6, 0.4]}>
          <group ref={head}>
            <B s={[0.52, 0.6, 0.56]} p={[0, 1.76, -0.08]} r={0.025} f="paint" id={hero ? "cnc-04-spindle" : undefined} />
            {hero && (
              <Bolts
                at={[
                  [-0.2, 1.98, 0.205],
                  [0.2, 1.98, 0.205],
                  [-0.2, 1.54, 0.205],
                  [0.2, 1.54, 0.205],
                ]}
                size={0.01}
              />
            )}
            <Part componentId="cnc-04-spindle-motor" explode={[0, 0.5, 0]}>
              <group position={[0, 2.25, -0.1]}>
                <mesh castShadow>
                  <cylinderGeometry args={[0.15, 0.15, 0.36, 40]} />
                  <Mat f="paintDark" componentId="cnc-04-spindle-motor" />
                </mesh>
                {hero &&
                  Array.from({ length: 20 }, (_, k) => {
                    const a = (k / 20) * Math.PI * 2;
                    return <B key={k} s={[0.03, 0.3, 0.008]} p={[Math.cos(a) * 0.162, 0, Math.sin(a) * 0.162]} rot={[0, -a, 0]} r={0.002} f="paintDark" />;
                  })}
                {/* fan cowl and terminal box */}
                <mesh position={[0, 0.21, 0]}>
                  <cylinderGeometry args={[0.13, 0.15, 0.06, 32]} />
                  <Mat f="black" />
                </mesh>
                <B s={[0.12, 0.1, 0.1]} p={[0.17, 0.05, 0]} r={0.008} f="paintDark" />
              </group>
              {hero && <Hose points={[[0.23, 2.3, -0.1], [0.5, 2.35, -0.3], [0.9, 2.2, -0.5], [1.3, 2.1, -0.5]]} r={0.014} />}
            </Part>
            <Part componentId="cnc-04-spindle" explode={[0, -0.15, 0]}>
              <mesh position={[0, 1.38, -0.02]} castShadow>
                <cylinderGeometry args={[0.108, 0.118, 0.36, 48]} />
                <Mat f="steel" componentId="cnc-04-spindle" />
              </mesh>
              {hero && <BoltCircle r={0.095} n={8} size={0.008} y={1.2} />}
            </Part>
            <Part componentId="cnc-04-brg-front" explode={[0, -0.32, 0]}>
              <mesh position={[0, 1.19, -0.02]} castShadow>
                <cylinderGeometry args={[0.132, 0.132, 0.07, 48]} />
                <Mat f="chrome" componentId="cnc-04-brg-front" />
              </mesh>
              {hero &&
                Array.from({ length: 18 }, (_, k) => {
                  const a = (k / 18) * Math.PI * 2;
                  return (
                    <mesh key={k} position={[Math.cos(a) * 0.095, 1.19, -0.02 + Math.sin(a) * 0.095]}>
                      <sphereGeometry args={[0.012, 12, 12]} />
                      <Mat f="chrome" componentId="cnc-04-brg-front" />
                    </mesh>
                  );
                })}
              {hero && <Sparks active={!!bearingFault && bearingFault.severity > 0.8 && running} position={[0, 1.17, 0.12]} rate={bearingFault ? bearingFault.severity : 0} />}
            </Part>
            {/* BT40 holder and a TiN-coated end mill */}
            <Part explode={[0, -0.55, 0]}>
              <group ref={spindle} position={[0, 1.08, -0.02]}>
                <mesh position={[0, 0.03, 0]} castShadow>
                  <cylinderGeometry args={[0.07, 0.07, 0.025, 32]} />
                  <Mat f="chrome" />
                </mesh>
                <mesh position={[0, 0.03, 0]}>
                  <torusGeometry args={[0.07, 0.006, 8, 32]} />
                  <Mat f="steel" />
                </mesh>
                <mesh position={[0, -0.04, 0]} castShadow>
                  <cylinderGeometry args={[0.045, 0.03, 0.11, 32]} />
                  <Mat f="chrome" />
                </mesh>
                <mesh position={[0, -0.13, 0]}>
                  <cylinderGeometry args={[0.016, 0.016, 0.08, 16]} />
                  <Mat f="carbide" />
                </mesh>
                {hero &&
                  [0, 1, 2, 3].map((k) => (
                    <Hose
                      key={k}
                      r={0.005}
                      segments={24}
                      material={M.brass()}
                      points={Array.from({ length: 6 }, (_, i) => {
                        const a = (k / 4) * Math.PI * 2 + i * 0.45;
                        return [Math.cos(a) * 0.014, -0.17 - i * 0.012, Math.sin(a) * 0.014] as [number, number, number];
                      })}
                    />
                  ))}
                {!hero && (
                  <mesh position={[0, -0.2, 0]}>
                    <cylinderGeometry args={[0.016, 0.016, 0.07, 10]} />
                    <Mat f="tin" />
                  </mesh>
                )}
              </group>
            </Part>
            {/* coolant nozzles */}
            {hero && (
              <group>
                <Hose points={[[0.12, 1.28, 0.1], [0.16, 1.15, 0.15], [0.09, 1.02, 0.1], [0.04, 0.98, 0.05]]} r={0.009} material={M.blue()} />
                <Hose points={[[-0.12, 1.28, 0.1], [-0.17, 1.15, 0.12], [-0.1, 1.02, 0.08], [-0.04, 0.98, 0.04]]} r={0.009} material={M.orange()} />
              </group>
            )}
            {/* sensors on the head */}
            {hero && (
              <>
                <Part componentId="cnc-04-vib-1" explode={[0.3, -0.3, 0]}>
                  <mesh position={[0.17, 1.24, 0.07]} castShadow>
                    <cylinderGeometry args={[0.022, 0.022, 0.05, 6]} />
                    <Mat f="brass" componentId="cnc-04-vib-1" />
                  </mesh>
                  <Hose points={[[0.19, 1.26, 0.07], [0.3, 1.32, 0.1], [0.55, 1.6, 0.0], [1.2, 1.35, -0.25]]} r={0.005} />
                </Part>
                <Part componentId="cnc-04-temp-1" explode={[-0.3, -0.3, 0]}>
                  <mesh position={[-0.145, 1.2, 0.05]} rotation={[0, 0, Math.PI / 2]}>
                    <cylinderGeometry args={[0.009, 0.009, 0.07, 10]} />
                    <Mat f="brass" componentId="cnc-04-temp-1" />
                  </mesh>
                </Part>
              </>
            )}
          </group>
        </Part>

        {/* ---------------- saddle and X guides ---------------- */}
        <Part componentId={hero ? "cnc-04-saddle" : undefined} explode={[0, 0.12, 0.25]}>
          <B s={[1.18, 0.13, 0.8]} p={[0, 0.76, 0.12]} r={0.015} f="cast" id={hero ? "cnc-04-saddle" : undefined} />
          {[-0.2, 0.2].map((z) => (
            <B key={z} s={[1.15, 0.032, 0.042]} p={[0, 0.84, 0.12 + z]} r={0.004} f="chrome" id={hero ? "cnc-04-x-rails" : undefined} />
          ))}
        </Part>

        {/* telescopic way covers either side of the table */}
        <mesh ref={coverL} position={[-0.75, 0.9, 0.12]} castShadow>
          <boxGeometry args={[1, 0.05, 0.6]} />
          <Mat f="steel" />
        </mesh>
        <mesh ref={coverR} position={[0.75, 0.9, 0.12]} castShadow>
          <boxGeometry args={[1, 0.05, 0.6]} />
          <Mat f="steel" />
        </mesh>

        {/* ---------------- X ball screw drive ---------------- */}
        <Part componentId="cnc-04-x-screw" explode={[0, 0.2, 0.55]}>
          <mesh ref={screw} position={[0, 0.858, 0.12]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.022, 0.022, 1.25, 32]} />
            <Mat f="chrome" componentId="cnc-04-x-screw" map={thread} />
          </mesh>
          {[-0.62, 0.62].map((x) => (
            <B key={x} s={[0.08, 0.1, 0.11]} p={[x, 0.858, 0.12]} r={0.008} f="paintDark" id="cnc-04-x-screw" />
          ))}
        </Part>
        <Part componentId="cnc-04-x-motor" explode={[0.55, 0.2, 0.55]}>
          <group position={[0.8, 0.858, 0.12]}>
            <B s={[0.13, 0.13, 0.13]} p={[-0.06, 0, 0]} r={0.008} f="black" id="cnc-04-x-motor" />
            <mesh position={[0.07, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.06, 0.06, 0.2, 32]} />
              <Mat f="black" componentId="cnc-04-x-motor" />
            </mesh>
            <mesh position={[0.18, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.045, 0.06, 0.03, 32]} />
              <Mat f="paintDark" />
            </mesh>
            <mesh position={[-0.15, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.032, 0.032, 0.06, 20]} />
              <Mat f="brass" componentId="cnc-04-x-motor" />
            </mesh>
          </group>
        </Part>

        {/* ---------------- table, nut, vise and workpiece ---------------- */}
        <Part explode={[0, 0.45, 0.25]}>
          <group ref={table}>
            <B s={[1.5, 0.075, 0.58]} p={[0, 0.935, 0.12]} r={0.008} f="cast" id={hero ? "cnc-04-table" : undefined} />
            {[-0.16, 0, 0.16].map((z) => (
              <mesh key={z} position={[0, 0.974, 0.12 + z]}>
                <boxGeometry args={[1.5, 0.004, 0.028]} />
                <meshStandardMaterial color="#141617" roughness={0.8} />
              </mesh>
            ))}
            <Part componentId="cnc-04-x-nut">
              <B s={[0.14, 0.085, 0.11]} p={[0, 0.87, 0.12]} r={0.008} f="brass" id="cnc-04-x-nut" />
            </Part>
            {/* vise */}
            <B s={[0.36, 0.07, 0.18]} p={[0.05, 1.01, 0.12]} r={0.006} f="steel" />
            <B s={[0.03, 0.08, 0.17]} p={[-0.11, 1.08, 0.12]} r={0.004} f="steel" />
            <B s={[0.03, 0.08, 0.17]} p={[0.2, 1.08, 0.12]} r={0.004} f="steel" />
            {/* aluminium workpiece with a machined pocket */}
            <B s={[0.26, 0.07, 0.15]} p={[0.045, 1.08, 0.12]} r={0.003} f="alu" />
            <mesh position={[0.045, 1.116, 0.12]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.15, 0.08]} />
              <meshStandardMaterial color="#7e8386" metalness={1} roughness={0.25} />
            </mesh>
          </group>
        </Part>
        {hero && (
          <group position={[0.1, 0.72, 0.6]}>
            <CableCarrier length={1.1} width={0.07} travel={tableX} radius={0.07} links={30} />
          </group>
        )}

        {/* ---------------- electrical cabinet ---------------- */}
        <Part componentId={hero ? "cnc-04-cabinet" : undefined} explode={[0.65, 0, 0]}>
          <B s={[0.56, 1.92, 0.62]} p={[1.46, 0.96, -0.45]} r={0.02} f="paint" id={hero ? "cnc-04-cabinet" : undefined} />
          <B s={[0.02, 1.7, 0.01]} p={[1.46, 0.98, -0.135]} r={0.002} f="paintDark" />
          <B s={[0.03, 0.14, 0.03]} p={[1.62, 1.1, -0.125]} r={0.006} f="black" />
          {hero &&
            Array.from({ length: 6 }, (_, i) => <B key={i} s={[0.3, 0.012, 0.012]} p={[1.46, 0.35 + i * 0.035, -0.13]} r={0.002} f="paintDark" />)}
          {/* warning label */}
          <mesh position={[1.36, 1.6, -0.137]}>
            <circleGeometry args={[0.04, 3]} />
            <meshStandardMaterial color="#e0b22a" />
          </mesh>
          {hero && (
            <Part componentId="cnc-04-ct-1">
              <mesh position={[1.2, 1.2, -0.3]} rotation={[0, Math.PI / 2, 0]}>
                <torusGeometry args={[0.045, 0.015, 12, 28]} />
                <Mat f="brass" componentId="cnc-04-ct-1" />
              </mesh>
              <mesh position={[1.2, 1.2, -0.3]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.01, 0.01, 0.6, 10]} />
                <Mat f="rubber" />
              </mesh>
            </Part>
          )}
        </Part>

        {/* ---------------- coolant tank, pump and chip conveyor ---------------- */}
        <Part componentId={hero ? "cnc-04-coolant" : undefined} explode={[-0.5, 0, -0.55]}>
          <B s={[0.82, 0.38, 0.44]} p={[-0.72, 0.2, -1.18]} r={0.015} f="accent" id={hero ? "cnc-04-coolant" : undefined} />
          <mesh position={[-0.52, 0.5, -1.18]} castShadow>
            <cylinderGeometry args={[0.07, 0.07, 0.24, 24]} />
            <Mat f="paintDark" />
          </mesh>
          {/* level sight glass */}
          <mesh position={[-0.98, 0.22, -0.955]}>
            <boxGeometry args={[0.03, 0.22, 0.01]} />
            <meshStandardMaterial color="#3a8fb0" emissive="#1b5b74" emissiveIntensity={0.4} transparent opacity={0.85} />
          </mesh>
        </Part>
        {hero && (
          <group position={[0.3, 0, -1.25]}>
            <mesh position={[0, 0.55, -0.2]} rotation={[0.55, 0, 0]} castShadow>
              <boxGeometry args={[0.42, 0.06, 1.0]} />
              <Mat f="paintDark" />
            </mesh>
            <B s={[0.5, 0.35, 0.45]} p={[0, 0.2, -0.82]} r={0.015} f="black" />
          </group>
        )}

        {/* ---------------- control pendant with live HMI ---------------- */}
        <Part explode={[0.6, 0, 0.6]}>
          <group position={[1.22, 0, 0.9]}>
            <mesh position={[0, 2.0, -0.12]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.025, 0.025, 0.36, 16]} />
              <Mat f="paintDark" />
            </mesh>
            <group position={[0.03, 1.62, 0.14]} rotation={[-0.12, -0.38, 0]}>
              <B s={[0.5, 0.62, 0.09]} p={[0, 0, 0]} r={0.02} f="paintDark" />
              {hero ? (
                <LiveScreen size={[0.36, 0.24]} position={[0, 0.12, 0.047]} draw={hmiDraw} hz={8} emissive={1.1} res={[384, 256]} />
              ) : (
                <mesh position={[0, 0.12, 0.047]}>
                  <planeGeometry args={[0.36, 0.24]} />
                  <meshStandardMaterial color="#0f2a2e" emissive="#2f7f86" emissiveIntensity={0.8} />
                </mesh>
              )}
              {hero && (
                <>
                  {Array.from({ length: 24 }, (_, i) => (
                    <B key={i} s={[0.028, 0.022, 0.012]} p={[-0.17 + (i % 8) * 0.043, -0.1 - Math.floor(i / 8) * 0.032, 0.05]} r={0.003} f={i % 8 === 7 ? "accent" : "black"} />
                  ))}
                  {/* emergency stop */}
                  <mesh position={[0.18, -0.24, 0.07]} rotation={[Math.PI / 2, 0, 0]}>
                    <cylinderGeometry args={[0.032, 0.026, 0.035, 24]} />
                    <meshStandardMaterial color="#c4281b" roughness={0.35} />
                  </mesh>
                  <mesh position={[0.18, -0.24, 0.05]}>
                    <circleGeometry args={[0.045, 24]} />
                    <meshStandardMaterial color="#e0b22a" />
                  </mesh>
                  {/* cycle start */}
                  <mesh position={[-0.16, -0.24, 0.058]} rotation={[Math.PI / 2, 0, 0]}>
                    <cylinderGeometry args={[0.016, 0.016, 0.014, 20]} />
                    <meshStandardMaterial color="#35d06a" emissive="#35d06a" emissiveIntensity={running ? 2.5 : 0.1} toneMapped={!running} />
                  </mesh>
                  {/* feed override knob */}
                  <mesh position={[0.02, -0.24, 0.06]} rotation={[Math.PI / 2, 0, 0]}>
                    <cylinderGeometry args={[0.028, 0.03, 0.025, 24]} />
                    <Mat f="black" />
                  </mesh>
                </>
              )}
            </group>
          </group>
        </Part>

        {/* ---------------- stack light ---------------- */}
        <StackLight state={beacon} position={[0.95, 2.72, -0.75]} />
      </group>
    </VCtx.Provider>
  );
}

export { PAL };
