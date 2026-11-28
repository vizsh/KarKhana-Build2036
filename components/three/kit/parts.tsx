"use client";

/* eslint-disable react-hooks/immutability -- three.js buffers, textures and instance matrices are mutated inside useFrame by design; they are GPU-side objects, not React state. */

import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import * as THREE from "three";

/* ---------------------------------------------------------------
   Shared materials. Physical materials so the HDRI gives real
   reflections: clear-coated machine paint, brushed and polished
   steel, rubber, smoked glass.
---------------------------------------------------------------- */

const cache = new Map<string, THREE.Material>();
function mat<T extends THREE.Material>(key: string, make: () => T): T {
  let m = cache.get(key) as T | undefined;
  if (!m) {
    m = make();
    cache.set(key, m);
  }
  return m;
}

export const M = {
  paint: (color = "#d9d6cc") => mat(`paint:${color}`, () => new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, metalness: 0.05, clearcoat: 0.6, clearcoatRoughness: 0.25 })),
  paintDark: (color = "#2b3033") => mat(`paintd:${color}`, () => new THREE.MeshPhysicalMaterial({ color, roughness: 0.55, metalness: 0.15, clearcoat: 0.3, clearcoatRoughness: 0.4 })),
  steel: () => mat("steel", () => new THREE.MeshPhysicalMaterial({ color: "#b9bec1", roughness: 0.32, metalness: 1, anisotropy: 0.6 })),
  chrome: () => mat("chrome", () => new THREE.MeshPhysicalMaterial({ color: "#e6e9eb", roughness: 0.08, metalness: 1 })),
  castIron: () => mat("cast", () => new THREE.MeshStandardMaterial({ color: "#3d4245", roughness: 0.7, metalness: 0.55 })),
  black: () => mat("black", () => new THREE.MeshStandardMaterial({ color: "#151719", roughness: 0.6, metalness: 0.2 })),
  rubber: () => mat("rubber", () => new THREE.MeshStandardMaterial({ color: "#111213", roughness: 0.92, metalness: 0 })),
  brass: () => mat("brass", () => new THREE.MeshPhysicalMaterial({ color: "#c8a46a", roughness: 0.3, metalness: 1 })),
  copper: () => mat("copper", () => new THREE.MeshPhysicalMaterial({ color: "#c77a4a", roughness: 0.35, metalness: 1 })),
  glass: () =>
    mat("glass", () => new THREE.MeshPhysicalMaterial({ color: "#6b8186", roughness: 0.05, metalness: 0, transparent: true, opacity: 0.28, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide })),
  yellow: () => mat("yellow", () => new THREE.MeshPhysicalMaterial({ color: "#e0b22a", roughness: 0.45, clearcoat: 0.4 })),
  blue: () => mat("blue", () => new THREE.MeshPhysicalMaterial({ color: "#2f5d8a", roughness: 0.4, clearcoat: 0.5 })),
  green: () => mat("greenpaint", () => new THREE.MeshPhysicalMaterial({ color: "#3d6b58", roughness: 0.45, clearcoat: 0.5 })),
  orange: () => mat("orange", () => new THREE.MeshPhysicalMaterial({ color: "#d4682c", roughness: 0.45, clearcoat: 0.5 })),
};

/* ---------------------------------------------------------------
   Fasteners: instanced hex-head bolts.
---------------------------------------------------------------- */

const hexGeo = typeof window !== "undefined" ? new THREE.CylinderGeometry(1, 1, 0.6, 6) : null;

/** Bolts at the given local positions, all with the same normal (default +z). */
export function Bolts({ at, size = 0.012, normal = "z" }: { at: [number, number, number][]; size?: number; normal?: "x" | "y" | "z" | "-x" | "-y" | "-z" }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new THREE.Object3D();
    const rot: Record<string, [number, number, number]> = { x: [0, 0, -Math.PI / 2], "-x": [0, 0, Math.PI / 2], y: [0, 0, 0], "-y": [Math.PI, 0, 0], z: [Math.PI / 2, 0, 0], "-z": [-Math.PI / 2, 0, 0] };
    at.forEach((p, i) => {
      o.position.set(...p);
      o.rotation.set(...rot[normal]);
      o.scale.setScalar(size);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  }, [at, size, normal]);
  if (!hexGeo) return null;
  return <instancedMesh ref={ref} args={[hexGeo, M.steel(), at.length]} castShadow />;
}

