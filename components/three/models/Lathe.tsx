"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Rig, Part, B, Cyl, Mat, type ModelProps } from "../kit/rig";
import { Bolts, BoltCircle, Hose, LiveScreen, StackLight, Sparks, hmiFrame, M } from "../kit/parts";
import { hazardTexture } from "../kit/textures";

/*
  LATHE-05: slant-bed CNC turning centre (about 2.5 m x 1.6 m x 1.9 m). Spindle axis along x
  at y = 1.15. Parts carry lathe-05-* component ids.
*/

export function Lathe(p: ModelProps) {
  const chuck = useRef<THREE.Group>(null);
  const turret = useRef<THREE.Group>(null);
  const carriage = useRef<THREE.Group>(null);
  const needle = useRef<THREE.Mesh>(null);
  const t = useRef(0);
  const hero = (p.detail ?? "hero") === "hero";
  const running = p.running ?? true;
  const rpm = p.speed ?? 2400;
  const wobble = p.vis?.wobble ?? 0;
  const pressure = p.vis?.pressure ?? 28;
  const chuckFault = (p.faults ?? []).find((f) => f.componentId === "lathe-05-turret");
  const hazard = hazardTexture();

  useFrame((_, dt) => {
    t.current += dt;
    if (chuck.current && running) {
      chuck.current.rotation.x += dt * Math.min(36, (rpm / 60) * 0.6);
      chuck.current.position.y = 1.15 + wobble * 0.004 * Math.sin(chuck.current.rotation.x);
      chuck.current.position.z = wobble * 0.004 * Math.cos(chuck.current.rotation.x);
    }
    if (carriage.current && running) carriage.current.position.x = 0.15 + Math.sin(t.current * 0.35) * 0.18;
    if (turret.current && running) turret.current.rotation.x = Math.floor(t.current / 7) * ((Math.PI * 2) / 12);
    if (needle.current) needle.current.rotation.z = 1.2 - (pressure / 40) * 2.4;
  });

  const hmi = (g: CanvasRenderingContext2D, w: number, h: number) => {
    const d = p.hmi?.() ?? { title: "LATHE-05  AUTO  O2210", lines: [["S rpm", `${Math.round(running ? rpm : 0)}`], ["CLAMP bar", pressure.toFixed(1)]] as [string, string, string?][], alarm: null };
    hmiFrame(g, w, h, d.title, d.lines, undefined, d.alarm ?? undefined);
  };

  return (
    <Rig p={p}>
      <group>
        {/* base and slant bed */}
        <Part id={hero ? "lathe-05-bed" : undefined}>
          <B s={[2.5, 0.6, 1.5]} p={[0, 0.32, 0]} r={0.03} f="paintDark" id="lathe-05-bed" />
          <B s={[2.2, 0.14, 0.62]} p={[0.05, 0.86, -0.3]} rot={[-Math.PI / 4, 0, 0]} r={0.02} f="cast" id="lathe-05-bed" />
          {/* linear guides on the slant */}
          {[-0.2, 0.18].map((z) => (
            <B key={z} s={[2.0, 0.03, 0.04]} p={[0.1, 0.94 + (0.12 - z) * 0.5, -0.36 + z * 0.5]} rot={[-Math.PI / 4, 0, 0]} r={0.004} f="chrome" />
          ))}
          {hazard && (
            <mesh position={[0, 0.1, 0.752]}>
              <planeGeometry args={[2.4, 0.08]} />
              <meshStandardMaterial map={hazard} roughness={0.6} />
            </mesh>
          )}
          {[-1.1, 0, 1.1].flatMap((x) =>
            [-0.65, 0.65].map((z) => (
              <mesh key={`${x}${z}`} position={[x, 0.02, z]}>
                <cylinderGeometry args={[0.05, 0.06, 0.03, 18]} />
                <Mat f="black" />
              </mesh>
            )),
          )}
        </Part>

        {/* enclosure */}
        <Part explode={[0, 0.9, 0]}>
          <B s={[2.55, 0.08, 1.55]} p={[0, 1.88, 0]} r={0.02} f="paint" shell />
          <mesh position={[0.2, 1.86, 0.2]}>
            <boxGeometry args={[1.3, 0.015, 0.05]} />
            <meshStandardMaterial color="#fff" emissive="#fff3e0" emissiveIntensity={running ? 3 : 0.1} toneMapped={false} />
          </mesh>
        </Part>
        <Part explode={[0, 0, -0.8]}>
          <B s={[2.5, 1.25, 0.04]} p={[0, 1.27, -0.76]} f="paint" shell />
        </Part>
        <Part explode={[-0.9, 0, 0]}>
          <B s={[0.05, 1.25, 1.5]} p={[-1.25, 1.27, 0]} f="paint" shell />
        </Part>
        <Part explode={[0, 0, 0.9]}>
          {/* fixed front frame */}
          <B s={[0.9, 1.25, 0.05]} p={[-0.8, 1.27, 0.76]} f="paint" shell />
          <B s={[1.6, 0.18, 0.05]} p={[0.45, 1.8, 0.76]} f="paint" shell />
          <B s={[1.6, 0.14, 0.05]} p={[0.45, 0.72, 0.76]} f="accent" shell />
          {/* sliding door with window */}
          <group position={[0.4, 1.25, 0.8]}>
            <B s={[1.0, 0.08, 0.04]} p={[0, 0.48, 0]} f="paint" shell />
            <B s={[1.0, 0.1, 0.04]} p={[0, -0.47, 0]} f="paint" shell />
            <B s={[0.08, 1.0, 0.04]} p={[-0.46, 0, 0]} f="paint" shell />
            <B s={[0.08, 1.0, 0.04]} p={[0.46, 0, 0]} f="paint" shell />
            <mesh>
              <planeGeometry args={[0.84, 0.86]} />
              <Mat f="glass" shell />
            </mesh>
            <mesh position={[-0.38, 0, 0.05]}>
              <cylinderGeometry args={[0.013, 0.013, 0.4, 14]} />
              <Mat f="chrome" />
            </mesh>
          </group>
        </Part>

        {/* headstock */}
        <Part id="lathe-05-headstock" explode={[-0.5, 0.3, 0]}>
          <B s={[0.55, 0.55, 0.6]} p={[-0.85, 1.12, -0.05]} r={0.03} f="paint" id="lathe-05-headstock" />
          {hero && <Bolts at={[[-1.08, 1.34, 0.255], [-0.62, 1.34, 0.255], [-1.08, 0.9, 0.255], [-0.62, 0.9, 0.255]]} size={0.009} />}
          <Cyl r={0.15} h={0.08} p={[-0.55, 1.15, 0]} axis="x" f="steel" id="lathe-05-headstock" />
          {hero && (
            <group position={[-0.505, 1.15, 0]} rotation={[0, Math.PI / 2, 0]}>
              <BoltCircle r={0.12} n={8} size={0.008} y={0} normal="z" />
            </group>
          )}
        </Part>
        {/* spindle motor and belt guard behind the headstock */}
        <Part id="lathe-05-motor" explode={[-0.4, 0.4, -0.5]}>
          <Cyl r={0.13} h={0.38} p={[-0.95, 1.45, -0.55]} axis="x" f="paintDark" id="lathe-05-motor" />
          <B s={[0.16, 0.5, 0.36]} p={[-1.18, 1.3, -0.4]} r={0.02} f="paint" />
        </Part>

        {/* chuck and bar (rotating) */}
        <Part id="lathe-05-chuck" explode={[0.2, 0, 0.5]}>
          <group ref={chuck} position={[-0.47, 1.15, 0]}>
            <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.13, 0.13, 0.12, 48]} />
              <Mat f="steel" id="lathe-05-chuck" />
            </mesh>
            <mesh rotation={[0, 0, Math.PI / 2]} position={[0.065, 0, 0]}>
              <torusGeometry args={[0.13, 0.008, 8, 48]} />
              <Mat f="chrome" />
            </mesh>
            {[0, 1, 2].map((k) => {
              const a = (k / 3) * Math.PI * 2;
              return (
                <group key={k} rotation={[a, 0, 0]}>
                  <B s={[0.05, 0.08, 0.045]} p={[0.08, 0.075, 0]} r={0.006} f="cast" id="lathe-05-chuck" />
                  <B s={[0.03, 0.02, 0.03]} p={[0.11, 0.045, 0]} r={0.004} f="steel" />
                </group>
              );
            })}
            {/* bar stock with a turned shoulder */}
            <mesh rotation={[0, 0, Math.PI / 2]} position={[0.28, 0, 0]} castShadow>
              <cylinderGeometry args={[0.032, 0.032, 0.36, 32]} />
              <Mat f="alu" />
            </mesh>
            <mesh rotation={[0, 0, Math.PI / 2]} position={[0.5, 0, 0]} castShadow>
              <cylinderGeometry args={[0.022, 0.022, 0.1, 32]} />
              <Mat f="chrome" />
            </mesh>
          </group>
        </Part>

        {/* carriage, cross-slide and 12-station turret */}
        <Part id="lathe-05-turret" explode={[0.3, 0.4, -0.3]}>
          <group ref={carriage} position={[0.15, 0, 0]}>
            <B s={[0.42, 0.14, 0.42]} p={[0.2, 1.02, -0.36]} rot={[-Math.PI / 4, 0, 0]} r={0.015} f="cast" />
            <B s={[0.34, 0.3, 0.34]} p={[0.2, 1.22, -0.33]} r={0.02} f="paint" id="lathe-05-turret" />
            <group ref={turret} position={[0.2, 1.3, -0.05]}>
              <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.2, 0.2, 0.12, 12]} />
                <Mat f="steel" id="lathe-05-turret" />
              </mesh>
              {Array.from({ length: 12 }, (_, i) => {
                const a = (i / 12) * Math.PI * 2;
                return (
                  <group key={i} rotation={[a, 0, 0]}>
                    <B s={[0.06, 0.07, 0.05]} p={[0, 0.215, 0]} r={0.005} f="black" />
                    <B s={[0.016, 0.06, 0.016]} p={[0, 0.27, 0]} r={0.003} f={i % 4 === 0 ? "brass" : "steel"} />
                  </group>
                );
              })}
            </group>
            {hero && <Sparks active={!!chuckFault && chuckFault.severity > 0.6 && running} position={[0.15, 1.15, 0.02]} rate={chuckFault?.severity ?? 0} />}
          </group>
        </Part>

        {/* tailstock */}
        <Part id="lathe-05-tailstock" explode={[0.6, 0, 0]}>
          <B s={[0.3, 0.32, 0.32]} p={[0.95, 1.05, -0.1]} r={0.02} f="paint" id="lathe-05-tailstock" />
          <Cyl r={0.035} h={0.18} p={[0.75, 1.15, 0]} axis="x" f="chrome" />
          <mesh position={[0.64, 1.15, 0]} rotation={[0, 0, Math.PI / 2]}>
            <coneGeometry args={[0.03, 0.06, 24]} />
            <Mat f="chrome" />
          </mesh>
        </Part>

        {/* coolant nozzle */}
        {hero && <Hose points={[[0.6, 1.6, -0.3], [0.5, 1.45, -0.05], [0.25, 1.3, 0.05], [0.12, 1.2, 0.04]]} r={0.01} material={M.blue()} />}

        {/* hydraulic power pack with live pressure gauge */}
        <Part id="lathe-05-hydraulic" explode={[0, 0, -0.6]}>
          <B s={[0.6, 0.45, 0.4]} p={[-0.8, 0.24, -1.0]} r={0.02} f="blue" id="lathe-05-hydraulic" />
          <Cyl r={0.08} h={0.26} p={[-0.62, 0.6, -1.0]} f="paintDark" id="lathe-05-hydraulic" />
          <group position={[-1.0, 0.6, -0.79]}>
            <mesh>
              <cylinderGeometry args={[0.07, 0.07, 0.03, 32]} />
              <Mat f="chrome" />
            </mesh>
            <mesh position={[0, 0.016, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[0.062, 32]} />
              <meshStandardMaterial color="#f1efe8" />
            </mesh>
            <mesh ref={needle} position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.006, 0.05]} />
              <meshBasicMaterial color="#c4281b" />
            </mesh>
          </group>
          {hero && <Hose points={[[-0.62, 0.72, -1.0], [-0.7, 1.0, -0.8], [-0.9, 1.25, -0.5], [-1.0, 1.15, -0.25]]} r={0.012} />}
        </Part>

        {/* chip conveyor out the right side */}
        {hero && (
          <group>
            <mesh position={[1.5, 0.5, -0.2]} rotation={[0, 0, 0.5]} castShadow>
              <boxGeometry args={[0.9, 0.08, 0.38]} />
              <Mat f="paintDark" />
            </mesh>
            <B s={[0.45, 0.4, 0.5]} p={[1.95, 0.21, -0.2]} r={0.02} f="black" />
          </group>
        )}

        {/* pendant */}
        <group position={[-1.05, 1.45, 0.86]} rotation={[-0.1, 0.25, 0]}>
          <B s={[0.42, 0.55, 0.08]} p={[0, 0, 0]} r={0.02} f="paintDark" />
          {hero ? (
            <LiveScreen size={[0.32, 0.22]} position={[0, 0.1, 0.042]} draw={hmi} hz={4} emissive={1.1} />
          ) : (
            <mesh position={[0, 0.1, 0.042]}>
              <planeGeometry args={[0.32, 0.22]} />
              <meshStandardMaterial color="#0f2a2e" emissive="#2f7f86" emissiveIntensity={0.8} />
            </mesh>
          )}
          <mesh position={[0.14, -0.2, 0.05]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.028, 0.024, 0.03, 24]} />
            <meshStandardMaterial color="#c4281b" />
          </mesh>
        </group>

        <StackLight state={p.status ?? "ok"} position={[1.0, 2.15, -0.6]} />
      </group>
    </Rig>
  );
}
