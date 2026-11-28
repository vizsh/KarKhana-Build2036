"use client";

/* eslint-disable react-hooks/immutability -- the camera and scratch vectors are mutated inside useFrame by design. */

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { KitCanvas } from "@/components/three/kit/KitCanvas";
import { Stage } from "@/components/three/kit/Stage";
import { Dust } from "@/components/three/kit/parts";
import { VMC } from "@/components/three/VMC";
import type { InspectMode } from "@/lib/store";
import type { AxisTrace } from "@/lib/engine/sim";

/** Scroll progress of the pinned hero (0..1), written by GSAP, read every frame. */
export const hero = { p: 0, px: 0, py: 0 };

type Key = { at: number; pos: [number, number, number]; look: [number, number, number] };
const KEYS: Key[] = [
  { at: 0, pos: [6.2, 3.4, 7.4], look: [0.25, 2.75, 0] },
  { at: 0.2, pos: [5.0, 2.5, 5.6], look: [0.2, 1.45, 0] },
  { at: 0.38, pos: [2.5, 1.95, 3.0], look: [0.15, 1.3, 0] },
  { at: 0.58, pos: [1.1, 1.42, 1.55], look: [0, 1.2, 0] },
  { at: 0.74, pos: [1.6, 1.7, 2.2], look: [0, 1.25, 0] },
  { at: 1, pos: [5.4, 3.6, 6.2], look: [0, 1.45, 0] },
];
const ease = (t: number) => t * t * (3 - 2 * t);

export function heroStage(p: number): { mode: InspectMode; severity: number } {
  if (p < 0.3) return { mode: "exterior", severity: 0 };
  if (p < 0.76) return { mode: "cutaway", severity: Math.max(0, Math.min(0.95, (p - 0.42) / 0.2)) };
  return { mode: "exploded", severity: 0.95 };
}

function Rig({ reduce }: { reduce: boolean }) {
  const { camera, size } = useThree();
  const v = useRef({ pos: new THREE.Vector3(), look: new THREE.Vector3(), cur: new THREE.Vector3(0.25, 2.75, 0), a: new THREE.Vector3(), b: new THREE.Vector3() });
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    cam.fov = size.width < 700 ? 44 : 32;
    cam.updateProjectionMatrix();
  }, [camera, size.width]);
  useFrame((state, dt) => {
    const { pos, look, cur, a, b } = v.current;
    const p = Math.max(0, Math.min(1, hero.p));
    let i = 0;
    while (i < KEYS.length - 2 && p > KEYS[i + 1].at) i++;
    const f = ease((p - KEYS[i].at) / (KEYS[i + 1].at - KEYS[i].at));
    pos.copy(a.set(...KEYS[i].pos)).lerp(b.set(...KEYS[i + 1].pos), f);
    look.copy(a.set(...KEYS[i].look)).lerp(b.set(...KEYS[i + 1].look), f);
    if (!reduce) {
      const t = state.clock.elapsedTime;
      pos.x += Math.sin(t * 0.11) * 0.1 + hero.px * 0.22;
      pos.y += Math.sin(t * 0.15) * 0.04 - hero.py * 0.1;
    }
    const k = reduce ? 1 : Math.min(1, dt * 3);
    camera.position.lerp(pos, k);
    cur.lerp(look, k);
    camera.lookAt(cur);
  });
  return null;
}

export function HeroScene({ mode, severity, axis, reduce }: { mode: InspectMode; severity: number; axis: AxisTrace; reduce: boolean }) {
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      hero.px = e.clientX / window.innerWidth - 0.5;
      hero.py = e.clientY / window.innerHeight - 0.5;
    };
    window.addEventListener("pointermove", onMove);
    return () => window.removeEventListener("pointermove", onMove);
  }, []);
  const faults = useMemo(() => (severity > 0.02 ? [{ componentId: "cnc-04-brg-front", severity }] : []), [severity]);
  const thermal = useMemo(() => ({ "cnc-04-brg-front": 38 + severity * 30, "cnc-04-spindle": 34 + severity * 10, "cnc-04-spindle-motor": 44, "cnc-04-cabinet": 35, "cnc-04-column": 28 }), [severity]);
  const status = severity > 0.75 ? "attention" : severity > 0.2 ? "inspect" : "ok";
  return (
    <KitCanvas background="#0b0d0e" bloom={0.75} camera={{ position: KEYS[0].pos, fov: 32, near: 0.05, far: 80 }} ariaLabel="CNC-04, a vertical machining centre, rendered in 3D">
      <fog attach="fog" args={["#0b0d0e", 9, 24]} />
      <Stage size={14} keyPos={[3.5, 7.5, 4]} />
      {/* overhead work lamp pool */}
      <spotLight position={[0.4, 6.5, 1.2]} angle={0.42} penumbra={0.85} intensity={60} distance={14} color="#ffe6c4" castShadow={false} />
      <Dust count={500} box={[7, 4, 6]} center={[0, 2.2, 0.6]} />
      <VMC detail="hero" mode={mode} thermal={thermal} faults={faults} axis={axis} vibration={severity} status={status} running rpm={6000} />
      <Rig reduce={reduce} />
    </KitCanvas>
  );
}