/** Bolts around a circle (flanges, bearing caps). */
export function BoltCircle({ r, n, size = 0.01, y = 0, normal = "y" as const }: { r: number; n: number; size?: number; y?: number; normal?: "y" | "z" }) {
  const at = useMemo(() => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return (normal === "y" ? [Math.cos(a) * r, y, Math.sin(a) * r] : [Math.cos(a) * r, Math.sin(a) * r, y]) as [number, number, number];
  }), [r, n, y, normal]);
  return <Bolts at={at} size={size} normal={normal} />;
}

/* ---------------------------------------------------------------
   Panels: bevelled sheet-metal panel with a seam line and bolts.
---------------------------------------------------------------- */

export function Panel({
  size,
  position,
  rotation,
  material,
  radius = 0.012,
  bolts = true,
  componentId,
  children,
}: {
  size: [number, number, number];
  position?: [number, number, number];
  rotation?: [number, number, number];
  material: THREE.Material;
  radius?: number;
  bolts?: boolean;
  componentId?: string;
  children?: ReactNode;
}) {
  const [w, h, d] = size;
  const inset = Math.min(w, h) * 0.06 + 0.02;
  const boltPts = useMemo<[number, number, number][]>(
    () => [
      [-w / 2 + inset, h / 2 - inset, d / 2 + 0.002],
      [w / 2 - inset, h / 2 - inset, d / 2 + 0.002],
      [-w / 2 + inset, -h / 2 + inset, d / 2 + 0.002],
      [w / 2 - inset, -h / 2 + inset, d / 2 + 0.002],
    ],
    [w, h, d, inset],
  );
  return (
    <group position={position} rotation={rotation} userData={{ componentId }}>
      <RoundedBox args={size} radius={Math.min(radius, d / 2.1)} smoothness={3} material={material} castShadow receiveShadow />
      {bolts && w > 0.12 && h > 0.12 && <Bolts at={boltPts} size={0.008} />}
      {children}
    </group>
  );
}

/* ---------------------------------------------------------------
   Cable carrier (drag chain) that follows a moving end.
   Links are instanced along a U-loop between a fixed and a moving end.
---------------------------------------------------------------- */

export function CableCarrier({ length = 1.2, width = 0.08, travel, radius = 0.09, links = 34 }: { length?: number; width?: number; travel: React.RefObject<number>; radius?: number; links?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => new THREE.BoxGeometry(0.034, 0.03, width), [width]);
  const o = useMemo(() => new THREE.Object3D(), []);
  useFrame(() => {
    const m = ref.current;
    if (!m) return;
    const x = travel.current ?? 0; // moving end x (m), fixed end at -length/2 bottom
    // lower run from fixed end to the loop, upper run from loop back to the moving end
    const fixed = -length / 2;
    const loopX = (fixed + x) / 2 + length * 0.25;
    const pathLen = loopX - fixed + Math.PI * radius + (loopX - x);
    for (let i = 0; i < links; i++) {
      const s = (i / (links - 1)) * pathLen;
      let px: number;
      let py: number;
      let a: number;
      const lower = loopX - fixed;
      if (s < lower) {
        px = fixed + s;
        py = 0;
        a = 0;
      } else if (s < lower + Math.PI * radius) {
        const th = (s - lower) / radius;
        px = loopX + Math.sin(th) * radius;
        py = radius - Math.cos(th) * radius;
        a = th;
      } else {
        px = loopX - (s - lower - Math.PI * radius);
        py = 2 * radius;
        a = Math.PI;
      }
      o.position.set(px, py, 0);
      o.rotation.set(0, 0, a);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geo, M.black(), links]} castShadow />;
}

/* ---------------------------------------------------------------
   Hose / cable along a smooth path.
---------------------------------------------------------------- */

export function Hose({ points, r = 0.012, material, segments = 48 }: { points: [number, number, number][]; r?: number; material?: THREE.Material; segments?: number }) {
  const geo = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), segments, r, 10, false), [points, r, segments]);
  return <mesh geometry={geo} material={material ?? M.rubber()} castShadow />;
}

/* ---------------------------------------------------------------
   Stack light (andon beacon) with real emissive output for bloom.
---------------------------------------------------------------- */

export type BeaconState = "ok" | "inspect" | "attention" | "stop" | "scheduled" | "idle";
const BEACON: Record<BeaconState, [boolean, boolean, boolean]> = {
  ok: [false, false, true],
  inspect: [false, true, false],
  attention: [false, true, false],
  stop: [true, false, false],
  scheduled: [false, true, true],
  idle: [false, false, false],
};

