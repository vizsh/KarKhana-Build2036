"use client";

/* eslint-disable react-hooks/immutability -- particle buffers are mutated inside useFrame by design. */

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Rig, Part, B, Cyl, Mat, type ModelProps } from "../kit/rig";
import { Bolts, Hose, LiveScreen, StackLight, hmiFrame, M } from "../kit/parts";

/*
  COMP-06: 22 kW oil-injected rotary screw compressor in an acoustic package, with a vertical
  500 L receiver, a refrigerated dryer and the header that feeds the shop.
*/

function LeakJet({ rate, position }: { rate: number; position: [number, number, number] }) {
  const N = 140;
  const st = useMemo(() => ({ p: new Float32Array(N * 3), life: new Float32Array(N), s: 5 }), []);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(st.p, 3));
    return g;
  }, [st]);
  useFrame((_, dt) => {
    const r = () => ((st.s = (st.s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < N; i++) {
      if (st.life[i] <= 0) {
        if (r() < rate * 0.5) {
          st.life[i] = 0.4 + r() * 0.5;
          st.p[i * 3] = 0;
          st.p[i * 3 + 1] = 0;
          st.p[i * 3 + 2] = 0;
        } else {
          st.p[i * 3 + 1] = -99;
          continue;
        }
      }
      st.life[i] -= dt;
      st.p[i * 3] += (0.9 + r() * 0.6) * dt;
      st.p[i * 3 + 1] += (r() - 0.4) * 0.5 * dt;
      st.p[i * 3 + 2] += (r() - 0.5) * 0.6 * dt;
    }
    geo.attributes.position.needsUpdate = true;
  });
  if (rate < 0.05) return null;
  return (
    <points geometry={geo} position={position} frustumCulled={false}>
      <pointsMaterial size={0.018} color="#dfeef2" transparent opacity={0.55} depthWrite={false} />
    </points>
  );
}

export function Compressor(p: ModelProps) {
  const fan = useRef<THREE.Group>(null);
  const needle = useRef<THREE.Mesh>(null);
  const shake = useRef<THREE.Group>(null);
  const hero = (p.detail ?? "hero") === "hero";
  const running = p.running ?? true;
  const pressure = p.vis?.pressure ?? 7.2;
  const leak = p.vis?.leak ?? 0;
  const motorFault = (p.faults ?? []).find((f) => f.componentId === "comp-06-motor")?.severity ?? 0;
  const t = useRef(0);

  useFrame((_, dt) => {
    t.current += dt;
    if (fan.current && running) fan.current.rotation.y += dt * 22;
    if (needle.current) needle.current.rotation.z = 1.3 - (pressure / 10) * 2.6;
    if (shake.current) {
      const a = running ? 0.0006 + motorFault * 0.004 : 0;
      shake.current.position.x = a * Math.sin(t.current * 120);
      shake.current.position.y = a * Math.cos(t.current * 97);
    }
  });

  const hmi = (g: CanvasRenderingContext2D, w: number, h: number) => {
    const d = p.hmi?.() ?? { title: "COMP-06  LOAD", lines: [["P bar", pressure.toFixed(2)]] as [string, string, string?][], alarm: null };
    hmiFrame(g, w, h, d.title, d.lines, undefined, d.alarm ?? undefined);
  };

  return (
    <Rig p={p}>
      <group>
        {/* plinth */}
        <B s={[3.6, 0.1, 1.3]} p={[0.05, 0.05, 0]} r={0.02} f="cast" />

        {/* acoustic package */}
        <Part explode={[0, 1.0, 0]}>
          <B s={[1.5, 0.06, 0.95]} p={[-0.3, 1.47, 0]} r={0.015} f="blue" shell />
          {/* fan grille on top */}
          <mesh position={[-0.3, 1.505, -0.05]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.18, 0.3, 48]} />
            <Mat f="black" />
          </mesh>
        </Part>
        <Part explode={[0, 0, 0.9]}>
          <B s={[1.5, 1.38, 0.04]} p={[-0.3, 0.79, 0.47]} f="blue" shell />
          {/* louvres */}
          {Array.from({ length: 7 }, (_, i) => (
            <B key={i} s={[0.5, 0.02, 0.02]} p={[-0.7, 0.4 + i * 0.06, 0.5]} rot={[0.5, 0, 0]} r={0.004} f="paintDark" shell />
          ))}
          {/* control panel */}
          <group position={[0.15, 1.05, 0.5]}>
            <B s={[0.36, 0.3, 0.04]} p={[0, 0, 0]} r={0.01} f="paintDark" />
            {hero ? (
              <LiveScreen size={[0.26, 0.16]} position={[0, 0.03, 0.022]} draw={hmi} hz={4} emissive={1.1} res={[320, 200]} />
            ) : (
              <mesh position={[0, 0.03, 0.022]}>
                <planeGeometry args={[0.26, 0.16]} />
                <meshStandardMaterial color="#0f2a2e" emissive="#2f7f86" emissiveIntensity={0.8} />
              </mesh>
            )}
          </group>
        </Part>
        <Part explode={[0, 0, -0.9]}>
          <B s={[1.5, 1.38, 0.04]} p={[-0.3, 0.79, -0.47]} f="blue" shell />
        </Part>
        <Part explode={[-0.9, 0, 0]}>
          <B s={[0.04, 1.38, 0.95]} p={[-1.05, 0.79, 0]} f="blue" shell />
        </Part>
        <Part explode={[0.9, 0, 0]}>
          <B s={[0.04, 1.38, 0.95]} p={[0.45, 0.79, 0]} f="blue" shell />
        </Part>

        {/* internals */}
        <group ref={shake}>
          <Part id="comp-06-motor" explode={[-0.5, 0, 0.4]}>
            <Cyl r={0.17} h={0.48} p={[-0.65, 0.42, 0.1]} axis="x" f="paintDark" id="comp-06-motor" />
            {hero &&
              Array.from({ length: 16 }, (_, k) => {
                const a = (k / 16) * Math.PI * 2;
                return <B key={k} s={[0.42, 0.028, 0.008]} p={[-0.65, 0.42 + Math.cos(a) * 0.178, 0.1 + Math.sin(a) * 0.178]} rot={[a, 0, 0]} r={0.002} f="paintDark" />;
              })}
            <B s={[0.12, 0.1, 0.1]} p={[-0.65, 0.63, 0.1]} r={0.008} f="paintDark" />
            <Cyl r={0.06} h={0.08} p={[-0.37, 0.42, 0.1]} axis="x" f="orange" />
          </Part>
          <Part id="comp-06-airend" explode={[0.2, 0.2, 0.5]}>
            <B s={[0.32, 0.28, 0.26]} p={[-0.17, 0.44, 0.1]} r={0.03} f="cast" id="comp-06-airend" />
            <Cyl r={0.07} h={0.1} p={[-0.17, 0.63, 0.1]} f="steel" />
          </Part>
          <Part id="comp-06-separator" explode={[0.4, 0.3, -0.3]}>
            <Cyl r={0.14} h={0.62} p={[0.12, 0.55, -0.22]} f="paint" id="comp-06-separator" />
            <mesh position={[0.12, 0.87, -0.22]}>
              <sphereGeometry args={[0.14, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
              <Mat f="paint" id="comp-06-separator" />
            </mesh>
            {hero && <Hose points={[[-0.12, 0.6, 0.1], [-0.02, 0.8, 0.0], [0.08, 0.86, -0.2]]} r={0.02} material={M.steel()} />}
          </Part>
          <Part id="comp-06-cooler" explode={[0, 0.6, 0]}>
            <B s={[0.7, 0.18, 0.6]} p={[-0.3, 1.25, -0.05]} r={0.01} f="alu" id="comp-06-cooler" />
            {hero &&
              Array.from({ length: 24 }, (_, i) => <B key={i} s={[0.006, 0.17, 0.58]} p={[-0.63 + i * 0.028, 1.25, -0.05]} r={0.001} f="steel" />)}
            <group ref={fan} position={[-0.3, 1.38, -0.05]}>
              {Array.from({ length: 7 }, (_, i) => (
                <mesh key={i} rotation={[0.35, (i / 7) * Math.PI * 2, 0]} position={[Math.cos((i / 7) * Math.PI * 2) * 0.13, 0, -Math.sin((i / 7) * Math.PI * 2) * 0.13]}>
                  <boxGeometry args={[0.2, 0.008, 0.07]} />
                  <Mat f="black" />
                </mesh>
              ))}
              <Cyl r={0.05} h={0.05} p={[0, 0, 0]} f="black" />
            </group>
          </Part>
        </group>

        {/* receiver tank with gauge and safety valve */}
        <Part id="comp-06-receiver" explode={[0.6, 0, 0]}>
          <Cyl r={0.34} h={1.25} p={[1.15, 0.85, 0]} f="paint" id="comp-06-receiver" seg={48} />
          <mesh position={[1.15, 1.475, 0]}>
            <sphereGeometry args={[0.34, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <Mat f="paint" id="comp-06-receiver" />
          </mesh>
          <mesh position={[1.15, 0.225, 0]} rotation={[Math.PI, 0, 0]}>
            <sphereGeometry args={[0.34, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <Mat f="paint" id="comp-06-receiver" />
          </mesh>
          {[0, 1, 2].map((k) => {
            const a = (k / 3) * Math.PI * 2 + 0.5;
            return <Cyl key={k} r={0.025} h={0.22} p={[1.15 + Math.cos(a) * 0.26, 0.11, Math.sin(a) * 0.26]} f="paintDark" />;
          })}
          {/* gauge */}
          <group position={[1.15, 1.2, 0.36]} rotation={[Math.PI / 2, 0, 0]}>
            <mesh>
              <cylinderGeometry args={[0.075, 0.075, 0.03, 32]} />
              <Mat f="chrome" />
            </mesh>
            <mesh position={[0, 0.016, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[0.066, 32]} />
              <meshStandardMaterial color="#f1efe8" />
            </mesh>
            <mesh ref={needle} position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.006, 0.055]} />
              <meshBasicMaterial color="#c4281b" />
            </mesh>
          </group>
          <Cyl r={0.022} h={0.1} p={[1.15, 1.85, 0]} f="brass" />
          {hero && <Bolts at={[[1.0, 1.0, 0.33], [1.3, 1.0, 0.33]]} size={0.01} />}
        </Part>

        {/* refrigerated dryer */}
        <Part explode={[-0.6, 0, 0]}>
          <B s={[0.42, 0.75, 0.55]} p={[-1.45, 0.48, 0]} r={0.02} f="paint" />
          <B s={[0.3, 0.12, 0.01]} p={[-1.45, 0.72, 0.28]} r={0.003} f="blue" />
        </Part>

        {/* pipework: package to receiver, receiver up to the header */}
        <Part id="comp-06-piping" explode={[0, 0.4, -0.4]}>
          <Hose points={[[0.45, 1.2, -0.25], [0.65, 1.25, -0.25], [0.85, 1.2, -0.2], [0.98, 1.15, -0.15]]} r={0.028} material={M.steel()} />
          <Cyl r={0.03} h={1.0} p={[1.15, 2.3, 0]} f="steel" id="comp-06-piping" />
          <Cyl r={0.032} h={3.6} p={[0.0, 2.8, -0.3]} axis="x" f="steel" id="comp-06-piping" />
          <Hose points={[[1.15, 2.78, 0], [1.15, 2.84, -0.15], [1.1, 2.8, -0.3]]} r={0.03} material={M.steel()} />
          {/* drops with quick couplings */}
          {[-1.4, -0.4, 0.6].map((x) => (
            <group key={x}>
              <Cyl r={0.016} h={1.2} p={[x, 2.2, -0.3]} f="steel" id="comp-06-piping" />
              <Cyl r={0.026} h={0.06} p={[x, 1.58, -0.3]} f="brass" id="comp-06-piping" />
            </group>
          ))}
          <LeakJet rate={running ? leak : 0} position={[-0.4, 1.58, -0.28]} />
          <LeakJet rate={running ? Math.max(0, leak - 0.3) : 0} position={[0.6, 2.75, -0.28]} />
        </Part>

        <StackLight state={p.status ?? "ok"} position={[-0.95, 1.75, -0.35]} />
      </group>
    </Rig>
  );
}
