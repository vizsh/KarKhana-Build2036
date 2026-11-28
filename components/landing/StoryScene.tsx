"use client";

import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer } from "@react-three/drei";
import * as THREE from "three";
import { VMC, type Thermal } from "@/components/three/VMC";
import { concrete } from "@/components/three/materials";
import type { InspectMode } from "@/lib/store";
import type { AxisTrace } from "@/lib/engine/sim";

/** Scroll position of the story, 0..CHAPTERS-1. Written by the page, read every frame. */
export const story = { p: 0, pointerX: 0, pointerY: 0 };

type Key = { pos: [number, number, number]; look: [number, number, number] };
const KEYS: Key[] = [
  { pos: [4.6, 2.7, 6.6], look: [0.35, 1.25, 0] },
  { pos: [2.1, 1.85, 2.9], look: [0.15, 1.3, 0] },
  { pos: [0.95, 1.5, 1.45], look: [0, 1.22, 0] },
  { pos: [-2.9, 2.3, 3.4], look: [0, 1.25, 0] },
  { pos: [3.9, 2.9, 5.0], look: [0, 1.45, 0] },
];
export const CHAPTERS = KEYS.length;

const ease = (t: number) => t * t * (3 - 2 * t);

function Rig({ reduce }: { reduce: boolean }) {
  const { camera, size } = useThree();
  // on wide screens shift the projection so the machine sits right of the copy
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    if (size.width >= 900) cam.setViewOffset(size.width, size.height, -size.width * 0.17, 0, size.width, size.height);
    else cam.clearViewOffset();
    cam.updateProjectionMatrix();
  }, [camera, size.width, size.height]);
  const look = useRef(new THREE.Vector3(...KEYS[0].look));
  const v = useRef({ pos: new THREE.Vector3(), tgt: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3() });
  useFrame((state, dt) => {
    const { pos, tgt, a, b } = v.current;
    const p = Math.max(0, Math.min(CHAPTERS - 1, story.p));
    const i = Math.min(CHAPTERS - 2, Math.floor(p));
    const f = ease(p - i);
    pos.copy(a.set(...KEYS[i].pos)).lerp(b.set(...KEYS[i + 1].pos), f);
    tgt.copy(a.set(...KEYS[i].look)).lerp(b.set(...KEYS[i + 1].look), f);
    if (!reduce) {
      // slow drift and a little parallax from the pointer, so the shot never feels frozen
      const t = state.clock.elapsedTime;
      pos.x += Math.sin(t * 0.13) * 0.12 + story.pointerX * 0.25;
      pos.y += Math.sin(t * 0.17) * 0.05 + story.pointerY * 0.12;
    }
    const k = reduce ? 1 : Math.min(1, dt * 3.2);
    camera.position.lerp(pos, k);
    look.current.lerp(tgt, k);
    camera.lookAt(look.current);
  });
  return null;
}

export function StoryScene({
  mode,
  highlight,
  thermal,
  axis,
  vibration,
  status,
  reduce,
}: {
  mode: InspectMode;
  highlight: string | null;
  thermal: Thermal;
  axis: AxisTrace;
  vibration: number;
  status: "ok" | "inspect" | "attention" | "stop" | "scheduled";
  reduce: boolean;
}) {
  const tex = useMemo(() => concrete(), []);
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      story.pointerX = e.clientX / window.innerWidth - 0.5;
      story.pointerY = e.clientY / window.innerHeight - 0.5;
    };
    window.addEventListener("pointermove", onMove);
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  return (
    <Canvas
      shadows
      dpr={[1, 1.75]}
      camera={{ position: KEYS[0].pos, fov: 32, near: 0.05, far: 80 }}
      gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
      aria-label="3D model of CNC-04, a vertical machining centre"
      role="img"
    >
      <color attach="background" args={["#121516"]} />
      <fog attach="fog" args={["#121516", 9, 22]} />
      <hemisphereLight args={["#ece8dc", "#2a2b28", 0.45]} />
      <directionalLight position={[4, 7, 5]} intensity={1.7} color="#fff3df" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} />
      <directionalLight position={[-6, 3, -3]} intensity={0.45} color="#b9d0cb" />
      <spotLight position={[0, 6, 0]} angle={0.5} penumbra={0.9} intensity={18} color="#ffe9c9" distance={14} />
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={2.4} position={[0, 5, 0]} rotation-x={Math.PI / 2} scale={[8, 1.2, 1]} />
        <Lightformer form="rect" intensity={1.2} position={[-4, 2, 3]} rotation-y={Math.PI / 3} scale={[4, 2, 1]} />
        <Lightformer form="rect" intensity={0.9} color="#ffe2bd" position={[4, 2, -3]} rotation-y={-Math.PI / 2} scale={[4, 2, 1]} />
      </Environment>

      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[14, 72]} />
        <meshStandardMaterial map={tex ?? undefined} color="#7f7d77" roughness={0.94} />
      </mesh>
      {/* painted walkway lines: how real shop floors mark machine zones */}
      {[-1.7, 1.7].map((x) => (
        <mesh key={x} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.003, 0.3]}>
          <planeGeometry args={[0.06, 5.2]} />
          <meshStandardMaterial color="#c9a54a" roughness={0.8} />
        </mesh>
      ))}
      <ContactShadows position={[0, 0.004, 0]} opacity={0.6} scale={8} blur={2.4} far={3} />

      <VMC detail="hero" mode={mode} highlight={highlight} thermal={thermal} axis={axis} vibration={vibration} status={status} running />
      <Rig reduce={reduce} />
    </Canvas>
  );
}
