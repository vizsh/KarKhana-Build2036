"use client";

/* eslint-disable react-hooks/immutability -- camera controls and the projected-anchor map are mutated imperatively by design (per frame, not React state). */

import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import { CameraControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { VMC } from "./VMC";
import { Lathe } from "./models/Lathe";
import { Compressor } from "./models/Compressor";
import { KitCanvas } from "./kit/KitCanvas";
import { StatusHalo, type BeaconState } from "./kit/parts";
import { Factory, HeatMap } from "./plant/Factory";
import type { Machine } from "@/lib/schema";
import type { AxisTrace } from "@/lib/engine/sim";
import type { EffectiveTag } from "@/lib/useAnalysis";

export type FloorMachine = Machine & { tag: EffectiveTag | "idle"; running: boolean };

export type FloorHandle = { focus: (m: FloorMachine) => void; reset: () => void; top: () => void; tour: () => Promise<void>; stopTour: () => void };

const HOME = { pos: [26, 13.5, 27] as [number, number, number], target: [10.5, 0.8, 7] as [number, number, number] };

/* A slow fly-through: entrance, down the aisle, past the hero, over the compressor bay, out. */
const TOUR: [number, number, number, number, number, number, number][] = [
  [-8, 4.2, 7, 6, 1.4, 7, 2600],
  [2, 2.6, 7.2, 10, 1.3, 7, 3200],
  [6.8, 2.2, 7.4, 4, 1.3, 10, 2800],
  [12, 2.8, 6.8, 16, 1.2, 4, 3000],
  [17, 3.6, 7.6, 20.5, 1.2, 11, 2800],
  [22, 9, 20, 10, 0.5, 6, 3200],
  [...HOME.pos, ...HOME.target, 2600],
];

function MachineMesh({ m, axis }: { m: FloorMachine; axis: AxisTrace | null }) {
  const status = m.tag === "idle" ? "idle" : m.tag;
  if (m.type === "vmc") return <VMC detail={m.id === "cnc-04" ? "hero" : "low"} status={status} running={m.running} axis={m.id === "cnc-04" ? axis : null} vibration={m.id === "cnc-04" && m.tag !== "ok" ? 0.5 : 0} />;
  if (m.type === "lathe") return <Lathe detail="low" status={status} running={m.running} speed={2400} />;
  return <Compressor detail="low" status={status} running={m.running} />;
}

export const FloorScene = forwardRef<
  FloorHandle,
  {
    machines: FloorMachine[];
    selectedId: string | null;
    onSelect: (id: string) => void;
    axis: AxisTrace | null;
    reduceMotion: boolean;
    heat: boolean;
    temps: Record<string, number>;
    /** screen positions of each machine's label anchor, written every frame */
    anchors: React.RefObject<Record<string, { x: number; y: number; visible: boolean }>>;
  }
>(function FloorScene({ machines, onSelect, axis, reduceMotion, heat, temps, anchors }, ref) {
  const cc = useRef<CameraControls>(null);
  const touring = useRef(false);

  useImperativeHandle(ref, () => ({
    focus: (m) => {
      const c = cc.current;
      if (!c) return;
      touring.current = false;
      const dir = Math.cos(m.floor.rotY) >= 0 ? 1 : -1;
      void c.setLookAt(m.floor.x + 3.6, 3.2, m.floor.z + 4.8 * dir, m.floor.x, 1.2, m.floor.z, !reduceMotion);
    },
    reset: () => {
      touring.current = false;
      void cc.current?.setLookAt(...HOME.pos, ...HOME.target, !reduceMotion);
    },
    top: () => {
      touring.current = false;
      void cc.current?.setLookAt(11, 34, 7.01, 11, 0, 7, !reduceMotion);
    },
    tour: async () => {
      const c = cc.current;
      if (!c) return;
      touring.current = true;
      const smooth = c.smoothTime;
      c.smoothTime = 1.4;
      for (const [px, py, pz, tx, ty, tz, ms] of TOUR) {
        if (!touring.current) break;
        void c.setLookAt(px, py, pz, tx, ty, tz, !reduceMotion);
        await new Promise((r) => setTimeout(r, reduceMotion ? 900 : ms));
      }
      c.smoothTime = smooth;
      touring.current = false;
    },
    stopTour: () => {
      touring.current = false;
    },
  }));

  const spots = useMemo(() => machines.map((m) => ({ x: m.floor.x, z: m.floor.z, t: temps[m.id] ?? 30 })), [machines, temps]);

  return (
    <KitCanvas background="#101315" bloom={0.65} aoRadius={1.2} camera={{ position: HOME.pos, fov: 36, near: 0.1, far: 160 }} ariaLabel="3D model of Demo Plant 01">
      <fog attach="fog" args={["#101315", 40, 95]} />
      <directionalLight
        position={[30, 26, 18]}
        intensity={1.6}
        color="#fff1dd"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-22}
        shadow-camera-right={22}
        shadow-camera-top={18}
        shadow-camera-bottom={-18}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      <hemisphereLight args={["#dfe3e2", "#2c2b28", 0.35]} />
      <CamInit cc={cc} />
      <Projector machines={machines} anchors={anchors} />
      <Factory animate={!reduceMotion} />
      <HeatMap spots={spots} visible={heat} />

      {machines.map((m) => {
        const state: BeaconState = m.tag === "idle" ? "idle" : m.tag;
        return (
          <group key={m.id} position={[m.floor.x, 0, m.floor.z]} rotation={[0, m.floor.rotY, 0]}>
            <StatusHalo state={state} w={m.type === "compressor" ? 5.2 : 4.2} d={m.type === "compressor" ? 3.6 : 3.8} />
            <group
              onClick={(e) => {
                e.stopPropagation();
                onSelect(m.id);
              }}
              onPointerOver={(e) => {
                e.stopPropagation();
                document.body.style.cursor = "pointer";
              }}
              onPointerOut={() => (document.body.style.cursor = "")}
            >
              <MachineMesh m={m} axis={axis} />
            </group>
          </group>
        );
      })}

      <CameraControls
        ref={cc}
        makeDefault
        minDistance={3}
        maxDistance={60}
        maxPolarAngle={Math.PI / 2.1}
        smoothTime={0.6}
        draggingSmoothTime={0.12}
        onStart={() => {
          touring.current = false;
        }}
      />
    </KitCanvas>
  );
});

/** Projects each machine's label anchor to screen pixels every frame (no React re-render). */
function Projector({ machines, anchors }: { machines: FloorMachine[]; anchors: React.RefObject<Record<string, { x: number; y: number; visible: boolean }>> }) {
  const { camera, size } = useThree();
  const v = useRef(new THREE.Vector3());
  useFrame(() => {
    const out = anchors.current;
    if (!out) return;
    for (const m of machines) {
      v.current.set(m.floor.x, m.type === "compressor" ? 3.2 : 3.0, m.floor.z).project(camera);
      out[m.id] = { x: (v.current.x * 0.5 + 0.5) * size.width, y: (-v.current.y * 0.5 + 0.5) * size.height, visible: v.current.z < 1 && Math.abs(v.current.x) < 1.2 && Math.abs(v.current.y) < 1.2 };
    }
  });
  return null;
}

function CamInit({ cc }: { cc: React.RefObject<CameraControls | null> }) {
  useEffect(() => {
    const id = window.setTimeout(() => void cc.current?.setLookAt(...HOME.pos, ...HOME.target, false), 0);
    return () => window.clearTimeout(id);
  }, [cc]);
  return null;
}