export function StackLight({ state, position, height = 0.32 }: { state: BeaconState; position: [number, number, number]; height?: number }) {
  const segs: [string, number][] = [
    ["#ff3b2f", 0],
    ["#ffb21e", 1],
    ["#35d06a", 2],
  ];
  const on = BEACON[state];
  const mats = useRef<THREE.MeshStandardMaterial[]>([]);
  useFrame(({ clock }) => {
    const pulse = 0.65 + 0.35 * Math.sin(clock.elapsedTime * (state === "stop" ? 9 : 4));
    mats.current.forEach((m, i) => {
      if (!m) return;
      const lit = on[i];
      const blink = (state === "attention" || state === "stop") && i !== 2;
      m.emissiveIntensity = lit ? (blink ? 4 * pulse : 3) : 0.02;
    });
  });
  const segH = height * 0.22;
  return (
    <group position={position}>
      <mesh position={[0, segH * 1.5 + 0.02, 0]} castShadow material={M.black()}>
        <cylinderGeometry args={[0.035, 0.035, 0.02, 20]} />
      </mesh>
      {segs.map(([c, i]) => (
        <mesh key={c} position={[0, segH * (2 - i) - segH * 0.5 + 0.0, 0]}>
          <cylinderGeometry args={[0.032, 0.032, segH * 0.92, 24]} />
          <meshStandardMaterial ref={(m) => void (mats.current[i] = m!)} color={c} emissive={c} emissiveIntensity={0.02} transparent opacity={0.92} roughness={0.25} />
        </mesh>
      ))}
      <mesh position={[0, -segH * 1.1, 0]} material={M.steel()}>
        <cylinderGeometry args={[0.012, 0.012, height * 0.5, 10]} />
      </mesh>
    </group>
  );
}

/* ---------------------------------------------------------------
   Live screen: a canvas texture redrawn a few times a second.
   draw() receives the 2D context; keep it cheap.
---------------------------------------------------------------- */

export function LiveScreen({
  size,
  position,
  rotation,
  draw,
  hz = 6,
  emissive = 1.4,
  res = [384, 256],
}: {
  size: [number, number];
  position?: [number, number, number];
  rotation?: [number, number, number];
  draw: (g: CanvasRenderingContext2D, w: number, h: number, t: number) => void;
  hz?: number;
  emissive?: number;
  res?: [number, number];
}) {
  const tex = useMemo(() => {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas");
    c.width = res[0];
    c.height = res[1];
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [res]);
  const last = useRef(-1);
  useFrame(({ clock }) => {
    if (!tex) return;
    const t = clock.elapsedTime;
    if (t - last.current < 1 / hz) return;
    last.current = t;
    const c = tex.image as HTMLCanvasElement;
    const g = c.getContext("2d")!;
    draw(g, c.width, c.height, t);
    tex.needsUpdate = true;
  });
  if (!tex) return null;
  return (
    <mesh position={position} rotation={rotation}>
      <planeGeometry args={size} />
      <meshStandardMaterial map={tex} emissiveMap={tex} emissive="#ffffff" emissiveIntensity={emissive} toneMapped={false} roughness={0.2} />
    </mesh>
  );
}

/** Draws a terminal-style HMI frame. Shared by machine pendants. */
export function hmiFrame(g: CanvasRenderingContext2D, w: number, h: number, title: string, lines: [string, string, string?][], trace?: number[], alarm?: string) {
  g.fillStyle = "#0b1316";
  g.fillRect(0, 0, w, h);
  g.fillStyle = alarm ? "#7a1f16" : "#16323a";
  g.fillRect(0, 0, w, 30);
  g.fillStyle = "#e6f1f2";
  g.font = "600 17px sans-serif";
  g.fillText(alarm ?? title, 10, 21);
  g.font = "15px monospace";
  lines.forEach(([k, v, tone], i) => {
    g.fillStyle = "#7d9aa0";
    g.fillText(k, 10, 56 + i * 22);
    g.fillStyle = tone === "warn" ? "#ffb21e" : tone === "bad" ? "#ff5a47" : "#bff3e6";
    g.fillText(v, w * 0.52, 56 + i * 22);
  });
  if (trace && trace.length > 1) {
    const y0 = h - 16;
    const ah = h * 0.28;
    g.strokeStyle = "#1e3a40";
    g.strokeRect(10, y0 - ah, w - 20, ah);
    g.strokeStyle = "#5ee3c1";
    g.lineWidth = 1.5;
    g.beginPath();
    const mx = Math.max(1e-6, ...trace.map(Math.abs));
    trace.forEach((v, i) => {
      const x = 10 + (i / (trace.length - 1)) * (w - 20);
      const y = y0 - ah / 2 - (v / mx) * (ah / 2 - 3);
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    });
    g.stroke();
  }
}

/* ---------------------------------------------------------------
   Status halo on the floor under a machine: an additive ring.
---------------------------------------------------------------- */

const HALO: Record<BeaconState, string> = { ok: "#3fbf72", inspect: "#ffb21e", attention: "#ff8a3a", stop: "#ff3b2f", scheduled: "#7fb2ff", idle: "#5a6163" };

export function StatusHalo({ state, w, d, position = [0, 0.004, 0] }: { state: BeaconState; w: number; d: number; position?: [number, number, number] }) {
  const m = useRef<THREE.MeshBasicMaterial>(null);
  const tex = useMemo(() => {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d")!;
    const grd = g.createRadialGradient(128, 128, 40, 128, 128, 128);
    grd.addColorStop(0, "rgba(255,255,255,0)");
    grd.addColorStop(0.62, "rgba(255,255,255,0.0)");
    grd.addColorStop(0.8, "rgba(255,255,255,0.55)");
    grd.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  }, []);
  useFrame(({ clock }) => {
    if (!m.current) return;
    const urgent = state === "attention" || state === "stop" || state === "inspect";
    m.current.opacity = urgent ? 0.55 + 0.35 * Math.sin(clock.elapsedTime * 3) : 0.35;
  });
  if (!tex) return null;
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={position}>
      <planeGeometry args={[w, d]} />
      <meshBasicMaterial ref={m} map={tex} color={HALO[state]} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
    </mesh>
  );
}

