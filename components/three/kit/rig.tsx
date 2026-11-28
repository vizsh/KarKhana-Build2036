"use client";

import { createContext, useContext, useRef, type ReactNode } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { RoundedBox, Edges } from "@react-three/drei";
import * as THREE from "three";
import { thermalColor } from "../materials";

/*
  Shared rig for twin models: a context with view mode, highlight, thermal map and faults,
  plus Mat (physical material reacting to all of them), Part (selectable, explodes outward)
  and B (rounded box with a finish). The VMC predates this and keeps its own copy.
*/

export type ViewMode = "exterior" | "cutaway" | "exploded" | "motion" | "sensors" | "thermal";
export type FaultMark = { componentId: string; severity: number };

export type ModelProps = {
  detail?: "hero" | "low";
  mode?: ViewMode;
  highlight?: string | null;
  hover?: string | null;
  thermal?: Record<string, number>;
  faults?: FaultMark[];
  status?: "ok" | "inspect" | "attention" | "stop" | "scheduled" | "idle";
  running?: boolean;
  speed?: number;
  vis?: Record<string, number>;
  pick?: (id: string) => void;
  setHover?: (id: string | null) => void;
  hmi?: () => { title: string; lines: [string, string, string?][]; alarm?: string | null };
};

type Ctx = {
  mode: ViewMode;
  highlight: string | null;
  hover: string | null;
  thermal: Record<string, number>;
  faults: FaultMark[];
  explode: React.MutableRefObject<number>;
  pick?: (id: string) => void;
  setHover?: (id: string | null) => void;
  interactive: boolean;
  xray: boolean;
};

const RCtx = createContext<Ctx | null>(null);
export const useRig = () => useContext(RCtx)!;

export function Rig({ p, children }: { p: ModelProps; children: ReactNode }) {
  const explode = useRef(0);
  const mode = p.mode ?? "exterior";
  useFrame((_, dt) => {
    const target = mode === "exploded" ? 1 : 0;
    explode.current += (target - explode.current) * Math.min(1, dt * 4.5);
  });
  const ctx: Ctx = {
    mode,
    highlight: p.highlight ?? null,
    hover: p.hover ?? null,
    thermal: p.thermal ?? {},
    faults: p.faults ?? [],
    explode,
    pick: p.pick,
    setHover: p.setHover,
    interactive: (p.detail ?? "hero") === "hero",
    xray: mode === "cutaway" || mode === "sensors" || mode === "thermal" || mode === "motion",
  };
  return <RCtx.Provider value={ctx}>{children}</RCtx.Provider>;
}

export type Finish = "paint" | "paintDark" | "steel" | "chrome" | "cast" | "black" | "rubber" | "brass" | "glass" | "accent" | "alu" | "blue" | "yellow" | "orange" | "copper" | "pvglass";

export const FINISH: Record<Finish, { color: string; metal: number; rough: number; clear?: number }> = {
  paint: { color: "#d8d5cb", metal: 0.05, rough: 0.42, clear: 0.6 },
  paintDark: { color: "#2c3134", metal: 0.15, rough: 0.5, clear: 0.35 },
  accent: { color: "#3e6a5a", metal: 0.1, rough: 0.45, clear: 0.5 },
  blue: { color: "#2d5a86", metal: 0.1, rough: 0.42, clear: 0.6 },
  yellow: { color: "#e0b22a", metal: 0.05, rough: 0.45, clear: 0.5 },
  orange: { color: "#d4682c", metal: 0.05, rough: 0.45, clear: 0.5 },
  steel: { color: "#b6bbbe", metal: 1, rough: 0.3 },
  chrome: { color: "#e4e7e9", metal: 1, rough: 0.1 },
  cast: { color: "#43484b", metal: 0.55, rough: 0.62 },
  black: { color: "#16181a", metal: 0.25, rough: 0.55 },
  rubber: { color: "#101112", metal: 0, rough: 0.92 },
  brass: { color: "#c49d64", metal: 1, rough: 0.3 },
  copper: { color: "#c77a4a", metal: 1, rough: 0.35 },
  glass: { color: "#7b9196", metal: 0, rough: 0.04 },
  pvglass: { color: "#ffffff", metal: 0.1, rough: 0.12, clear: 1 },
  alu: { color: "#c9ccce", metal: 1, rough: 0.38 },
};

