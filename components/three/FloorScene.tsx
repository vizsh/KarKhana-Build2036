"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { Canvas } from "@react-three/fiber";
import { CameraControls, Environment, Html, Lightformer } from "@react-three/drei";
import * as THREE from "three";
import { VMC } from "./VMC";
import { Compressor, Lathe, Shed } from "./ShopProps";
import { InspectionTag } from "@/components/world/Tag";
import type { Machine } from "@/lib/schema";
import type { AxisTrace } from "@/lib/engine/sim";
import type { EffectiveTag } from "@/lib/useAnalysis";

export type FloorMachine = Machine & { tag: EffectiveTag | "idle"; running: boolean };

export type FloorHandle = { focus: (m: FloorMachine) => void; reset: () => void; top: () => void };

const HOME = { pos: [19.5, 8.2, 23.5] as const, target: [10.5, 0.6, 6.8] as const };

function MachineMesh({ m, axis }: { m: FloorMachine; axis: AxisTrace | null }) {
  const status = m.tag === "idle" ? "idle" : m.tag;
  if (m.type === "vmc") return <VMC detail={m.id === "cnc-04" ? "hero" : "low"} status={status} running={m.running} axis={m.id === "cnc-04" ? axis : null} />;
  if (m.type === "lathe") return <Lathe running={m.running} />;
  return <Compressor running={m.running} />;
}

export const FloorScene = forwardRef<
  FloorHandle,
  { machines: FloorMachine[]; selectedId: string | null; onSelect: (id: string) => void; axis: AxisTrace | null; reduceMotion: boolean }
>(function FloorScene({ machines, selectedId, onSelect, axis, reduceMotion }, ref) {
  const cc = useRef<CameraControls>(null);
  useEffect(() => {
    void cc.current?.setLookAt(...HOME.pos, ...HOME.target, false);
  }, []);

  useImperativeHandle(ref, () => ({
    focus: (m) => {
      const c = cc.current;
      if (!c) return;
      const dir = Math.cos(m.floor.rotY) >= 0 ? 1 : -1;
      void c.setLookAt(m.floor.x + 3.4, 3.1, m.floor.z + 4.6 * dir, m.floor.x, 1.2, m.floor.z, !reduceMotion);
    },
    reset: () => void cc.current?.setLookAt(...HOME.pos, ...HOME.target, !reduceMotion),
    top: () => void cc.current?.setLookAt(11, 26, 7.01, 11, 0, 7, !reduceMotion),
  }));

  return (
    <Canvas
      shadows
      dpr={[1, 1.75]}
      camera={{ position: [...HOME.pos], fov: 38, near: 0.1, far: 120 }}
      gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.95 }}
      onPointerMissed={() => undefined}
    >
      <color attach="background" args={["#15181a"]} />
      <fog attach="fog" args={["#15181a", 26, 60]} />
      <hemisphereLight args={["#e8e4d6", "#3a3a36", 0.55]} />
      <directionalLight
        position={[18, 14, 16]}
        intensity={1.5}
        color="#fff3e0"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-16}
        shadow-camera-right={16}
        shadow-camera-top={14}
        shadow-camera-bottom={-14}
        shadow-bias={-0.0004}
      />
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={2.2} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[20, 1, 1]} />
        <Lightformer form="rect" intensity={1.2} position={[-8, 3, 4]} rotation-y={Math.PI / 2} scale={[10, 3, 1]} />
        <Lightformer form="rect" intensity={0.8} color="#ffe7c4" position={[8, 2, -6]} scale={[10, 2, 1]} />
      </Environment>

      <Shed />

      {machines.map((m) => (
        <group key={m.id} position={[m.floor.x, 0, m.floor.z]} rotation={[0, m.floor.rotY, 0]} onClick={(e) => (e.stopPropagation(), onSelect(m.id))}>
          <MachineMesh m={m} axis={axis} />
          <Html position={[0, 3.05, 0]} center distanceFactor={13} zIndexRange={[20, 0]}>
            <button
              type="button"
              onClick={() => onSelect(m.id)}
              className={`mat-aluminium relative block whitespace-nowrap rounded-[2px] px-2.5 py-1.5 text-left ${selectedId === m.id ? "outline outline-1 outline-offset-2 outline-[var(--signal)]" : ""}`}
              aria-label={`${m.name}, ${m.tag}`}
            >
              <span className="engraved block font-display text-[15px] font-bold leading-none tracking-[0.08em]">{m.name}</span>
              <span className="engraved mt-0.5 block font-mono text-[9px] uppercase text-ink-soft">
                {m.tag === "idle" ? "Idle" : m.running ? "Running" : "Stopped"}
              </span>
            </button>
            {m.tag !== "ok" && m.tag !== "idle" && (
              <div className="absolute left-1/2 top-full mt-2 -translate-x-1/2">
                <InspectionTag state={m.tag} machine={m.name} size="xs" />
              </div>
            )}
          </Html>
        </group>
      ))}

      <CameraControls
        ref={cc}
        makeDefault
        minDistance={3}
        maxDistance={42}
        maxPolarAngle={Math.PI / 2.15}
        smoothTime={0.55}
        draggingSmoothTime={0.12}
      />
    </Canvas>
  );
});