/* ---------------------------------------------------------------
   Sparks: short-lived additive particles for severe faults.
---------------------------------------------------------------- */

export function Sparks({ active, position, rate = 1 }: { active: boolean; position: [number, number, number]; rate?: number }) {
  const N = 90;
  const ref = useRef<THREE.Points>(null);
  const state = useMemo(() => ({ p: new Float32Array(N * 3), v: new Float32Array(N * 3), life: new Float32Array(N), seed: 1 }), []);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(state.p, 3));
    return g;
  }, [state]);
  useFrame((_, dt) => {
    const s = state;
    const rnd = () => ((s.seed = (s.seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < N; i++) {
      if (s.life[i] <= 0) {
        if (active && rnd() < 0.08 * rate) {
          s.life[i] = 0.25 + rnd() * 0.45;
          s.p[i * 3] = s.p[i * 3 + 1] = s.p[i * 3 + 2] = 0;
          const a = rnd() * Math.PI * 2;
          const sp = 0.6 + rnd() * 1.6;
          s.v[i * 3] = Math.cos(a) * sp;
          s.v[i * 3 + 1] = 0.4 + rnd() * 1.4;
          s.v[i * 3 + 2] = Math.sin(a) * sp;
        } else {
          s.p[i * 3 + 1] = -999;
          continue;
        }
      }
      s.life[i] -= dt;
      s.v[i * 3 + 1] -= 9.8 * dt;
      s.p[i * 3] += s.v[i * 3] * dt;
      s.p[i * 3 + 1] += s.v[i * 3 + 1] * dt;
      s.p[i * 3 + 2] += s.v[i * 3 + 2] * dt;
    }
    geo.attributes.position.needsUpdate = true;
  });
  return (
    <points ref={ref} geometry={geo} position={position} frustumCulled={false}>
      <pointsMaterial size={0.012} color="#ffc47a" transparent opacity={0.95} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </points>
  );
}

/* ---------------------------------------------------------------
   Floating dust in a light shaft: instanced points drifting.
---------------------------------------------------------------- */

export function Dust({ count = 400, box = [8, 4, 8], center = [0, 2, 0] }: { count?: number; box?: [number, number, number]; center?: [number, number, number] }) {
  const ref = useRef<THREE.Points>(null);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const p = new Float32Array(count * 3);
    let s = 3;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < count; i++) {
      p[i * 3] = (r() - 0.5) * box[0];
      p[i * 3 + 1] = (r() - 0.5) * box[1];
      p[i * 3 + 2] = (r() - 0.5) * box[2];
    }
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    return g;
  }, [count, box]);
  useFrame(({ clock }) => {
    if (ref.current) {
      ref.current.rotation.y = clock.elapsedTime * 0.01;
      ref.current.position.y = center[1] + Math.sin(clock.elapsedTime * 0.2) * 0.05;
    }
  });
  return (
    <points ref={ref} geometry={geo} position={center}>
      <pointsMaterial size={0.012} color="#fff2dc" transparent opacity={0.35} depthWrite={false} sizeAttenuation />
    </points>
  );
}