export function Mat({ f, id, shell, map, color, emissive, emissiveIntensity = 0, roughAdd = 0 }: { f: Finish; id?: string; shell?: boolean; map?: THREE.Texture | null; color?: string; emissive?: string; emissiveIntensity?: number; roughAdd?: number }) {
  const { mode, highlight, hover, thermal, faults, xray } = useRig();
  const ref = useRef<THREE.MeshPhysicalMaterial>(null);
  const spec = FINISH[f];
  const thermalOn = mode === "thermal";
  const isHi = !!id && (highlight === id || hover === id);
  const t = id ? thermal[id] : undefined;
  const fault = id ? faults.find((x) => x.componentId === id) : undefined;
  const col = thermalOn ? (t !== undefined ? thermalColor(t) : new THREE.Color("#2a3033")) : new THREE.Color(color ?? spec.color);
  const glass = f === "glass";
  const cut = shell && xray;
  const opacity = glass ? (cut ? 0.04 : 0.22) : cut ? 0.05 : 1;
  const heat = t !== undefined && t > 60 ? Math.min(1, (t - 60) / 35) : 0;

  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    if (fault && fault.severity > 0.05) {
      const p = 0.5 + 0.5 * Math.sin(clock.elapsedTime * (3 + fault.severity * 6));
      m.emissive.set(fault.severity > 0.7 ? "#ff3b1f" : "#ff8a2a");
      m.emissiveIntensity = (0.35 + fault.severity * 2.2) * (0.55 + 0.45 * p);
    } else if (isHi) {
      m.emissive.set("#9fe3d4");
      m.emissiveIntensity = 0.45;
    } else if (heat > 0 && !thermalOn) {
      m.emissive.set("#ff6a1f");
      m.emissiveIntensity = heat * 1.6;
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
      roughness={thermalOn ? 0.8 : Math.min(1, spec.rough + roughAdd)}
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

export function XEdges() {
  const { xray } = useRig();
  if (!xray) return null;
  return <Edges threshold={20} color="#7fd6c4" />;
}

export function Part({ children, id, explode = [0, 0, 0], position = [0, 0, 0], rotation }: { children: ReactNode; id?: string; explode?: [number, number, number]; position?: [number, number, number]; rotation?: [number, number, number] }) {
  const ref = useRef<THREE.Group>(null);
  const { explode: ex, pick, setHover, interactive } = useRig();
  useFrame(() => {
    if (!ref.current) return;
    const f = ex.current;
    ref.current.position.set(position[0] + explode[0] * f, position[1] + explode[1] * f, position[2] + explode[2] * f);
  });
  const handlers =
    interactive && id
      ? {
          onClick: (e: ThreeEvent<MouseEvent>) => {
            e.stopPropagation();
            pick?.(id);
          },
          onPointerOver: (e: ThreeEvent<PointerEvent>) => {
            e.stopPropagation();
            setHover?.(id);
            document.body.style.cursor = "pointer";
          },
          onPointerOut: () => {
            setHover?.(null);
            document.body.style.cursor = "";
          },
        }
      : {};
  return (
    <group ref={ref} position={position} rotation={rotation} {...handlers}>
      {children}
    </group>
  );
}

export function B({ s, p, r = 0.01, f, id, shell, rot, map, color }: { s: [number, number, number]; p: [number, number, number]; r?: number; f: Finish; id?: string; shell?: boolean; rot?: [number, number, number]; map?: THREE.Texture | null; color?: string }) {
  return (
    <RoundedBox args={s} radius={Math.min(r, Math.min(...s) / 2.2)} smoothness={2} position={p} rotation={rot} castShadow={!shell} receiveShadow>
      <Mat f={f} id={id} shell={shell} map={map} color={color} />
      {shell && <XEdges />}
    </RoundedBox>
  );
}

/** Cylinder helper along an axis. */
export function Cyl({ r, h, p, axis = "y", f, id, r2, seg = 32, shell }: { r: number; h: number; p: [number, number, number]; axis?: "x" | "y" | "z"; f: Finish; id?: string; r2?: number; seg?: number; shell?: boolean }) {
  const rot: [number, number, number] = axis === "x" ? [0, 0, Math.PI / 2] : axis === "z" ? [Math.PI / 2, 0, 0] : [0, 0, 0];
  return (
    <mesh position={p} rotation={rot} castShadow={!shell} receiveShadow>
      <cylinderGeometry args={[r2 ?? r, r, h, seg]} />
      <Mat f={f} id={id} shell={shell} />
      {shell && <XEdges />}
    </mesh>
  );
}
