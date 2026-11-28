"use client";

import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import { Canvas } from "@react-three/fiber";
import { CameraControls, ContactShadows, Environment, Html, Lightformer } from "@react-three/drei";
import * as THREE from "three";
import { VMC, type Thermal } from "./VMC";
import { concrete } from "./materials";
import type { InspectMode } from "@/lib/store";
import type { AxisTrace } from "@/lib/engine/sim";

export type ShotName = "machine" | "spindle" | "xaxis" | "panel";
export type MachineHandle = { shot: (s: ShotName) => void };

const SHOTS: Record<ShotName, [number, number, number, number, number, number]> = {
  machine: [4.2, 3.4, 6.2, 0.3, 1.35, 0],
  spindle: [0.9, 1.6, 1.35, 0, 1.25, -0.02],
  xaxis: [0.5, 1.45, 1.75, 0, 0.88, 0.12],
  panel: [2.8, 1.6, 1.2, 1.3, 1.15, -0.35],
};

/** Where each component's label anchors in machine space. */
export const ANCHORS: Record<string, [number, number, number]> = {
  "cnc-04-brg-front": [0, 1.19, 0.12],
  "cnc-04-spindle": [0, 1.42, 0.12],
  "cnc-04-spindle-motor": [0, 2.3, -0.12],
  "cnc-04-x-screw": [-0.35, 0.86, 0.16],
  "cnc-04-x-nut": [0, 0.865, 0.2],
  "cnc-04-x-motor": [0.78, 0.86, 0.2],
  "cnc-04-vib-1": [0.17, 1.24, 0.07],
  "cnc-04-temp-1": [-0.17, 1.2, 0.05],
  "cnc-04-ct-1": [1.2, 1.2, -0.3],
  "cnc-04-cabinet": [1.45, 1.6, -0.15],
  "cnc-04-table": [0.4, 0.97, 0.4],
  "cnc-04-column": [0, 2.0, -0.6],
  "cnc-04-enclosure": [-1.1, 2.0, 0.6],
  "cnc-04-coolant": [-0.75, 0.4, -1.15],
  "cnc-04-saddle": [-0.5, 0.78, 0.5],
  "cnc-04-x-rails": [-0.45, 0.84, 0.32],
  "cnc-04-base": [-0.9, 0.5, 0.9],
};

export type SensorPin = { id: string; label: string; kind: "vibration" | "current" | "temperature" };

export const MachineScene = forwardRef<
  MachineHandle,
  {
    mode: InspectMode;
    highlight: string | null;
    hover: string | null;
    setHover: (id: string | null) => void;
    pick: (id: string) => void;
    thermal: Thermal;
    axis: AxisTrace;
    vibration: number;
    status: "ok" | "inspect" | "attention" | "stop" | "scheduled";
    sensors: SensorPin[];
    selectedSensor: string | null;
    onSensor: (id: string) => void;
    componentLabel: (id: string) => string;
    reduceMotion: boolean;
  }
>(function MachineScene(p, ref) {
  const cc = useRef<CameraControls>(null);
  const tex = useMemo(() => concrete(), []);

  useImperativeHandle(ref, () => ({
    shot: (s) => void cc.current?.setLookAt(...SHOTS[s], !p.reduceMotion),
  }));
  useEffect(() => {
    void cc.current?.setLookAt(...SHOTS.machine, false);
  }, []);

  const showPins = p.mode === "sensors";
  const labelId = p.hover ?? p.highlight;

  return (
    <Canvas shadows dpr={[1, 1.75]} camera={{ position: [4.4, 3.1, 5.9], fov: 34, near: 0.05, far: 60 }} gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.0 }}>
      <color attach="background" args={["#171a1b"]} />
      <hemisphereLight args={["#ece8dc", "#2f302c", 0.5]} />
      <directionalLight position={[4, 6, 5]} intensity={1.6} color="#fff4e2" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} />
      <directionalLight position={[-5, 3, -2]} intensity={0.35} color="#b9d0cb" />
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={2.4} position={[0, 5, 0]} rotation-x={Math.PI / 2} scale={[8, 1.2, 1]} />
        <Lightformer form="rect" intensity={1.3} position={[-4, 2, 3]} rotation-y={Math.PI / 3} scale={[4, 2, 1]} />
        <Lightformer form="rect" intensity={0.9} color="#ffe2bd" position={[4, 2, -3]} rotation-y={-Math.PI / 2} scale={[4, 2, 1]} />
      </Environment>

      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[7, 64]} />
        <meshStandardMaterial map={tex ?? undefined} color="#9b9891" roughness={0.93} />
      </mesh>
      <ContactShadows position={[0, 0.002, 0]} opacity={0.55} scale={7} blur={2.4} far={3} />

      <VMC
        detail="hero"
        mode={p.mode}
        highlight={p.highlight}
        hover={p.hover}
        setHover={p.setHover}
        pick={p.pick}
        thermal={p.thermal}
        axis={p.axis}
        vibration={p.vibration}
        status={p.status}
        running
      />

      {/* sensor pins */}
      {showPins &&
        p.sensors.map((s) => {
          const a = ANCHORS[s.id];
          if (!a) return null;
          const active = p.selectedSensor === s.id;
          return (
            <Html key={s.id} position={a} zIndexRange={[30, 10]} style={{ transform: "translate(10px, -50%)" }}>
              <button
                type="button"
                onClick={() => p.onSensor(s.id)}
                className={`flex items-center gap-1.5 whitespace-nowrap rounded-[1px] px-2 py-1 font-mono text-[10.5px] uppercase ${active ? "bg-[var(--signal)] text-[var(--ink)]" : "bg-[#181b1c]/90 text-[var(--fg)] hover:bg-[#2a2f30]"}`}
              >
                <span aria-hidden className="inline-block h-1.5 w-1.5" style={{ background: active ? "var(--ink)" : "var(--signal)" }} />
                {s.label}
              </button>
            </Html>
          );
        })}

      {/* label for the highlighted component: also the ruling layer's target */}
      {labelId && ANCHORS[labelId] && (
        <Html position={ANCHORS[labelId]} zIndexRange={[40, 20]} style={{ transform: "translate(-100%, -130%)", pointerEvents: "none" }}>
          <div data-rule="component-label" className="mat-paper whitespace-nowrap px-2 py-1 font-display text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--ink)] shadow-[0_6px_14px_-6px_rgba(0,0,0,0.7)]">
            {p.componentLabel(labelId)}
          </div>
        </Html>
      )}

      <CameraControls ref={cc} makeDefault minDistance={0.6} maxDistance={11} maxPolarAngle={Math.PI / 2.05} smoothTime={0.5} draggingSmoothTime={0.1} />
    </Canvas>
  );
});
